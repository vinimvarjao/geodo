import { Capacitor } from "@capacitor/core";

/**
 * The Android app ships its web assets inside the APK, so a service worker there only
 * serves a stale cached bundle after an APK update. Native builds never register one,
 * and remove any left by older versions (then reload once to drop the cached bundle).
 */
export async function removeServiceWorkerOnNative(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !("serviceWorker" in navigator)) return;
  const regs = await navigator.serviceWorker.getRegistrations();
  if (regs.length === 0) return;
  await Promise.all(regs.map((r) => r.unregister()));
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
  }
  window.location.reload();
}
