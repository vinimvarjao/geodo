import { Capacitor } from "@capacitor/core";

export function describeDevice(ua: string = navigator.userAgent, platform: string = Capacitor.getPlatform()): { deviceName: string; platform: string } {
  if (platform === "android" || /Android/i.test(ua)) return { deviceName: "Android", platform: "android" };
  if (platform === "ios") return { deviceName: "iPhone", platform: "ios" };
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  if (/iPhone|iPad|iPod/.test(ua)) return { deviceName: `iPhone ${browser === "Chrome" ? "Chrome" : "Safari"}`, platform: "ios" };
  return { deviceName: `Desktop ${browser}`, platform: "web" };
}
