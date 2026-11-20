import { fontFamily, fontWeightStyle, type FontWeight } from "@promptboard/shared";

/** Figma font for a token weight, e.g. 600 → Inter "Semi Bold". */
export function fontName(weight: FontWeight): FontName {
  return { family: fontFamily, style: fontWeightStyle[weight] };
}

let loaded: Promise<void> | undefined;

/** Loads every Inter weight the tokens use. Safe to call repeatedly. */
export function loadFonts(): Promise<void> {
  if (!loaded) {
    const weights = Object.keys(fontWeightStyle).map(Number) as FontWeight[];
    loaded = Promise.all(weights.map((w) => figma.loadFontAsync(fontName(w)))).then(() => {});
    // Allow a retry after a failure (e.g. font briefly unavailable).
    loaded.catch(() => (loaded = undefined));
  }
  return loaded;
}
