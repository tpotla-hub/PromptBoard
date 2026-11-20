import type { Trend } from "@promptboard/shared";

export type Tone = "positive" | "negative" | "neutral";

/**
 * Whether a trend is good or bad news (DESIGN_SPEC.md §5.3).
 * The arrow shows direction; the colour shows meaning:
 *   up + upIsGood → positive, up + !upIsGood → negative (e.g. churn rising),
 *   down mirrors that, flat is always neutral.
 */
export function trendTone(direction: Trend["direction"], upIsGood: boolean): Tone {
  if (direction === "flat") return "neutral";
  return (direction === "up") === upIsGood ? "positive" : "negative";
}

export const trendArrow: Record<Trend["direction"], string> = {
  up: "↑",
  down: "↓",
  flat: "→",
};
