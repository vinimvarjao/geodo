import { createClient, type GeodoClient } from "@geodo/client";
import { API_URL } from "../../lib/env";
import { createTokenStore } from "./token-store";

const SERVER_KEY = "geodo.serverUrl";
const ACCOUNT_KEY = "geodo.account";

export const tokenStore = createTokenStore();

export interface Account {
  email: string;
  userId: string;
  serverUrl: string;
}

export function getServerUrl(): string {
  return localStorage.getItem(SERVER_KEY) ?? API_URL;
}

export function setServerUrl(url: string): void {
  localStorage.setItem(SERVER_KEY, url);
}

export function getAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    return raw ? (JSON.parse(raw) as Account) : null;
  } catch {
    return null;
  }
}

export function setAccount(account: Account | null): void {
  if (account) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  else localStorage.removeItem(ACCOUNT_KEY);
}

export function makeClient(baseUrl: string = getServerUrl()): GeodoClient {
  return createClient({ baseUrl, tokenStore });
}

/** Trims, defaults to https and strips trailing slashes. Returns null when the address is unusable. */
export function normalizeServerUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}
