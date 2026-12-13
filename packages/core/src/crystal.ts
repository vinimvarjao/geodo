/**
 * A "crystal" is the structured result of processing a reflection with the
 * user's own AI assistant (via the MCP connector or a pasted JSON reply).
 * This module is the single source of truth for its shape and validation,
 * shared by apps/api (MCP tool input) and apps/app (paste import).
 */

export interface Flashcard {
  front: string;
  back: string;
}

export interface Crystal {
  /** 2–5 sentence synthesis of what the user understood, in their language. */
  summary: string;
  /** Direct, kind feedback on the reflection: what is solid, what is shaky. */
  feedback: string;
  /** Statements in the reflection that look wrong or imprecise. */
  misconceptions: string[];
  /** Important ideas from the source the reflection did not cover. */
  gaps: string[];
  /** Links to other ideas, books or the user's previous reflections. */
  connections: string[];
  /** Open questions to think about next. */
  questions: string[];
  /** Retrieval-practice cards (question on the front, answer on the back). */
  flashcards: Flashcard[];
  /** Free-form name of the assistant/model that produced it, if known. */
  model?: string;
}

export const CRYSTAL_LIMITS = {
  text: 4000,
  listItems: 12,
  flashcards: 20,
  cardSide: 600,
} as const;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown, field: string, max: number, required: boolean): ParseResult<string> {
  if (v === undefined || v === null) return required ? { ok: false, error: `${field} is required` } : { ok: true, value: "" };
  if (typeof v !== "string") return { ok: false, error: `${field} must be a string` };
  const s = v.trim();
  if (required && !s) return { ok: false, error: `${field} must not be empty` };
  return { ok: true, value: s.slice(0, max) };
}

function strList(v: unknown, field: string): ParseResult<string[]> {
  if (v === undefined || v === null) return { ok: true, value: [] };
  if (!Array.isArray(v)) return { ok: false, error: `${field} must be an array of strings` };
  const out: string[] = [];
  for (const item of v.slice(0, CRYSTAL_LIMITS.listItems)) {
    if (typeof item !== "string") return { ok: false, error: `${field} must be an array of strings` };
    const s = item.trim();
    if (s) out.push(s.slice(0, CRYSTAL_LIMITS.text));
  }
  return { ok: true, value: out };
}

/** Validates and normalizes untrusted input (AI output) into a Crystal. */
export function parseCrystal(input: unknown): ParseResult<Crystal> {
  if (!isObj(input)) return { ok: false, error: "crystal must be a JSON object" };
  const summary = str(input.summary, "summary", CRYSTAL_LIMITS.text, true);
  if (!summary.ok) return summary;
  const feedback = str(input.feedback, "feedback", CRYSTAL_LIMITS.text, true);
  if (!feedback.ok) return feedback;
  const lists = {} as Record<"misconceptions" | "gaps" | "connections" | "questions", string[]>;
  for (const key of ["misconceptions", "gaps", "connections", "questions"] as const) {
    const r = strList(input[key], key);
    if (!r.ok) return r;
    lists[key] = r.value;
  }
  const rawCards = input.flashcards ?? [];
  if (!Array.isArray(rawCards)) return { ok: false, error: "flashcards must be an array" };
  const flashcards: Flashcard[] = [];
  for (const c of rawCards.slice(0, CRYSTAL_LIMITS.flashcards)) {
    if (!isObj(c)) return { ok: false, error: "each flashcard must be an object with front and back" };
    const front = str(c.front, "flashcard.front", CRYSTAL_LIMITS.cardSide, true);
    if (!front.ok) return front;
    const back = str(c.back, "flashcard.back", CRYSTAL_LIMITS.cardSide, true);
    if (!back.ok) return back;
    flashcards.push({ front: front.value, back: back.value });
  }
  const model = str(input.model, "model", 100, false);
  if (!model.ok) return model;
  return {
    ok: true,
    value: {
      summary: summary.value,
      feedback: feedback.value,
      ...lists,
      flashcards,
      ...(model.value ? { model: model.value } : {}),
    },
  };
}

/**
 * Extracts the first JSON object from a pasted assistant reply (which may wrap
 * it in prose or a ```json fence) and validates it.
 */
export function parseCrystalFromText(text: string): ParseResult<Crystal> {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced?.[1] ?? text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!candidate.trim()) return { ok: false, error: "no JSON object found" };
  try {
    return parseCrystal(JSON.parse(candidate));
  } catch {
    return { ok: false, error: "invalid JSON" };
  }
}

/** JSON Schema of Crystal, used as the MCP tool input schema and in prompts. */
export const CRYSTAL_JSON_SCHEMA = {
  type: "object",
  required: ["summary", "feedback", "flashcards"],
  additionalProperties: false,
  properties: {
    summary: { type: "string", description: "2-5 sentence synthesis of what the user understood, in the user's language." },
    feedback: { type: "string", description: "Direct, kind feedback: what is solid and what is shaky." },
    misconceptions: { type: "array", items: { type: "string" }, maxItems: 12 },
    gaps: { type: "array", items: { type: "string" }, maxItems: 12 },
    connections: { type: "array", items: { type: "string" }, maxItems: 12 },
    questions: { type: "array", items: { type: "string" }, maxItems: 12 },
    flashcards: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        required: ["front", "back"],
        additionalProperties: false,
        properties: { front: { type: "string" }, back: { type: "string" } },
      },
    },
    model: { type: "string" },
  },
} as const;
