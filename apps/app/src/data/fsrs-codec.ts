import { newCard, type Card } from "@geodo/core";

/** ts-fsrs Card with Date fields turned into ISO strings, safe for JSON and sync. */
export function serializeFsrs(card: Card): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(card)) {
    if (value instanceof Date) out[key] = Number.isNaN(value.getTime()) ? null : value.toISOString();
    else if (value !== undefined) out[key] = value;
  }
  return out;
}

function toDate(value: unknown): Date | undefined {
  if (typeof value !== "string" && typeof value !== "number" && !(value instanceof Date)) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/** Rebuilds a Card from serialized data, falling back to a new card for missing or malformed fields. */
export function deserializeFsrs(data: Record<string, unknown>, fallbackNow: number): Card {
  const base = newCard(fallbackNow) as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(data ?? {})) {
    if (key === "due" || key === "last_review") continue;
    if (key in base && typeof value === typeof base[key]) out[key] = value;
    else if (key === "learning_steps" && typeof value === "number") out[key] = value;
  }
  out.due = toDate(data?.due) ?? base.due;
  const last = toDate(data?.last_review);
  if (last) out.last_review = last;
  else delete out.last_review;
  return out as unknown as Card;
}
