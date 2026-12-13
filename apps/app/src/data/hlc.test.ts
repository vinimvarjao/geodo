import { describe, expect, it } from "vitest";
import { createHlc, parseHlc } from "./hlc";

describe("hlc", () => {
  it("produces sortable, strictly increasing values", () => {
    const hlc = createHlc("dev-a", () => 1000);
    const a = hlc.now();
    const b = hlc.now();
    expect(a < b).toBe(true);
    expect(parseHlc(a)).toEqual({ ms: 1000, counter: 0, deviceId: "dev-a" });
    expect(parseHlc(b)?.counter).toBe(1);
  });
  it("stays monotonic when the wall clock goes backwards", () => {
    let t = 5000;
    const hlc = createHlc("dev-a", () => t);
    const a = hlc.now();
    t = 1000;
    expect(hlc.now() > a).toBe(true);
  });
  it("resets the counter when physical time advances", () => {
    let t = 1000;
    const hlc = createHlc("dev-a", () => t);
    hlc.now();
    t = 2000;
    expect(parseHlc(hlc.now())?.counter).toBe(0);
  });
  it("receive moves ahead of a remote timestamp", () => {
    const remote = createHlc("dev-b", () => 9000).now();
    const local = createHlc("dev-a", () => 1000);
    const merged = local.receive(remote);
    expect(merged > remote).toBe(true);
    expect(local.now() > merged).toBe(true);
  });
  it("ignores malformed remote values", () => {
    const hlc = createHlc("dev-a", () => 1000);
    expect(parseHlc(hlc.receive("garbage"))?.ms).toBe(1000);
  });
  it("keeps device ids containing dashes", () => {
    const hlc = createHlc("1234-abcd-5678", () => 1);
    expect(parseHlc(hlc.now())?.deviceId).toBe("1234-abcd-5678");
  });
});
