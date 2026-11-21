// Chart maths: axis rounding, value → position, number formatting.
// Pure functions (no figma.*), so they can be tested in Node.

/** Tidy step multipliers: the axis steps by one of these × a power of ten. */
const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

export interface AxisScale {
  /** Top of the axis (the highest gridline). Always > 0. */
  max: number;
  /** Gridline values from 0 up to `max`, evenly spaced. */
  ticks: number[];
}

/**
 * Rounds the axis up to a tidy maximum so gridline labels read like
 * 0 / 30 / 60 / 90 instead of 0 / 28 / 56 / 84.
 */
export function niceScale(maxValue: number, gridlines: number): AxisScale {
  const intervals = gridlines - 1;
  const raw = maxValue / intervals;
  let step = 1; // all-zero data still gets a 0–3 axis
  if (raw > 0) {
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const m = NICE_STEPS.find((s) => s * magnitude >= raw - 1e-9) ?? 10;
    step = clean(m * magnitude);
  }
  const ticks = Array.from({ length: gridlines }, (_, i) => clean(i * step));
  return { max: ticks[ticks.length - 1], ticks };
}

/** Value → y inside a plot of `height` (0 at the bottom, `max` at the top). */
export function valueToY(value: number, max: number, height: number): number {
  return height - (value / max) * height;
}

/** Line chart: points spread edge to edge across the plot. */
export function pointXs(count: number, width: number): number[] {
  return Array.from({ length: count }, (_, i) => (i * width) / (count - 1));
}

export interface BarLayout {
  barWidth: number;
  /** Bar width + gap: the space each bar (and its label) owns. */
  step: number;
  /** Left edge of each bar. */
  xs: number[];
}

/**
 * Bar chart: equal bars with gap = gapRatio × bar width, at most maxBarWidth
 * wide. When the bars hit the max, the group is centred in the plot.
 */
export function barLayout(count: number, width: number, gapRatio: number, maxBarWidth: number): BarLayout {
  const barWidth = Math.min(width / (count + gapRatio * (count - 1)), maxBarWidth);
  const step = barWidth * (1 + gapRatio);
  const groupWidth = count * barWidth + (count - 1) * barWidth * gapRatio;
  const start = (width - groupWidth) / 2;
  return { barWidth, step, xs: Array.from({ length: count }, (_, i) => start + i * step) };
}

/**
 * Number → display text for axis labels and donut legend values:
 * "$30k", "45 min", "2,400"; zero is just "$0" / "0".
 * Large numbers are shortened (12k, 1.2M) only when the AI gave no suffix of
 * its own, so "$84" + "k" never becomes "$84kk".
 * Written by hand because Figma's sandbox may not provide Intl.
 */
export function formatValue(value: number, prefix = "", suffix = ""): string {
  if (value === 0) return `${prefix}0`; // "$0", not "$0k"
  let body: string;
  if (!suffix && value >= 1e6) body = `${trim(value / 1e6, 1)}M`;
  else if (!suffix && value >= 1e4) body = `${trim(value / 1e3, 1)}k`;
  else body = withThousands(trim(value, 2));
  return `${prefix}${body}${suffix}`;
}

/** Rounds to at most `decimals` places and drops trailing zeros: 2.50 → "2.5". */
function trim(value: number, decimals: number): string {
  return String(Number(value.toFixed(decimals)));
}

function withThousands(numeric: string): string {
  const [int, frac] = numeric.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac ? `${grouped}.${frac}` : grouped;
}

/** Removes floating-point noise: 0.30000000000000004 → 0.3. */
function clean(n: number): number {
  return Number(n.toPrecision(12));
}
