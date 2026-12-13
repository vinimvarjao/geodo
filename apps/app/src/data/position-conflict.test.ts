import { describe, expect, it } from "vitest";
import { findAheadPosition, pickInitialPosition } from "./position-conflict";
import type { Position } from "./types";

const pos = (deviceId: string, progress: number, ms: number): Position => ({
  bookId: "b",
  deviceId,
  cfi: deviceId,
  progress,
  snippet: "",
  chapter: "",
  hlc: `${String(ms).padStart(15, "0")}-00000-${deviceId}`,
  updatedAt: ms,
});

describe("position conflict", () => {
  it("offers a newer position that is more than 1% ahead", () => {
    expect(findAheadPosition([pos("me", 0.1, 1), pos("phone", 0.42, 2)], "me")?.deviceId).toBe("phone");
  });
  it("ignores small leads, older positions and own device", () => {
    expect(findAheadPosition([pos("me", 0.1, 1), pos("phone", 0.105, 2)], "me")).toBeUndefined();
    expect(findAheadPosition([pos("me", 0.1, 5), pos("phone", 0.9, 2)], "me")).toBeUndefined();
    expect(findAheadPosition([pos("me", 0.1, 1)], "me")).toBeUndefined();
  });
  it("opens at the own position, else the newest", () => {
    expect(pickInitialPosition([pos("me", 0.1, 1), pos("phone", 0.5, 2)], "me")?.deviceId).toBe("me");
    expect(pickInitialPosition([pos("a", 0.1, 1), pos("b", 0.5, 2)], "me")?.deviceId).toBe("b");
  });
});
