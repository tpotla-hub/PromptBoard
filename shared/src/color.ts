// Colour maths shared by the schema (contrast checks) and the renderer. Pure:
// no figma.*, no DOM. Hex values are "#RRGGBB" (already validated).

import { colors, contrast, inkOnColor, palette, type PaletteName, type ThemeName } from "./tokens";

type Rgb = { r: number; g: number; b: number }; // 0–255

export const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function isPaletteName(value: string): value is PaletteName {
  return Object.prototype.hasOwnProperty.call(palette, value);
}

/** A colour choice ("orange" or "#EA580C") → its hex for this theme. */
export function resolveColor(choice: string, theme: ThemeName): string {
  return isPaletteName(choice) ? palette[choice][theme] : choice.toUpperCase();
}

function toRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

/** WCAG relative luminance. */
function luminance(hex: string): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const { r, g, b } = toRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio, 1–21. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `top` painted at `opacity` over `base` (what the eye sees). */
export function mix(base: string, top: string, opacity: number): string {
  const a = toRgb(base);
  const b = toRgb(top);
  const t = Math.min(1, Math.max(0, opacity));
  return toHex({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
}

/** The theme's card surface: what data colours are checked against. */
export function surfaceOf(theme: ThemeName): string {
  return colors[theme].surface;
}

/** Whether a data colour (line, bar, donut) is readable on this theme's cards. */
export function meetsGraphicsContrast(hex: string, theme: ThemeName): boolean {
  return contrastRatio(hex, surfaceOf(theme)) >= contrast.graphics;
}

/** White or dark ink, whichever contrasts more with `fill` (text on a filled card). */
export function inkFor(fill: string): string {
  return contrastRatio(inkOnColor.light, fill) >= contrastRatio(inkOnColor.dark, fill) ? inkOnColor.light : inkOnColor.dark;
}

/**
 * A fill that its ink reaches `contrast.text` on. Most colours already do; a
 * mid-tone where neither ink does is darkened step by step (then white ink wins).
 */
export function readableFill(fill: string): { fill: string; ink: string } {
  let current = fill;
  for (let step = 0; step <= 20; step++) {
    const ink = inkFor(current);
    if (contrastRatio(ink, current) >= contrast.text) return { fill: current, ink };
    current = mix(fill, "#000000", (step + 1) * 0.05);
  }
  return { fill: current, ink: inkFor(current) };
}

/**
 * `color` as text on `background`: unchanged if it reaches `contrast.text`,
 * otherwise moved toward the theme's text colour until it does.
 */
export function textSafe(color: string, background: string, theme: ThemeName): string {
  const target = colors[theme].text;
  for (let step = 0; step <= 20; step++) {
    const candidate = mix(color, target, step * 0.05);
    if (contrastRatio(candidate, background) >= contrast.text) return candidate;
  }
  return target;
}
