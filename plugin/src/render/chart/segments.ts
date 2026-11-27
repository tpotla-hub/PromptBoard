// Donut maths: grouping into "Other", percentages and arc angles.
// Pure functions (no figma.*), so they can be tested in Node.

export interface Slice {
  label: string;
  value: number;
  /** Legend text for the value (displayValue, or undefined → format the number). */
  displayValue?: string;
  /** True for the summed "Other" slice, which uses the muted colour. */
  isOther: boolean;
}

/**
 * Largest first. Beyond `maxNamed`, the remaining segments are summed into
 * one "Other" slice. Its value (the sum) sizes the arc and percentage; the
 * legend shows only the percentage (DESIGN_SPEC.md §5.6).
 */
export function groupSegments(
  segments: { label: string; value: number; displayValue?: string }[],
  maxNamed: number,
): Slice[] {
  const sorted = [...segments].sort((a, b) => b.value - a.value);
  if (sorted.length <= maxNamed) return sorted.map((s) => ({ ...s, isOther: false }));
  const named = sorted.slice(0, maxNamed).map((s) => ({ ...s, isOther: false }));
  const rest = sorted.slice(maxNamed).reduce((sum, s) => sum + s.value, 0);
  return [...named, { label: "Other", value: rest, isOther: true }];
}

/**
 * Whole percentages that always add up to exactly 100 (largest remainder
 * method). Plain rounding can give 99% or 101%.
 */
export function percentages(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (total === 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const result = exact.map(Math.floor);
  let left = 100 - result.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    result[i]++;
    left--;
  }
  return result;
}

/**
 * Start/end angle (radians) of each slice, clockwise from 12 o'clock.
 * Figma measures angles from 3 o'clock, clockwise, so 12 o'clock is −π/2.
 */
export function arcAngles(values: number[]): { start: number; end: number }[] {
  const total = values.reduce((a, b) => a + b, 0);
  let angle = -Math.PI / 2;
  return values.map((v) => {
    const start = angle;
    angle += total === 0 ? 0 : (v / total) * 2 * Math.PI;
    return { start, end: angle };
  });
}
