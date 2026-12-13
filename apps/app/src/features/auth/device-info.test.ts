import { describe, expect, it } from "vitest";
import { describeBrowser, describeDevice } from "./device-info";

const CHROME_LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const FIREFOX_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0";

describe("describeBrowser", () => {
  it("names browser and operating system", () => {
    expect(describeBrowser(CHROME_LINUX, "pt-BR")).toBe("Chrome no Linux");
    expect(describeBrowser(SAFARI_IPHONE, "pt-BR")).toBe("Safari no iPhone");
    expect(describeBrowser(FIREFOX_WIN, "en")).toBe("Firefox on Windows");
  });
});

describe("describeDevice", () => {
  it("uses the browser name on the web", async () => {
    expect(await describeDevice(CHROME_LINUX, "web", "pt-BR")).toEqual({ deviceName: "Chrome no Linux", platform: "web" });
  });
});
