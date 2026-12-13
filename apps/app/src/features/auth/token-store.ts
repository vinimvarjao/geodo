import type { TokenStore } from "@geodo/client";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

const KEY = "geodo.token";

/** Keeps the session token in Capacitor Preferences on native and localStorage on the web. */
export function createTokenStore(native: () => boolean = () => Capacitor.isNativePlatform()): TokenStore {
  return {
    async get() {
      if (native()) return (await Preferences.get({ key: KEY })).value;
      return localStorage.getItem(KEY);
    },
    async set(token) {
      if (native()) {
        if (token) await Preferences.set({ key: KEY, value: token });
        else await Preferences.remove({ key: KEY });
        return;
      }
      if (token) localStorage.setItem(KEY, token);
      else localStorage.removeItem(KEY);
    },
  };
}
