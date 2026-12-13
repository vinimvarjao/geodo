import type { ApiError, GeodoClient, Result, SyncRequest, SyncResponse } from "@geodo/client";

type NativeSync = (req: SyncRequest) => Promise<Result<SyncResponse>>;

/**
 * Sends POST /sync. Uses `client.sync` when the client provides it, otherwise a direct
 * fetch with the same error mapping. Swap this file's body for `client.sync(req)` once available.
 */
export async function sendSync(
  client: GeodoClient,
  baseUrl: string,
  token: string | null,
  req: SyncRequest,
): Promise<Result<SyncResponse>> {
  const native = (client as unknown as { sync?: NativeSync }).sync;
  if (native) return native.call(client, req);
  let res: Response;
  try {
    res = await fetch(`${baseUrl.replace(/\/+$/, "")}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(req),
    });
  } catch {
    return { ok: false, error: { kind: "network", status: 0, code: "network_error" } };
  }
  if (!res.ok) {
    let code = `http_${res.status}`;
    try {
      const body = (await res.json()) as { error?: unknown };
      if (typeof body.error === "string") code = body.error;
    } catch {
      /* empty body */
    }
    const error: ApiError = { kind: "http", status: res.status, code };
    return { ok: false, error };
  }
  try {
    return { ok: true, value: (await res.json()) as SyncResponse };
  } catch {
    return { ok: false, error: { kind: "http", status: res.status, code: "invalid_response" } };
  }
}
