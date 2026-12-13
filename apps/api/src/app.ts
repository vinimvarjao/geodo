import type { Database } from "@geodo/db";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createAuth, type AppEnv, type AuthOptions } from "./auth.js";
import { createBooksRouter } from "./books.js";
import { createMcpRouter } from "./mcp.js";
import { createOAuth, type OAuthOptions } from "./oauth.js";
import { createSyncRouter } from "./sync.js";
import type { Env } from "./env.js";
import { createFileService, createFilesRouter } from "./files.js";
import { HttpError } from "./http.js";
import type { FileStorage } from "./storage.js";
import { createNewsSourcesRouter } from "./news/ingest/router.js";
import { createNewsFeedRouter } from "./news/rank/router.js";

export interface AppDeps {
  env: Pick<Env, "corsOrigin" | "maxFileBytes"> & Partial<Pick<Env, "publicUrl">>;
  db: Database;
  storage: FileStorage;
  checkDb: () => Promise<void>;
  auth?: AuthOptions;
  oauth?: Partial<OAuthOptions>;
}

export function createApp({ env, db, storage, checkDb, auth: authOpts, oauth: oauthOpts }: AppDeps) {
  const app = new Hono<AppEnv>();
  const origins = env.corsOrigin.split(",").map((s) => s.trim()).filter(Boolean);

  app.use(
    "*",
    cors({
      origin: origins,
      allowMethods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type", "Content-Range", "Range", "If-None-Match", "Upload-Offset"],
      exposeHeaders: ["ETag", "Content-Range", "Content-Length", "Accept-Ranges", "Upload-Offset", "Retry-After"],
      maxAge: 600,
    }),
  );

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code, ...err.extra }, err.status);
    console.error("unhandled error", err instanceof Error ? err.message : "unknown");
    return c.json({ error: "internal_error" }, 500);
  });

  app.get("/health", async (c) => {
    try {
      await checkDb();
      return c.json({ status: "ok", db: "up" });
    } catch {
      return c.json({ status: "error", db: "down" }, 503);
    }
  });

  const { router: authRouter, requireAuth } = createAuth(db, authOpts);
  app.route("/auth", authRouter);

  const oauth = createOAuth(db, { publicUrl: env.publicUrl ?? "http://localhost:3000", ...oauthOpts });
  app.route("/", oauth.router);
  app.route("/mcp", createMcpRouter({ db, verifyAccessToken: oauth.verifyAccessToken, resourceMetadataUrl: oauth.resourceMetadataUrl }));

  const files = createFileService(storage, env.maxFileBytes);
  const filesRouter = createFilesRouter(storage, files, env.maxFileBytes);
  const booksRouter = createBooksRouter(db, storage, files);

  const protectedApp = new Hono<AppEnv>();
  protectedApp.use("*", requireAuth);
  protectedApp.route("/files", filesRouter);
  protectedApp.route("/books", booksRouter);
  protectedApp.route("/sync", createSyncRouter(db));
  protectedApp.route("/news", createNewsSourcesRouter(db));
  protectedApp.route("/news", createNewsFeedRouter(db));
  app.route("/", protectedApp);

  return app;
}
