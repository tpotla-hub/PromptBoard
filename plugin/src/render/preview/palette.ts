// Review board (not a dashboard): every palette colour in both themes, as it's
// used (DESIGN_SPEC.md §8.1). Per colour: the data shade with its contrast on
// the card, the playful page tint, the pill tint, and the hero card fill with
// its ink. For reviewing the palette in Figma; never part of a dashboard.

import {
  colors,
  contrastRatio,
  decorativeTint,
  mix,
  moods,
  palette,
  paletteNames,
  radius,
  readableFill,
  space,
  type ThemeName,
} from "@promptboard/shared";
import { loadFonts } from "../fonts";
import { placeOnCanvas } from "../index";
import { append, frame, text } from "../layout";
import { hexToRgb } from "../theme";

const SWATCH = { width: 72, height: 36 } as const;
const solid = (hex: string, opacity = 1): SolidPaint[] => [{ type: "SOLID", color: hexToRgb(hex), opacity }];

export async function renderPaletteBoard(): Promise<FrameNode> {
  await loadFonts();
  const light = colors.light;
  const root = frame({
    name: "Review / Palette swatches",
    direction: "HORIZONTAL",
    padding: space[8],
    gap: space[8],
    fills: solid(light.background),
  });
  try {
    for (const theme of ["light", "dark"] as const) append(root, panel(theme));
  } catch (error) {
    root.remove();
    throw error;
  }
  placeOnCanvas(root);
  return root;
}

function panel(theme: ThemeName): FrameNode {
  const c = colors[theme];
  const root = frame({
    name: `Palette / ${theme}`,
    direction: "VERTICAL",
    padding: space[6],
    gap: space[3],
    radius: radius.lg,
    fills: solid(c.surface),
    strokes: solid(c.border),
  });
  append(root, text({ name: "Title", content: `${theme === "light" ? "Light" : "Dark"} theme`, style: "sectionTitle", fills: solid(c.text) }));
  append(
    root,
    text({
      name: "Legend",
      content: "Data colour (contrast on cards) · page tint (playful) · pill tint · hero card fill + text",
      style: "small",
      fills: solid(c.textMuted),
    }),
  );

  for (const name of paletteNames) {
    const hex = palette[name][theme];
    const row = append(root, frame({ name: `Colour / ${name}`, direction: "HORIZONTAL", gap: space[3], crossAlign: "CENTER" }));

    append(row, swatch("Data", solid(hex)));
    append(row, swatch("Page tint", solid(mix(c.background, hex, moods.playful.pageTint[theme])), solid(c.border)));
    append(row, swatch("Pill tint", solid(mix(c.surface, hex, decorativeTint.pill))));

    const hero = readableFill(hex);
    const heroChip = append(row, swatch("Hero", solid(hero.fill)));
    heroChip.primaryAxisAlignItems = "CENTER";
    heroChip.counterAxisAlignItems = "CENTER";
    append(heroChip, text({ name: "Ink", content: "1.28M", style: "label", weight: 600, fills: solid(hero.ink) }));

    const label = append(row, frame({ name: "Label", direction: "VERTICAL" }));
    append(label, text({ name: "Name", content: name, style: "label", fills: solid(c.text) }));
    const ratio = contrastRatio(hex, c.surface).toFixed(2);
    const darkened = hero.fill !== hex.toUpperCase() ? " · hero fill darkened" : "";
    append(label, text({ name: "Detail", content: `${hex} · ${ratio}:1${darkened}`, style: "small", fills: solid(c.textMuted) }));
  }
  return root;
}

function swatch(name: string, fills: Paint[], strokes?: Paint[]): FrameNode {
  return frame({
    name,
    direction: "HORIZONTAL",
    width: SWATCH.width,
    height: SWATCH.height,
    radius: radius.md,
    fills,
    strokes,
  });
}
