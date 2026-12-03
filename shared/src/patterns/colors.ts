// Wallpaper colours from contrast targets (DESIGN_SPEC.md §8.5). Pure.
//
// Base: the theme's page background mixed with the decorative colour (light: a
// pale tint; dark: a deep tone, never black), pushed further only if cards
// wouldn't stand apart from it. Each motif layer: the base mixed toward its palette
// colour until it reaches the layer's contrast target against the base.

import { contrastRatio, mix } from "../color";
import { colors, patternLimits, patternStrength, type PatternStrength, type ThemeName } from "../tokens";
import type { ColorRole, LayerWeight } from "./types";

export type PatternColors = "primary" | "secondary" | "both";

export interface WallpaperColors {
  /** The wallpaper's base (the page fill behind the tiles). */
  readonly ground: string;
  /** A layer's colour. */
  layer(role: ColorRole, weight: LayerWeight): string;
  /** The contrast a layer was aimed at (for tests and the review board). */
  target(weight: LayerWeight): number;
}

/** Smallest mix of `top` into `base` that reaches `ratio` against `against` (or all of `top` if it can't). */
function mixToContrast(base: string, top: string, ratio: number, against: string = base): string {
  if (contrastRatio(mix(base, top, 1), against) < ratio) return mix(base, top, 1);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (contrastRatio(mix(base, top, mid), against) >= ratio) hi = mid;
    else lo = mid;
  }
  return mix(base, top, hi);
}

/**
 * @param primary   the dashboard's resolved primary hex for this theme
 * @param secondary the resolved secondary hex, if any
 * @param choice    which palette colours the pattern uses
 */
export function wallpaperColors(
  theme: ThemeName,
  strength: PatternStrength,
  primary: string,
  secondary: string | undefined,
  choice: PatternColors,
): WallpaperColors {
  const t = patternStrength[theme][strength];
  const page = colors[theme];

  // Base: the page background tinted with the decorative colour (the secondary,
  // else the primary, as for the playful page tint), so orange + pink gets a
  // cream-pink base on light and a deep plum on dark rather than brown. Nudged
  // further if the cards wouldn't stand apart from it.
  const second = secondary ?? primary;
  const decor = choice === "primary" ? primary : second;
  let ground = mix(page.background, decor, t.ground);
  if (contrastRatio(ground, page.surface) < patternLimits.cardSeparation) {
    ground = mixToContrast(ground, decor, patternLimits.cardSeparation, page.surface);
  }

  const colorFor = (role: ColorRole) => {
    if (choice === "primary") return primary;
    if (choice === "secondary") return second;
    return role === "primary" ? primary : second;
  };
  const max = patternLimits.maxLayerContrast[theme];
  const target = (weight: LayerWeight) => Math.min(t.layers[weight - 1], max);

  return {
    ground,
    layer: (role, weight) => mixToContrast(ground, colorFor(role), target(weight)),
    target,
  };
}
