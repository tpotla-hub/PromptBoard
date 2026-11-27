import { colors, type ColorTokens, type Dashboard, type ThemeName } from "@promptboard/shared";

export type ColorName = keyof ColorTokens;

/** Everything components need to know about the current theme. */
export interface RenderContext {
  /** Current theme, for the few tokens that differ by theme (e.g. the donut ramp). */
  theme: ThemeName;
  /** Theme colours with the user's accent applied. */
  colors: Record<ColorName, string>;
  /** Solid fill for a colour token, optionally at an opacity (0–1). */
  paint(name: ColorName, opacity?: number): SolidPaint[];
}

export function createContext(dashboard: Dashboard): RenderContext {
  const resolved = { ...colors[dashboard.theme], accent: dashboard.accent };
  return {
    theme: dashboard.theme,
    colors: resolved,
    paint: (name, opacity = 1) => [{ type: "SOLID", color: hexToRgb(resolved[name]), opacity }],
  };
}

/** "#3E63DD" → Figma RGB (0–1 channels). Hex is already validated by the schema. */
export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}
