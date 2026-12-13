import { describe, expect, it } from "vitest";
import { parseCrystal, parseCrystalFromText } from "./crystal.js";

const valid = { summary: "S", feedback: "F", flashcards: [{ front: "Q", back: "A" }] };

describe("parseCrystal", () => {
  it("accepts a minimal crystal and fills optional lists", () => {
    const r = parseCrystal(valid);
    expect(r.ok && r.value.gaps).toEqual([]);
  });
  it("rejects missing summary and bad cards", () => {
    expect(parseCrystal({ ...valid, summary: " " }).ok).toBe(false);
    expect(parseCrystal({ ...valid, flashcards: [{ front: "Q" }] }).ok).toBe(false);
    expect(parseCrystal([]).ok).toBe(false);
  });
  it("trims and caps list sizes", () => {
    const r = parseCrystal({ ...valid, gaps: Array.from({ length: 30 }, (_, i) => ` g${i} `) });
    expect(r.ok && r.value.gaps.length).toBe(12);
    expect(r.ok && r.value.gaps[0]).toBe("g0");
  });
});

describe("parseCrystalFromText", () => {
  it("extracts fenced JSON from prose", () => {
    const r = parseCrystalFromText(`Here you go:\n\`\`\`json\n${JSON.stringify(valid)}\n\`\`\`\nEnjoy!`);
    expect(r.ok).toBe(true);
  });
  it("extracts a bare object and reports invalid JSON", () => {
    expect(parseCrystalFromText(`x ${JSON.stringify(valid)} y`).ok).toBe(true);
    expect(parseCrystalFromText("{ nope").ok).toBe(false);
  });
});
