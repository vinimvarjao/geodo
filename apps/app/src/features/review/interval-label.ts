import type { useTranslation } from "@geodo/i18n";
import { describeInterval } from "../../data/cards";

const keys = {
  minute: "review.unitMinute",
  hour: "review.unitHour",
  day: "review.unitDay",
  month: "review.unitMonth",
  year: "review.unitYear",
} as const;

export function intervalLabel(t: ReturnType<typeof useTranslation>["t"], ms: number): string {
  const { value, unit } = describeInterval(ms);
  return t(keys[unit], { value });
}
