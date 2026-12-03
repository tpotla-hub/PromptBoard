// Card widths from spans (DESIGN_SPEC.md §3 "How cards arrange in rows").
// Used by the schema (spans must add up to 1) and the renderer (card widths),
// so both follow the same definition.

import { layout, patternLayout, type CardSpan } from "./tokens";

/** Each span in twelfths, so spans add up exactly (no floating-point error). */
export const SPAN_TWELFTHS: Record<CardSpan, number> = {
  "1/4": 3,
  "1/3": 4,
  "1/2": 6,
  "2/3": 8,
  "3/4": 9,
  "1/1": 12,
};

const { frameWidth, sidebarWidth, contentPadding, cardGap } = layout.dashboard;

/** The width rows fill and the gap between cards: differs with a pattern on (§8.5). */
export interface RowSpacing {
  readonly contentWidth: number;
  readonly cardGap: number;
}

/** Width of the content area that rows fill: 1440 − 240 − 2 × 32 = 1136. */
export const contentWidth = frameWidth - sidebarWidth - 2 * contentPadding;

export const defaultRowSpacing: RowSpacing = { contentWidth, cardGap };

/**
 * With a pattern on, the sidebar floats: 1440 − 48 (padding) − 240 (sidebar) − 40 (gap)
 * − 48 (padding) = 1064, and cards are 40 apart.
 */
export const patternRowSpacing: RowSpacing = {
  contentWidth: frameWidth - 2 * patternLayout.pagePadding - sidebarWidth - patternLayout.gap,
  cardGap: patternLayout.gap,
};

/**
 * Card widths for one row.
 * width = span × (contentWidth − cardGap × (cards − 1)); with no spans, equal widths.
 * Assumes the row is valid (all spans or none; spans add up to 1).
 */
export function cardWidths(spans: readonly (CardSpan | undefined)[], spacing: RowSpacing = defaultRowSpacing): number[] {
  const { contentWidth, cardGap } = spacing;
  const available = contentWidth - cardGap * (spans.length - 1);
  if (spans.every((s) => s !== undefined)) {
    return spans.map((s) => (SPAN_TWELFTHS[s as CardSpan] / 12) * available);
  }
  return spans.map(() => available / spans.length);
}
