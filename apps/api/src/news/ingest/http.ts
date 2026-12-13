export const USER_AGENT = "GeodoBot/1.0 (+https://github.com/vinimvarjao/geodo)";
export const FETCH_TIMEOUT_MS = 15_000;

export interface FetchOptions {
  maxBytes: number;
  headers?: Record<string, string>;
  timeoutMs?: number;
  accept?: string;
}

export interface TextResponse {
  ok: boolean;
  status: number;
  notModified: boolean;
  text: string;
  finalUrl: string;
  contentType: string;
  etag: string | null;
  lastModified: string | null;
}

export class FetchError extends Error {}

function declaredCharset(contentType: string, head: string): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  const fromXml = /^<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1];
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  return (fromHeader ?? fromXml ?? fromMeta ?? "utf-8").toLowerCase();
}

export function decodeBody(bytes: Uint8Array, contentType: string): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  let charset = declaredCharset(contentType, head);
  let decoder: InstanceType<typeof TextDecoder>;
  try {
    decoder = new TextDecoder(charset);
  } catch {
    charset = "utf-8";
    decoder = new TextDecoder(charset);
  }
  return decoder.decode(bytes);
}

/** GET with a timeout and a hard byte cap. Never logs bodies. Uses the global `fetch` (stubbed in tests). */
export async function fetchText(url: string, opts: FetchOptions): Promise<TextResponse> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: opts.accept ?? "*/*",
        ...opts.headers,
      },
    });
    const base = {
      status: res.status,
      finalUrl: res.url || url,
      contentType: res.headers.get("content-type") ?? "",
      etag: res.headers.get("etag"),
      lastModified: res.headers.get("last-modified"),
    };
    if (res.status === 304) {
      await res.body?.cancel();
      return { ...base, ok: true, notModified: true, text: "" };
    }
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > opts.maxBytes) {
      await res.body?.cancel();
      throw new FetchError("response_too_large");
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > opts.maxBytes) {
          await reader.cancel();
          throw new FetchError("response_too_large");
        }
        chunks.push(value);
      }
    }
    const bytes = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      bytes.set(c, off);
      off += c.byteLength;
    }
    return { ...base, ok: res.ok, notModified: false, text: decodeBody(bytes, base.contentType) };
  } catch (err) {
    if (err instanceof FetchError) throw err;
    if (ctrl.signal.aborted) throw new FetchError("timeout");
    throw new FetchError("network_error");
  } finally {
    clearTimeout(timer);
  }
}

/** Serializes work per key (host) so one origin sees one request at a time. */
export class KeyedGate {
  private tails = new Map<string, Promise<unknown>>();
  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const next = prev.then(fn, fn);
    const tail = next.catch(() => {});
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return next;
  }
}

export const hostGate = new KeyedGate();

export function gatedFetch(url: string, opts: FetchOptions): Promise<TextResponse> {
  let host = "";
  try {
    host = new URL(url).host;
  } catch {
    /* invalid URL fails inside fetchText */
  }
  return hostGate.run(host, () => fetchText(url, opts));
}

/** Runs `fn` over items with at most `limit` in flight. */
export async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
