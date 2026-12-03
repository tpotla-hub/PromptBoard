// Page-level style choices (DESIGN_SPEC.md §8): bounded options the AI picks;
// the renderer decides how they look. Shared by every page kind, so v2 website
// pages can reuse it.

import * as z from "zod";
import { HEX_PATTERN, isPaletteName } from "../color";
import { DEFAULT_PRIMARY, maxNotes, moodNames, paletteNames, type MoodName } from "../tokens";
import { list, text } from "./primitives";

const names = paletteNames.map((n) => `"${n}"`).join(", ");

/**
 * A palette name or a hex. One string (not a union) so a wrong value gets one
 * readable message. Whether a hex is readable depends on the theme, so that
 * check is on the dashboard (see dashboard.ts).
 */
export const ColorChoiceSchema = z
  .string()
  .refine((v) => isPaletteName(v) || HEX_PATTERN.test(v), {
    message: `must be a palette name (${names}) or a 6-digit hex like "#E8590C"`,
  })
  .describe(`A palette name (${names}), or a 6-digit hex like "#E8590C" only for a specific shade.`);

export const MoodSchema = z
  .enum(moodNames as [MoodName, ...MoodName[]])
  .describe('"minimal" (calm, the default) or "playful" (fun, colourful).');

export const StyleSchema = z.object({
  mood: MoodSchema.default("minimal"),
  primary: ColorChoiceSchema.default(DEFAULT_PRIMARY).describe(
    `Main colour: charts, active nav item, links. ${ColorChoiceSchema.description}`,
  ),
  secondary: ColorChoiceSchema.optional().describe(
    "Second colour, only when the user names two: comparison series, donut, avatars. Same options as primary.",
  ),
});

/** Things the AI substituted or couldn't do, shown to the user in the plugin (never drawn). */
export const NotesSchema = list(text("note"), 0, maxNotes).describe(
  "Short notes to the user about anything you substituted or couldn't do. Empty if nothing.",
);

export type Style = z.output<typeof StyleSchema>;
