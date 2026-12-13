import type { GeodoClient, Result, SyncRequest, SyncResponse } from "@geodo/client";

/** Sends POST /sync through the typed client. */
export function sendSync(
  client: GeodoClient,
  _baseUrl: string,
  _token: string | null,
  req: SyncRequest,
): Promise<Result<SyncResponse>> {
  return client.sync(req);
}
