import { Capacitor } from "@capacitor/core";
import { Device } from "@capacitor/device";

export interface DescribedDevice {
  deviceName: string;
  platform: string;
}

interface NativeInfo {
  operatingSystem?: string;
  osVersion?: string;
  model?: string;
  manufacturer?: string;
}

const BROWSERS: [RegExp, string][] = [
  [/Edg(?:e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/CriOS\/|Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/Linux|X11/, "Linux"],
];

const first = (table: [RegExp, string][], ua: string): string | undefined => table.find(([re]) => re.test(ua))?.[1];

function connector(lang: string): string {
  return lang.toLowerCase().startsWith("en") ? "on" : "no";
}

export function describeBrowser(ua: string, lang = "pt-BR"): string {
  const browser = first(BROWSERS, ua) ?? "Browser";
  const system = first(SYSTEMS, ua);
  return system ? `${browser} ${connector(lang)} ${system}` : browser;
}

function describeNative(info: NativeInfo, platform: string): string {
  const os = platform === "ios" ? "iOS" : "Android";
  const label = os === "Android" && info.osVersion ? `Android ${info.osVersion}` : info.osVersion ? `${os} ${info.osVersion}` : os;
  const model = info.model?.trim();
  return model ? `${label} (${model})` : label;
}

export async function describeDevice(
  ua: string = navigator.userAgent,
  platform: string = Capacitor.getPlatform(),
  lang: string = document.documentElement.lang || navigator.language,
): Promise<DescribedDevice> {
  if (platform === "android" || platform === "ios") {
    try {
      return { deviceName: describeNative(await Device.getInfo(), platform), platform };
    } catch {
      return { deviceName: platform === "ios" ? "iOS" : "Android", platform };
    }
  }
  return { deviceName: describeBrowser(ua, lang), platform: /iPhone|iPad|iPod/.test(ua) ? "ios" : /Android/.test(ua) ? "android" : "web" };
}
