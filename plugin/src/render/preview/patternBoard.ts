// Review board (not a dashboard): one motif's wallpaper in 3 colour pairs ×
// light/dark × 3 strengths, plus a parameter strip (DESIGN_SPEC.md §8.5).
// Each swatch has a small card on it, to judge cards against the wallpaper.
// Labels: motif number · theme · strength · pair, e.g. "1·L·M·b".

import {
  buildTile,
  colors,
  contrastRatio,
  palette,
  radius,
  space,
  wallpaperColors,
  type Motif,
  type PaletteName,
  type PatternStrength,
  type ThemeName,
} from "@promptboard/shared";
import { loadFonts } from "../fonts";
import { placeOnCanvas } from "../index";
import { append, frame, plainFrame, text } from "../layout";
import { tileComponent, tileGrid } from "../pattern/wallpaper";
import { hexToRgb } from "../theme";

const SWATCH = 320;
const solid = (hex: string): SolidPaint[] => [{ type: "SOLID", color: hexToRgb(hex) }];

const PAIRS: { id: string; primary: PaletteName; secondary: PaletteName }[] = [
  { id: "a", primary: "orange", secondary: "pink" },
  { id: "b", primary: "indigo", secondary: "madder" },
  { id: "c", primary: "teal", secondary: "marigold" },
];
const STRENGTHS: PatternStrength[] = ["subtle", "medium", "bold"];
const initial = (s: string) => s[0].toUpperCase();

export async function renderPatternBoard(motif: Motif<any>, motifNumber: number): Promise<FrameNode> {
  await loadFonts();
  const light = colors.light;
  const root = frame({
    name: `Review / Pattern board / ${motif.name}`,
    direction: "VERTICAL",
    padding: space[8],
    gap: space[6],
    fills: solid(light.background),
  });
  try {
    append(root, text({ name: "Title", content: `Pattern board · ${motifNumber}. ${motif.name}`, style: "pageTitle", fills: solid(light.text) }));
    append(
      root,
      text({
        name: "Legend",
        content:
          `Inspired by ${motif.inspiredBy}. Label = motif · theme (L/D) · strength (S/M/B) · colour pair ` +
          `(a orange + pink, b indigo + madder, c teal + marigold). Card on each swatch: its contrast with the base. ` +
          `Each swatch's top-left tile is its main component: edit it to recolour that swatch.`,
        style: "small",
        fills: solid(light.textMuted),
      }),
    );
    const grids = append(root, frame({ name: "Themes", direction: "HORIZONTAL", gap: space[8] }));
    for (const theme of ["light", "dark"] as const) append(grids, themePanel(motif, motifNumber, theme));
    append(root, parameterStrip(motif, motifNumber));
  } catch (error) {
    root.remove();
    throw error;
  }
  placeOnCanvas(root);
  return root;
}

function themePanel(motif: Motif<any>, n: number, theme: ThemeName): FrameNode {
  const c = colors[theme];
  const panel = frame({
    name: `Theme / ${theme}`,
    direction: "VERTICAL",
    padding: space[6],
    gap: space[4],
    radius: radius.lg,
    fills: solid(c.background),
    strokes: solid(c.border),
  });
  append(panel, text({ name: "Title", content: `${theme === "light" ? "Light" : "Dark"} theme`, style: "sectionTitle", fills: solid(c.text) }));
  for (const pair of PAIRS) {
    const row = append(panel, frame({ name: `Pair ${pair.id}`, direction: "HORIZONTAL", gap: space[4] }));
    for (const strength of STRENGTHS) {
      const label = `${n}·${initial(theme)}·${initial(strength)}·${pair.id}`;
      append(row, cell(motif, theme, strength, pair.primary, pair.secondary, label, {}));
    }
  }
  return panel;
}

/** Light · medium · pair a with the motif's parameters varied one at a time. */
function parameterStrip(motif: Motif<any>, n: number): FrameNode {
  const c = colors.light;
  const strip = frame({ name: "Parameters", direction: "VERTICAL", gap: space[4] });
  append(strip, text({ name: "Title", content: `Parameters (light · medium · a; defaults: ${describe(motif.defaults)})`, style: "sectionTitle", fills: solid(c.text) }));
  const row = append(strip, frame({ name: "Variants", direction: "HORIZONTAL", gap: space[4] }));
  for (const [key, value] of Object.entries(motif.defaults as Record<string, number>)) {
    const variants = [value * 0.5, value * 1.5].map((v) => (Number.isInteger(value) ? Math.round(v) : v));
    for (const v of variants) {
      if (v === value) continue;
      append(row, cell(motif, "light", "medium", "orange", "pink", `${n}·L·M·a · ${key} ${v}`, { [key]: v }));
    }
  }
  return strip;
}

const describe = (params: Record<string, number>) =>
  Object.entries(params)
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");

function cell(
  motif: Motif<any>,
  theme: ThemeName,
  strength: PatternStrength,
  primary: PaletteName,
  secondary: PaletteName,
  label: string,
  params: Record<string, number>,
): FrameNode {
  const c = colors[theme];
  const wc = wallpaperColors(theme, strength, palette[primary][theme], palette[secondary][theme], "both");
  const box = frame({ name: `Swatch ${label}`, direction: "VERTICAL", gap: space[2] });
  append(box, text({ name: "Label", content: label, style: "label", weight: 600, fills: solid(c.text) }));

  const swatch = append(box, plainFrame("Wallpaper", SWATCH, SWATCH));
  swatch.clipsContent = true;
  swatch.cornerRadius = radius.md;
  swatch.fills = solid(wc.ground);
  const tile = tileComponent(`Pattern tile / ${motif.name} · ${label}`, buildTile(motif, params), wc);
  tileGrid(swatch, tile, SWATCH, SWATCH, 0, true);

  // A card on the wallpaper: is it clearly separate? (≥ 1.15:1 plus its border)
  const card = frame({
    name: "Card",
    direction: "VERTICAL",
    width: 136,
    padding: space[3],
    gap: space[1],
    radius: radius.lg,
    fills: solid(c.surface),
    strokes: solid(c.border),
  });
  swatch.appendChild(card);
  card.x = SWATCH - 136 - space[4];
  card.y = SWATCH - card.height - space[4];
  append(card, text({ name: "Title", content: "Card", style: "label", weight: 600, fills: solid(c.text) }));
  append(card, text({ name: "Detail", content: `${contrastRatio(c.surface, wc.ground).toFixed(2)}:1 vs base`, style: "small", fills: solid(c.textMuted) }));
  return box;
}
