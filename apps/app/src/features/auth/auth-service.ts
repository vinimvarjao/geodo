import type { ApiError, DeviceInfo, Result } from "@geodo/client";
import { db } from "../../data/db";
import { getDeviceId } from "../../data/device";
import { ACCOUNT_KEY, resetSyncState } from "../../data/sync";
import { patchSyncState } from "../sync/sync-store";
import { syncNow } from "../sync/sync-service";
import { describeDevice } from "./device-info";
import { getAccount, makeClient, setAccount, setServerUrl, tokenStore } from "./session";

export type ServerMode = "setup" | "login";

export async function detectServer(baseUrl: string): Promise<Result<ServerMode>> {
  const res = await makeClient(baseUrl).auth.status();
  if (!res.ok) return res;
  return { ok: true, value: res.value.setupRequired ? "setup" : "login" };
}

export interface ConnectInput {
  baseUrl: string;
  mode: ServerMode;
  email: string;
  password: string;
}

export async function connect({ baseUrl, mode, email, password }: ConnectInput): Promise<Result<null>> {
  const client = makeClient(baseUrl);
  const device: DeviceInfo = { ...(await describeDevice()), deviceId: getDeviceId() };
  const res = mode === "setup" ? await client.auth.setup(email, password, device) : await client.auth.login(email, password, device);
  if (!res.ok) return res;
  const accountId = `${baseUrl}|${res.value.user.id}`;
  const previous = (await db.meta.get(ACCOUNT_KEY))?.value;
  if (previous !== accountId) {
    await resetSyncState();
    await db.meta.put({ key: ACCOUNT_KEY, value: accountId });
  }
  setServerUrl(baseUrl);
  setAccount({ email: res.value.user.email, userId: res.value.user.id, serverUrl: baseUrl });
  patchSyncState({ signedIn: true, status: "idle", error: null });
  void syncNow();
  return { ok: true, value: null };
}

/** Signs out of the server. Local data stays on the device and the app keeps working offline. */
export async function disconnect(): Promise<void> {
  const account = getAccount();
  if (account) {
    try {
      await makeClient(account.serverUrl).auth.logout();
    } catch {
      /* the token is cleared locally regardless */
    }
  }
  await tokenStore.set(null);
  setAccount(null);
  patchSyncState({ signedIn: false, status: "signed-out", error: null, transfer: null });
}

export const isBadCredentials = (e: ApiError): boolean => e.status === 401 || e.status === 400 || e.status === 403;
