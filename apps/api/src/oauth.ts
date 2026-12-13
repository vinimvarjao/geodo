import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { verify, hash } from "@node-rs/argon2";
import { oauthClients, oauthCodes, oauthTokens, users, type Database } from "@geodo/db";
import { and, count, eq, lt } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { clientKey, HASH_OPTS, RateLimiter } from "./auth.js";
import { sha256Hex } from "./http.js";

export const OAUTH_SCOPE = "geodo:crystals";
const ACCESS_TTL_S = 3600;
const REFRESH_TTL_MS = 90 * 24 * 3600 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CLIENTS = 500;
const CSRF_COOKIE = "geodo_oauth_csrf";

export interface McpPrincipal {
  userId: string;
  clientId: string;
  scope: string;
}

export interface OAuthOptions {
  publicUrl: string;
  loginLimiter?: RateLimiter;
  registerLimiter?: RateLimiter;
}

const randomToken = (prefix: string) => `${prefix}${randomBytes(32).toString("base64url")}`;

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

const safeEqualText = (a: string, b: string) => safeEqualHex(sha256Hex(a), sha256Hex(b));

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

type Lang = "en" | "pt-BR";
const T = {
  en: {
    title: "Authorize access",
    ask: (client: string) => `Allow ${client} to read your reflections and save crystals?`,
    detail: (host: string) => `After you choose, you will be sent back to ${host}. Sign in with your Geodo owner account to continue.`,
    email: "Email",
    password: "Password",
    allow: "Allow",
    deny: "Deny",
    bad: "Incorrect email or password.",
    limited: "Too many attempts. Wait a minute and try again.",
    csrf: "This form expired. Reload the page and try again.",
    invalid: "This authorization request is invalid.",
  },
  "pt-BR": {
    title: "Autorizar acesso",
    ask: (client: string) => `Permitir que ${client} leia suas reflexões e salve cristais?`,
    detail: (host: string) => `Depois da sua escolha, você voltará para ${host}. Entre com a conta de dono do Geodo para continuar.`,
    email: "E-mail",
    password: "Senha",
    allow: "Permitir",
    deny: "Negar",
    bad: "E-mail ou senha incorretos.",
    limited: "Muitas tentativas. Aguarde um minuto e tente de novo.",
    csrf: "O formulário expirou. Recarregue a página e tente de novo.",
    invalid: "Esta solicitação de autorização é inválida.",
  },
} as const;

const pickLang = (c: Context): Lang => ((c.req.header("accept-language") ?? "").toLowerCase().startsWith("pt") ? "pt-BR" : "en");

const PAGE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  // Not "no-referrer": browsers then send `Origin: null` on the consent form POST, which the
  // origin check rejects. "same-origin" still sends no referrer to other sites.
  "Referrer-Policy": "same-origin",
};

const STYLE = `body{font:16px/1.5 system-ui,sans-serif;background:#f6f5f2;color:#1c1c1a;margin:0;display:grid;place-items:center;min-height:100vh}
main{background:#fff;max-width:26rem;width:calc(100% - 2rem);padding:1.5rem;border-radius:12px;box-shadow:0 1px 8px #0002}
h1{font-size:1.2rem;margin:0 0 .5rem}p{margin:.25rem 0 1rem;color:#555}label{display:block;margin:.75rem 0 .25rem;font-size:.9rem}
input[type=email],input[type=password]{width:100%;box-sizing:border-box;padding:.6rem;border:1px solid #bbb;border-radius:8px;font:inherit}
.row{display:flex;gap:.5rem;margin-top:1.25rem}button{flex:1;padding:.7rem;border-radius:8px;border:1px solid #1c1c1a;font:inherit;cursor:pointer;background:#fff}
button.go{background:#1c1c1a;color:#fff}.err{color:#a40000;margin:.5rem 0}`;

function errorPage(lang: Lang, message?: string) {
  const t = T[lang];
  return new Response(
    `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title><style>${STYLE}</style><main><h1>${t.title}</h1><p class="err">${esc(message ?? t.invalid)}</p></main></html>`,
    { status: 400, headers: PAGE_HEADERS },
  );
}

interface AuthParams {
  clientId: string;
  redirectUri: string;
  state: string | null;
  codeChallenge: string;
  scope: string;
  resource: string | null;
}

const isLoopback = (h: string) => h === "localhost" || h === "127.0.0.1" || h === "[::1]";

function validRedirectUri(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 2000) return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  return u.protocol === "https:" || (u.protocol === "http:" && isLoopback(u.hostname));
}

export function createOAuth(db: Database, opts: OAuthOptions) {
  const base = opts.publicUrl.replace(/\/+$/, "");
  const origin = new URL(base).origin;
  const secureCookie = base.startsWith("https:");
  const resourceUrl = `${base}/mcp`;
  const loginLimiter = opts.loginLimiter ?? new RateLimiter(5, 60_000);
  const registerLimiter = opts.registerLimiter ?? new RateLimiter(10, 60_000);
  let dummyHash: Promise<string> | undefined;

  const router = new Hono();

  const protectedResource = () => ({
    resource: resourceUrl,
    authorization_servers: [base],
    scopes_supported: [OAUTH_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Geodo",
  });
  router.get("/.well-known/oauth-protected-resource", (c) => c.json(protectedResource()));
  router.get("/.well-known/oauth-protected-resource/mcp", (c) => c.json(protectedResource()));

  router.get("/.well-known/oauth-authorization-server", (c) =>
    c.json({
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/oauth/token`,
      registration_endpoint: `${base}/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
      scopes_supported: [OAUTH_SCOPE],
      authorization_response_iss_parameter_supported: true,
    }),
  );

  const oauthError = (c: Context, status: 400 | 401 | 429, error: string, description?: string) => {
    c.header("Cache-Control", "no-store");
    c.header("Pragma", "no-cache");
    return c.json({ error, ...(description ? { error_description: description } : {}) }, status);
  };

  router.post("/oauth/register", async (c) => {
    if (!registerLimiter.take(clientKey(c))) {
      c.header("Retry-After", "60");
      return oauthError(c, 429, "temporarily_unavailable", "rate limited");
    }
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return oauthError(c, 400, "invalid_client_metadata", "invalid JSON");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return oauthError(c, 400, "invalid_client_metadata");
    const b = body as Record<string, unknown>;
    const uris = b.redirect_uris;
    if (!Array.isArray(uris) || uris.length < 1 || uris.length > 10 || !uris.every(validRedirectUri)) {
      return oauthError(c, 400, "invalid_redirect_uri", "redirect_uris must be 1-10 https URLs (http only for loopback)");
    }
    const method = b.token_endpoint_auth_method ?? "none";
    if (method !== "none" && method !== "client_secret_post" && method !== "client_secret_basic") {
      return oauthError(c, 400, "invalid_client_metadata", "unsupported token_endpoint_auth_method");
    }
    const rawName = typeof b.client_name === "string" ? b.client_name : "";
    // eslint-disable-next-line no-control-regex
    const name = rawName.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100) || "MCP client";
    const [{ n } = { n: 0 }] = await db.select({ n: count() }).from(oauthClients);
    if (n >= MAX_CLIENTS) return oauthError(c, 429, "temporarily_unavailable", "too many registered clients");
    const clientId = randomUUID();
    const secret = method === "none" ? null : randomToken("gdo_cs_");
    await db.insert(oauthClients).values({ id: clientId, name, redirectUris: uris, secretHash: secret ? sha256Hex(secret) : null });
    c.header("Cache-Control", "no-store");
    return c.json(
      {
        client_id: clientId,
        ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
        client_id_issued_at: Math.floor(Date.now() / 1000),
        client_name: name,
        redirect_uris: uris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: method,
        scope: OAUTH_SCOPE,
      },
      201,
    );
  });

  type Checked =
    | { kind: "page"; message?: string }
    | { kind: "redirect"; location: string }
    | { kind: "ok"; params: AuthParams; clientName: string };

  const redirectTo = (redirectUri: string, state: string | null, extra: Record<string, string>) => {
    const u = new URL(redirectUri);
    for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    if (state !== null) u.searchParams.set("state", state);
    u.searchParams.set("iss", base);
    return u.toString();
  };

  async function checkRequest(q: (k: string) => string | null): Promise<Checked> {
    const clientId = q("client_id");
    const redirectUri = q("redirect_uri");
    if (!clientId || !redirectUri || clientId.length > 100) return { kind: "page" };
    const [client] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1);
    if (!client || !client.redirectUris.includes(redirectUri)) return { kind: "page" };
    const state = q("state");
    const fail = (error: string, description: string): Checked => ({
      kind: "redirect",
      location: redirectTo(redirectUri, state, { error, error_description: description }),
    });
    if (q("response_type") !== "code") return fail("unsupported_response_type", "response_type must be code");
    const challenge = q("code_challenge");
    if (!challenge || !/^[A-Za-z0-9_-]{43}$/.test(challenge) || q("code_challenge_method") !== "S256") {
      return fail("invalid_request", "PKCE with code_challenge_method=S256 is required");
    }
    const resource = q("resource");
    if (resource !== null && resource !== resourceUrl && resource !== base) return fail("invalid_target", "unknown resource");
    const requested = (q("scope") ?? "").split(/\s+/).filter(Boolean);
    if (requested.some((s) => s !== OAUTH_SCOPE)) return fail("invalid_scope", `only ${OAUTH_SCOPE} is supported`);
    if (state !== null && state.length > 2000) return { kind: "page" };
    return {
      kind: "ok",
      clientName: client.name,
      params: { clientId, redirectUri, state, codeChallenge: challenge, scope: OAUTH_SCOPE, resource },
    };
  }

  function consentPage(lang: Lang, p: AuthParams, clientName: string, csrf: string, error?: string, status: 200 | 401 | 429 = 200) {
    const t = T[lang];
    const hidden = (n: string, v: string | null) => (v === null ? "" : `<input type="hidden" name="${n}" value="${esc(v)}">`);
    const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.title}</title><style>${STYLE}</style><main>
<h1>${esc(t.ask(clientName))}</h1><p>${esc(t.detail(new URL(p.redirectUri).host))}</p>${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/oauth/authorize" autocomplete="on">
${hidden("csrf", csrf)}${hidden("client_id", p.clientId)}${hidden("redirect_uri", p.redirectUri)}${hidden("state", p.state)}${hidden("code_challenge", p.codeChallenge)}${hidden("code_challenge_method", "S256")}${hidden("response_type", "code")}${hidden("scope", p.scope)}${hidden("resource", p.resource)}
<label for="email">${t.email}</label><input id="email" name="email" type="email" autocomplete="username" required maxlength="254">
<label for="password">${t.password}</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="1024">
<div class="row"><button type="submit" name="action" value="deny" formnovalidate>${t.deny}</button><button class="go" type="submit" name="action" value="allow">${t.allow}</button></div>
</form></main></html>`;
    const cookie = `${CSRF_COOKIE}=${csrf}; Path=/oauth/authorize; Max-Age=600; HttpOnly; SameSite=Strict${secureCookie ? "; Secure" : ""}`;
    return new Response(html, { status, headers: { ...PAGE_HEADERS, "Set-Cookie": cookie } });
  }

  const newCsrf = () => randomBytes(24).toString("base64url");

  router.get("/oauth/authorize", async (c) => {
    const lang = pickLang(c);
    const checked = await checkRequest((k) => c.req.query(k) ?? null);
    if (checked.kind === "page") return errorPage(lang);
    if (checked.kind === "redirect") return c.redirect(checked.location, 302);
    return consentPage(lang, checked.params, checked.clientName, newCsrf());
  });

  router.post("/oauth/authorize", async (c) => {
    const lang = pickLang(c);
    const t = T[lang];
    const reqOrigin = c.req.header("origin");
    if (reqOrigin && reqOrigin !== origin) return errorPage(lang, t.csrf);
    const form = await c.req.parseBody().catch(() => null);
    if (!form) return errorPage(lang);
    const field = (k: string): string | null => {
      const v = form[k];
      return typeof v === "string" ? v : null;
    };
    const cookieHeader = c.req.header("cookie") ?? "";
    const cookieVal = cookieHeader
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(`${CSRF_COOKIE}=`))
      ?.slice(CSRF_COOKIE.length + 1);
    const csrf = field("csrf");
    if (!cookieVal || !csrf || !safeEqualText(cookieVal, csrf)) return errorPage(lang, t.csrf);

    const checked = await checkRequest(field);
    if (checked.kind === "page") return errorPage(lang);
    if (checked.kind === "redirect") return c.redirect(checked.location, 302);
    const { params, clientName } = checked;

    if (field("action") === "deny") {
      return c.redirect(redirectTo(params.redirectUri, params.state, { error: "access_denied" }), 302);
    }
    if (!loginLimiter.take(clientKey(c))) {
      c.header("Retry-After", "60");
      return consentPage(lang, params, clientName, csrf, t.limited, 429);
    }

    const email = (field("email") ?? "").trim().toLowerCase().slice(0, 254);
    const password = (field("password") ?? "").slice(0, 1024);
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    dummyHash ??= hash("geodo-dummy-password", HASH_OPTS);
    let ok = false;
    try {
      ok = await verify(user?.passwordHash ?? (await dummyHash), password);
    } catch {
      ok = false;
    }
    if (!user || !user.passwordHash || !ok) return consentPage(lang, params, clientName, csrf, t.bad, 401);

    await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, new Date()));
    const code = randomToken("gdo_ac_");
    await db.insert(oauthCodes).values({
      codeHash: sha256Hex(code),
      clientId: params.clientId,
      userId: user.id,
      redirectUri: params.redirectUri,
      codeChallenge: params.codeChallenge,
      scope: params.scope,
      resource: params.resource,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
    c.header("Cache-Control", "no-store");
    c.header("Set-Cookie", `${CSRF_COOKIE}=; Path=/oauth/authorize; Max-Age=0; HttpOnly; SameSite=Strict${secureCookie ? "; Secure" : ""}`);
    return c.redirect(redirectTo(params.redirectUri, params.state, { code }), 302);
  });

  async function issueTokens(row: { familyId: string; clientId: string; userId: string; scope: string; resource: string | null }) {
    const access = randomToken("gdo_at_");
    const refresh = randomToken("gdo_rt_");
    const now = Date.now();
    await db.insert(oauthTokens).values({
      ...row,
      accessHash: sha256Hex(access),
      refreshHash: sha256Hex(refresh),
      accessExpiresAt: new Date(now + ACCESS_TTL_S * 1000),
      refreshExpiresAt: new Date(now + REFRESH_TTL_MS),
    });
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: row.scope };
  }

  router.post("/oauth/token", async (c) => {
    const ctype = c.req.header("content-type") ?? "";
    let body: Record<string, unknown> = {};
    try {
      body = ctype.includes("application/json") ? ((await c.req.json()) as Record<string, unknown>) : ((await c.req.parseBody()) as Record<string, unknown>);
    } catch {
      return oauthError(c, 400, "invalid_request", "unreadable body");
    }
    const get = (k: string): string | null => (typeof body[k] === "string" && (body[k] as string).length <= 4096 ? (body[k] as string) : null);

    let clientId = get("client_id");
    let clientSecret = get("client_secret");
    const basic = /^Basic (.+)$/i.exec(c.req.header("authorization") ?? "");
    if (basic) {
      const decoded = Buffer.from(basic[1]!, "base64").toString("utf8");
      const i = decoded.indexOf(":");
      if (i > 0) {
        clientId = decodeURIComponent(decoded.slice(0, i));
        clientSecret = decodeURIComponent(decoded.slice(i + 1));
      }
    }
    if (!clientId) return oauthError(c, 400, "invalid_request", "client_id is required");
    const [client] = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1);
    if (!client) return oauthError(c, 401, "invalid_client");
    if (client.secretHash && (!clientSecret || !safeEqualHex(client.secretHash, sha256Hex(clientSecret)))) {
      return oauthError(c, 401, "invalid_client");
    }

    const grant = get("grant_type");
    if (grant === "authorization_code") {
      const code = get("code");
      const verifier = get("code_verifier");
      const redirectUri = get("redirect_uri");
      if (!code || !verifier || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) {
        return oauthError(c, 400, "invalid_request", "code and a valid code_verifier are required");
      }
      const [consumed] = await db
        .update(oauthCodes)
        .set({ used: true })
        .where(and(eq(oauthCodes.codeHash, sha256Hex(code)), eq(oauthCodes.used, false)))
        .returning();
      if (!consumed || consumed.clientId !== client.id || consumed.expiresAt.getTime() < Date.now()) {
        return oauthError(c, 400, "invalid_grant");
      }
      if (redirectUri !== consumed.redirectUri) return oauthError(c, 400, "invalid_grant", "redirect_uri mismatch");
      const challenge = createHash("sha256").update(verifier).digest("base64url");
      if (!safeEqualText(challenge, consumed.codeChallenge)) return oauthError(c, 400, "invalid_grant", "PKCE verification failed");
      const tokens = await issueTokens({
        familyId: randomUUID(),
        clientId: client.id,
        userId: consumed.userId,
        scope: consumed.scope,
        resource: consumed.resource,
      });
      c.header("Cache-Control", "no-store");
      c.header("Pragma", "no-cache");
      return c.json(tokens);
    }

    if (grant === "refresh_token") {
      const presented = get("refresh_token");
      if (!presented) return oauthError(c, 400, "invalid_request", "refresh_token is required");
      const h = sha256Hex(presented);
      const [row] = await db.select().from(oauthTokens).where(eq(oauthTokens.refreshHash, h)).limit(1);
      if (!row || row.clientId !== client.id || !safeEqualHex(row.refreshHash, h)) return oauthError(c, 400, "invalid_grant");
      if (row.revoked) {
        // A rotated token was presented again: treat as theft and end the whole family.
        await db.update(oauthTokens).set({ revoked: true }).where(eq(oauthTokens.familyId, row.familyId));
        return oauthError(c, 400, "invalid_grant");
      }
      if (row.refreshExpiresAt.getTime() < Date.now()) return oauthError(c, 400, "invalid_grant");
      const [rotated] = await db
        .update(oauthTokens)
        .set({ revoked: true })
        .where(and(eq(oauthTokens.id, row.id), eq(oauthTokens.revoked, false)))
        .returning({ id: oauthTokens.id });
      if (!rotated) return oauthError(c, 400, "invalid_grant");
      await db.delete(oauthTokens).where(and(eq(oauthTokens.revoked, true), lt(oauthTokens.refreshExpiresAt, new Date())));
      const tokens = await issueTokens({
        familyId: row.familyId,
        clientId: row.clientId,
        userId: row.userId,
        scope: row.scope,
        resource: row.resource,
      });
      c.header("Cache-Control", "no-store");
      c.header("Pragma", "no-cache");
      return c.json(tokens);
    }

    return oauthError(c, 400, "unsupported_grant_type");
  });

  async function verifyAccessToken(token: string): Promise<McpPrincipal | null> {
    if (!/^gdo_at_[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const h = sha256Hex(token);
    const [row] = await db
      .select()
      .from(oauthTokens)
      .where(and(eq(oauthTokens.accessHash, h), eq(oauthTokens.revoked, false)))
      .limit(1);
    if (!row || !safeEqualHex(row.accessHash, h) || row.accessExpiresAt.getTime() < Date.now()) return null;
    return { userId: row.userId, clientId: row.clientId, scope: row.scope };
  }

  return {
    router,
    verifyAccessToken,
    resourceMetadataUrl: `${base}/.well-known/oauth-protected-resource`,
  };
}

