import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GeodoDb } from "../../data/db";
import { createReflection } from "../../data/reflections";
import { importCrystal } from "./paste-import";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
});

let db: GeodoDb;
let n = 0;
beforeEach(async () => {
  db = new GeodoDb(`paste-${n++}`);
  await db.open();
});

const reflect = () =>
  createReflection(
    { sourceType: "other", sourceId: null, sourceTitle: "T", prompt: "free", text: "hello", inputMode: "text", audioSeconds: null, lang: "en" },
    db,
  );

const reply = JSON.stringify({
  summary: "S",
  feedback: "F",
  flashcards: [{ front: "Q", back: "A" }],
});

describe("importCrystal", () => {
  it("saves a valid reply (even fenced in prose) and creates cards", async () => {
    const r = await reflect();
    const addCards = vi.fn(async () => {});
    const res = await importCrystal(r.id, `Here you go:\n\`\`\`json\n${reply}\n\`\`\``, { db, addCards });
    expect(res).toEqual({ ok: true });
    const saved = await db.reflections.get(r.id);
    expect(saved?.status).toBe("crystallized");
    expect(saved?.crystal?.summary).toBe("S");
    expect(saved?.crystallizedAt).not.toBeNull();
    expect(saved?.dirty).toBe(1);
    expect(saved && saved.hlc > r.hlc).toBe(true);
    expect(addCards).toHaveBeenCalledWith(r.id, [{ front: "Q", back: "A" }]);
  });

  it("rejects invalid replies without touching the reflection", async () => {
    const r = await reflect();
    const addCards = vi.fn(async () => {});
    expect(await importCrystal(r.id, "no json here", { db, addCards })).toMatchObject({ ok: false, reason: "invalid" });
    expect(await importCrystal(r.id, '{"summary":"x"}', { db, addCards })).toMatchObject({ ok: false, reason: "invalid" });
    expect(await importCrystal(r.id, "   ", { db, addCards })).toEqual({ ok: false, reason: "empty" });
    expect((await db.reflections.get(r.id))?.status).toBe("pending");
    expect(addCards).not.toHaveBeenCalled();
  });

  it("reports a missing reflection", async () => {
    expect(await importCrystal("nope", reply, { db, addCards: async () => {} })).toMatchObject({ ok: false, reason: "missing" });
  });
});
