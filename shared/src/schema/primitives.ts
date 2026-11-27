// Building blocks shared by every schema.
//
// Every limit comes from ../tokens.ts so the spec, tokens and schema can't disagree.
// Keep schemas JSON-Schema friendly (no transforms): the server turns them into
// the schema description in the LLM's system prompt. Cross-field rules use
// refine/superRefine, which only run during validation.

import * as z from "zod";
import { layout, textLimits, type TextLimit } from "../tokens";

/** Non-empty text capped at the character limit for its slot. */
export const text = (slot: TextLimit) =>
  z
    .string()
    .min(1, "must not be empty")
    .max(textLimits[slot], `must be at most ${textLimits[slot]} characters`);

/** A 6-digit hex colour like "#3E63DD". */
export const hexColor = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'must be a 6-digit hex colour like "#3E63DD"');

/** A list with a required length range. */
export const list = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z
    .array(item)
    .min(min, `must have at least ${min} item${min === 1 ? "" : "s"}`)
    .max(max, `must have at most ${max} items`);

/**
 * A list that is either empty (the component shows its empty state) or
 * within min–max items.
 */
export const listOrEmpty = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z
    .array(item)
    .max(max, `must have at most ${max} items`)
    .refine((items) => items.length === 0 || items.length >= min, {
      message: `must be empty (shows the empty state) or have at least ${min} items`,
    });

/** Card width as a fraction of its row. See DESIGN_SPEC.md §3. */
export const SpanSchema = z
  .enum(layout.dashboard.cardSpans)
  .describe("Card width as a fraction of the row. Spans in a row must add up to 1.");

/** Fields every component has, regardless of type. */
export const componentBase = {
  span: SpanSchema.optional(),
};

/** Fields every card with a header has. */
export const cardBase = {
  ...componentBase,
  title: text("cardTitle"),
};

/** Chart value prefix/suffix, e.g. "$" and "k". */
export const valueAffixes = {
  yPrefix: text("valueAffix").optional().describe('Shown before axis values, e.g. "$"'),
  ySuffix: text("valueAffix").optional().describe('Shown after axis values, e.g. "k" or "%"'),
};

/** Non-negative chart value (charts start at 0). */
export const chartValue = z.number().nonnegative("must be 0 or more");
