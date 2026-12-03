// Pattern engine tests (Node only, free): geometry, seamless tiles, colours.
// Run with: npm run test:patterns

import {
  boundsOf,
  buildTile,
  colors,
  contrastRatio,
  insidePolygon,
  outlinePoints,
  paisleyOutline,
  paisleyShapes,
  palette,
  paletteNames,
  patternLimits,
  patternSets,
  patternStrength,
  wrapInTile,
  wallpaperColors,
  type LayerWeight,
  type PatternStrength,
  type ThemeName,
} from "../src";

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

let failures = 0;
function check(name: string, fn: () => string | void) {
  try {
    const note = fn();
    console.log(`  ${green("✓")} ${name}${note ? dim(`  ${note}`) : ""}`);
  } catch (error) {
    failures++;
    console.log(`  ${red("✗")} ${name}\n    ${red(error instanceof Error ? error.message : String(error))}`);
  }
}
function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const PATH_SYNTAX = /^(?:[MLCZ](?: -?\d+(?:\.\d+)?)*)(?: [MLCZ](?: -?\d+(?:\.\d+)?)*)*$/;
const THEMES: ThemeName[] = ["light", "dark"];
const STRENGTHS: PatternStrength[] = ["subtle", "medium", "bold"];

/* Motifs ---------------------------------------------------------------- */

console.log("\nMotifs (every set, every motif)\n");

for (const [setName, set] of Object.entries(patternSets)) {
  for (const [motifName, motif] of Object.entries(set.motifs)) {
    const id = `${setName}/${motifName}`;

    check(`${id}: tile builds; every layer is valid Figma path data (M, L, C, Z only)`, () => {
      const tile = buildTile(motif);
      for (const layer of tile.layers) {
        expect(layer.data.length > 0, `layer "${layer.name}" is empty`);
        expect(PATH_SYNTAX.test(layer.data), `layer "${layer.name}" has invalid path data: ${layer.data.slice(0, 60)}…`);
        expect(!/NaN|Infinity/.test(layer.data), `layer "${layer.name}" has NaN/Infinity`);
      }
      const kb = tile.layers.reduce((n, l) => n + l.data.length, 0) / 1024;
      return `${tile.layers.length} layers, ${tile.layers.reduce((n, l) => n + l.shapeCount, 0)} shapes, ${kb.toFixed(1)} KB`;
    });

    check(`${id}: seamless: every shape lands in the tile; one straddling an edge also appears on the opposite side`, () => {
      const { width, height } = motif.tile;
      let straddling = 0;
      for (const layer of motif.layers(motif.defaults)) {
        for (const shape of layer.shapes) {
          const copies = wrapInTile(shape, width, height);
          expect(copies.length >= 1, `layer "${layer.name}": a shape is more than one tile outside and was lost`);
          for (const copy of copies) {
            const c = boundsOf(copy);
            expect(c.maxX > 0 && c.minX < width && c.maxY > 0 && c.minY < height, `layer "${layer.name}": a copy lies outside the tile`);
          }
          const b = boundsOf(shape);
          const straddlesX = (b.minX < 0 && b.maxX > 0) || (b.minX < width && b.maxX > width);
          const straddlesY = (b.minY < 0 && b.maxY > 0) || (b.minY < height && b.maxY > height);
          if (!straddlesX && !straddlesY) continue;
          straddling++;
          const has = (dx: number, dy: number) =>
            copies.some((copy) => {
              const c = boundsOf(copy);
              return Math.abs(c.minX - (b.minX + dx)) < 1e-6 && Math.abs(c.minY - (b.minY + dy)) < 1e-6;
            });
          if (straddlesX) {
            const dx = b.minX < 0 ? width : -width;
            expect(has(dx, 0) || copies.some((copy) => Math.abs(boundsOf(copy).minX - (b.minX + dx)) < 1e-6), `layer "${layer.name}": no copy on the opposite side (x)`);
          }
          if (straddlesY) {
            const dy = b.minY < 0 ? height : -height;
            expect(copies.some((copy) => Math.abs(boundsOf(copy).minY - (b.minY + dy)) < 1e-6), `layer "${layer.name}": no copy on the opposite side (y)`);
          }
        }
      }
      return `${straddling} edge-straddling shapes wrapped`;
    });

    check(`${id}: deterministic (same parameters → identical tile)`, () => {
      expect(JSON.stringify(buildTile(motif)) === JSON.stringify(buildTile(motif)), "two builds differ");
    });

    check(`${id}: uses both colour roles and all three layer weights`, () => {
      const layers = motif.layers(motif.defaults);
      expect(new Set(layers.map((l) => l.role)).size === 2, "needs primary and secondary layers");
      expect(new Set(layers.map((l) => l.weight)).size === 3, "needs weights 1, 2 and 3 (soft to strong)");
    });
  }
}

/* Paisley geometry ------------------------------------------------------ */

console.log("\nPaisley geometry\n");

check("dot border: every dot sits outside the paisley outline", () => {
  const outline = outlinePoints(paisleyOutline, 48);
  const { dotCentres } = paisleyShapes(patternSets.indianTextiles.motifs.paisley.defaults);
  const inside = dotCentres.filter((p) => insidePolygon(p, outline));
  expect(inside.length === 0, `${inside.length} of ${dotCentres.length} dots are inside the outline`);
  return `${dotCentres.length} dots`;
});

check("echo bands are bands (inner edge reversed: a hole under the non-zero rule too)", () => {
  const { echoes } = paisleyShapes({ echoes: 3, petals: 6, dotSpacing: 8 });
  expect(echoes.length === 3, `${echoes.length} echo bands for echoes: 3`);
  for (const echo of echoes) {
    const subpaths = echo.filter((cmd) => cmd.c === "M").length;
    expect(subpaths === 2, `an echo band has ${subpaths} subpaths, expected 2`);
  }
});

check("parameters are clamped (echoes 0 → 1, petals 20 → 8)", () => {
  const s = paisleyShapes({ echoes: 0, petals: 20, dotSpacing: 8 });
  expect(s.echoes.length === 1, `echoes ${s.echoes.length}`);
  expect(s.flower.length === 8, `petals ${s.flower.length}`);
});

/* Colours ---------------------------------------------------------------- */

console.log("\nWallpaper colours (every palette pair × theme × strength)\n");

const pairs: [string, string | undefined][] = [
  ...paletteNames.map((n) => [n, undefined] as [string, undefined]),
  ["orange", "pink"],
  ["indigo", "madder"],
  ["teal", "marigold"],
  ["blue", "rose"],
];

for (const theme of THEMES) {
  for (const strength of STRENGTHS) {
    check(`${theme} · ${strength}: cards stand apart; layers hit their targets, never over the cap`, () => {
      let capped = 0;
      for (const [p, s] of pairs) {
        const primary = palette[p as keyof typeof palette][theme];
        const secondary = s ? palette[s as keyof typeof palette][theme] : undefined;
        for (const choice of ["both", "primary", "secondary"] as const) {
          const c = wallpaperColors(theme, strength, primary, secondary, choice);
          const separation = contrastRatio(c.ground, colors[theme].surface);
          expect(separation >= patternLimits.cardSeparation - 0.005, `${p}+${s ?? "-"} ${choice}: cards vs base ${separation.toFixed(2)}:1`);
          for (const role of ["primary", "secondary"] as const) {
            for (const w of [1, 2, 3] as LayerWeight[]) {
              const ratio = contrastRatio(c.layer(role, w), c.ground);
              expect(ratio <= patternLimits.maxLayerContrast[theme] + 0.01, `${p}+${s ?? "-"} ${role} w${w}: ${ratio.toFixed(2)}:1 is over the cap`);
              if (ratio < c.target(w) - 0.02) capped++; // the colour itself can't reach the target
            }
          }
        }
      }
      const t = patternStrength[theme][strength].layers;
      return `targets ${t.join(" / ")}${capped ? `; ${capped} layer colours couldn't reach their target (colour too close to the base)` : ""}`;
    });
  }
}

check("stronger = more contrast: weights 1 < 2 < 3 for orange + pink in every theme and strength", () => {
  for (const theme of THEMES) {
    for (const strength of STRENGTHS) {
      const c = wallpaperColors(theme, strength, palette.orange[theme], palette.pink[theme], "both");
      const r = ([1, 2, 3] as LayerWeight[]).map((w) => contrastRatio(c.layer("primary", w), c.ground));
      expect(r[0] < r[1] && r[1] < r[2], `${theme} ${strength}: ${r.map((x) => x.toFixed(2)).join(", ")}`);
    }
  }
});

console.log();
if (failures > 0) {
  console.log(red(`${failures} problem(s) found.`));
  process.exit(1);
}
console.log(green("All pattern checks passed."));
