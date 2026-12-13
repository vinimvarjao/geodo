import type { SyncRequest, SyncResponse } from "./sync-protocol.js";
import type {
  BubbleReport,
  FeedResponse,
  NewsCatalogEntry,
  NewsItem,
  NewsItemFull,
  NewsItemKind,
  NewsPreferences,
  NewsSignal,
  NewsSource,
  NewsSourceInput,
  NewsSourcePatch,
} from "./news-protocol.js";
export * from "./sync-protocol.js";
export * from "./news-protocol.js";
export type ApiError = {
  kind: "http" | "network" | "aborted";
  status: number;
  code: string;
  details?: Record<string, unknown>;
};

export type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError };

export interface TokenStore {
  get(): string | null | Promise<string | null>;
  set(token: string | null): void | Promise<void>;
}

export interface ClientOptions {
  baseUrl: string;
  tokenStore: TokenStore;
  fetch?: typeof fetch;
}

export type BookFormat = "epub" | "mobi" | "azw3" | "fb2" | "cbz" | "pdf";

export interface BookRecord {
  id: string;
  sha256: string;
  title: string;
  author: string | null;
  language: string | null;
  format: BookFormat;
  size: number;
  coverSha256: string | null;
  hlc: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BookInput {
  title: string;
  author?: string | null;
  language?: string | null;
  format: BookFormat;
  size: number;
  sha256: string;
  hlc: string;
}

export interface Me {
  user: { id: string; email: string; displayName: string | null; locale: string };
  device: { id: string; name: string; platform: string };
}

export interface DeviceInfo {
  deviceId?: string;
  deviceName?: string;
  platform?: string;
}

export interface Session {
  token: string;
  deviceId: string;
  user: { id: string; email: string };
}

export interface UploadStatus {
  complete: boolean;
  offset: number;
}

export const CHUNK_SIZE = 5 * 1024 * 1024;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: ApiError): Result<never> => ({ ok: false, error });

export function createClient(options: ClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, "");
  const doFetch: typeof fetch = options.fetch ?? ((...a) => fetch(...a));

  async function request(
    path: string,
    init: RequestInit & { auth?: boolean } = {},
  ): Promise<Result<Response>> {
    const headers = new Headers(init.headers);
    if (init.auth !== false) {
      const token = await options.tokenStore.get();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, { ...init, headers });
    } catch (err) {
      const aborted = err instanceof Error && err.name === "AbortError";
      return fail({ kind: aborted ? "aborted" : "network", status: 0, code: aborted ? "aborted" : "network_error" });
    }
    if (!res.ok) {
      let body: Record<string, unknown> = {};
      try {
        body = (await res.json()) as Record<string, unknown>;
      } catch {
        /* empty body */
      }
      const { error, ...details } = body;
      return fail({
        kind: "http",
        status: res.status,
        code: typeof error === "string" ? error : `http_${res.status}`,
        details,
      });
    }
    return ok(res);
  }

  async function json<T>(path: string, init?: RequestInit & { auth?: boolean }): Promise<Result<T>> {
    const r = await request(path, init);
    if (!r.ok) return r;
    try {
      return ok((await r.value.json()) as T);
    } catch {
      return fail({ kind: "http", status: r.value.status, code: "invalid_response" });
    }
  }

  const jsonBody = (method: string, body: unknown): RequestInit => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  async function storeSession(r: Result<Session>): Promise<Result<Session>> {
    if (r.ok) await options.tokenStore.set(r.value.token);
    return r;
  }

  async function fileStatus(sha256: string): Promise<Result<UploadStatus>> {
    return json<UploadStatus>(`/files/${sha256}/upload-status`);
  }

  async function uploadFile(
    blob: Blob,
    sha256: string,
    onProgress?: (sent: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<Result<{ size: number }>> {
    const total = blob.size;
    const status = await fileStatus(sha256);
    if (!status.ok) return status;
    if (status.value.complete) {
      onProgress?.(total, total);
      return ok({ size: total });
    }
    let offset = Math.min(status.value.offset, total);
    onProgress?.(offset, total);
    if (total === 0) {
      const r = await request(`/files/${sha256}`, { method: "PUT", body: blob, signal });
      return r.ok ? ok({ size: 0 }) : r;
    }
    let retriedOffset = false;
    while (offset < total) {
      const end = Math.min(offset + CHUNK_SIZE, total);
      const r = await json<UploadStatus>(`/files/${sha256}`, {
        method: "PATCH",
        headers: { "Content-Range": `bytes ${offset}-${end - 1}/${total}` },
        body: blob.slice(offset, end),
        signal,
      });
      if (!r.ok) {
        const serverOffset = r.error.details?.offset;
        if (r.error.status === 409 && typeof serverOffset === "number" && !retriedOffset) {
          retriedOffset = true;
          offset = serverOffset;
          continue;
        }
        return r;
      }
      retriedOffset = false;
      offset = end;
      onProgress?.(offset, total);
      if (r.value.complete) break;
    }
    return ok({ size: total });
  }

  return {
    auth: {
      status: () => json<{ setupRequired: boolean }>("/auth/status", { auth: false }),
      setup: async (email: string, password: string, device: DeviceInfo = {}) =>
        storeSession(await json<Session>("/auth/setup", { ...jsonBody("POST", { email, password, ...device }), auth: false })),
      login: async (email: string, password: string, device: DeviceInfo = {}) =>
        storeSession(await json<Session>("/auth/login", { ...jsonBody("POST", { email, password, ...device }), auth: false })),
      logout: async (): Promise<Result<null>> => {
        const r = await request("/auth/logout", { method: "POST" });
        if (r.ok || (!r.ok && r.error.status === 401)) await options.tokenStore.set(null);
        return r.ok ? ok(null) : r;
      },
      me: () => json<Me>("/auth/me"),
    },
    sync: (req: SyncRequest) => json<SyncResponse>("/sync", jsonBody("POST", req)),
    books: {
      list: (params: { updatedSince?: string; includeDeleted?: boolean } = {}) => {
        const q = new URLSearchParams();
        if (params.updatedSince) q.set("updated_since", params.updatedSince);
        if (params.includeDeleted) q.set("include_deleted", "true");
        const qs = q.size ? `?${q}` : "";
        return json<{ books: BookRecord[]; serverTime: string }>(`/books${qs}`);
      },
      put: (id: string, input: BookInput) =>
        json<{ book: BookRecord; applied: boolean }>(`/books/${id}`, jsonBody("PUT", input)),
      delete: (id: string, hlc: string) =>
        json<{ book: BookRecord; applied: boolean }>(`/books/${id}?hlc=${encodeURIComponent(hlc)}`, { method: "DELETE" }),
      putCover: (id: string, image: Blob) =>
        json<{ coverSha256: string; size: number }>(`/books/${id}/cover`, {
          method: "PUT",
          headers: { "Content-Type": image.type || "application/octet-stream" },
          body: image,
        }),
      cover: async (id: string): Promise<Result<Blob>> => {
        const r = await request(`/books/${id}/cover`);
        return r.ok ? ok(await r.value.blob()) : r;
      },
    },
    news: {
      feed: (params: { kind?: NewsItemKind; limit?: number; cursor?: string } = {}) => {
        const q = new URLSearchParams();
        if (params.kind) q.set("kind", params.kind);
        if (params.limit) q.set("limit", String(params.limit));
        if (params.cursor) q.set("cursor", params.cursor);
        return json<FeedResponse>(`/news/feed${q.size ? `?${q}` : ""}`);
      },
      item: (id: string) => json<NewsItemFull>(`/news/items/${id}`),
      saved: () => json<{ items: NewsItem[] }>("/news/saved"),
      save: (id: string) => json<{ saved: boolean }>(`/news/items/${id}/save`, { method: "POST" }),
      unsave: (id: string) => json<{ saved: boolean }>(`/news/items/${id}/save`, { method: "DELETE" }),
      signals: (signals: NewsSignal[]) => json<{ accepted: number }>("/news/signals", jsonBody("POST", { signals })),
      sources: {
        list: () => json<{ sources: NewsSource[] }>("/news/sources"),
        catalog: () => json<{ entries: NewsCatalogEntry[] }>("/news/catalog"),
        add: (input: NewsSourceInput) => json<{ source: NewsSource }>("/news/sources", jsonBody("POST", input)),
        update: (id: string, patch: NewsSourcePatch) =>
          json<{ source: NewsSource }>(`/news/sources/${id}`, jsonBody("PATCH", patch)),
        remove: (id: string) => json<null>(`/news/sources/${id}`, { method: "DELETE" }),
        refresh: (id: string) => json<{ source: NewsSource; newItems: number }>(`/news/sources/${id}/refresh`, { method: "POST" }),
      },
      preferences: {
        get: () => json<NewsPreferences>("/news/preferences"),
        put: (prefs: NewsPreferences) => json<NewsPreferences>("/news/preferences", jsonBody("PUT", prefs)),
      },
      bubble: (days = 28) => json<BubbleReport>(`/news/bubble?days=${days}`),
    },
    files: {
      exists: async (sha256: string): Promise<Result<{ exists: boolean; size: number | null }>> => {
        const r = await request(`/files/${sha256}`, { method: "HEAD" });
        if (r.ok) return ok({ exists: true, size: Number(r.value.headers.get("content-length")) });
        return r.error.status === 404 ? ok({ exists: false, size: null }) : r;
      },
      status: fileStatus,
      upload: uploadFile,
      download: async (sha256: string, range?: { start: number; end?: number }): Promise<Result<Blob>> => {
        const headers: Record<string, string> = {};
        if (range) headers.Range = `bytes=${range.start}-${range.end ?? ""}`;
        const r = await request(`/files/${sha256}`, { headers });
        return r.ok ? ok(await r.value.blob()) : r;
      },
    },
  };
}

export type GeodoClient = ReturnType<typeof createClient>;

export async function sha256OfBlob(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
