// A dashboard's pattern choice (DESIGN_SPEC.md §8.5). Until the schema gets
// `style.pattern` (step C9) this is a renderer option, set by example entries;
// C9 turns it into a schema field with the same shape.

import type { PatternStrength } from "../tokens";
import type { PatternColors } from "./colors";
import type { PatternSetName } from "./index";

export type PatternPlacement = "wallpaper" | "doodles" | "both";

export interface PatternChoice {
  readonly set: PatternSetName;
  readonly motif: string;
  readonly placement: PatternPlacement;
  readonly strength: PatternStrength;
  readonly colors: PatternColors;
}

/** What the renderer uses for anything the user didn't name. */
export const patternDefaults = {
  placement: "wallpaper",
  strength: "medium",
  colors: "both",
} as const satisfies Pick<PatternChoice, "placement" | "strength" | "colors">;
