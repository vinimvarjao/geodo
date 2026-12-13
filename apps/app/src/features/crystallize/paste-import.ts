import { parseCrystalFromText } from "@geodo/core";
import { db as defaultDb, type GeodoDb } from "../../data/db";
import { saveCrystal } from "../../data/reflections";
import { addCardsFromCrystal } from "../../data/cards";

export type ImportResult = { ok: true } | { ok: false; reason: "empty" | "invalid" | "missing" | "save"; error?: string };

export interface ImportDeps {
  db?: GeodoDb;
  addCards?: typeof addCardsFromCrystal;
}

/**
 * Validates a pasted assistant reply and stores it as the reflection's crystal.
 * Cards are created locally only here: crystals pulled from the server already have theirs.
 */
export async function importCrystal(reflectionId: string, text: string, deps: ImportDeps = {}): Promise<ImportResult> {
  if (!text.trim()) return { ok: false, reason: "empty" };
  const parsed = parseCrystalFromText(text);
  if (!parsed.ok) return { ok: false, reason: "invalid", error: parsed.error };
  const store = deps.db ?? defaultDb;
  const saved = await saveCrystal(reflectionId, parsed.value, store);
  if (!saved) return { ok: false, reason: "missing" };
  try {
    await (deps.addCards ?? addCardsFromCrystal)(reflectionId, parsed.value.flashcards);
  } catch (e) {
    console.error("addCardsFromCrystal failed", e);
  }
  return { ok: true };
}
