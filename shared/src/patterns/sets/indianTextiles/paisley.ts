// Paisley (buta), inspired by the paisley of Indian block prints and shawls.
// Original geometry: a teardrop with a curled tip from five cubic Béziers,
// a crisp outline band, nested echo bands, a filled core with a small flower in
// the belly, a dot border just outside the outline, and buti, leafy sprigs and
// dots in between.
// Nothing traced or copied. Two paisleys per tile, the second mirrored and
// half-dropped, so the repeat reads as a scattered field rather than a grid.

import {
  band,
  C,
  circle,
  flower,
  M,
  mapShape,
  place,
  pointsAlong,
  scaleAbout,
  Z,
  type Point,
  type Shape,
  petal,
  type Transform,
} from "../../geometry";
import type { Motif, MotifLayer } from "../../types";

export interface PaisleyParams {
  /** Echo bands inside the outline: 1–3. */
  echoes: number;
  /** Petals of the flower in the belly: 5–8. */
  petals: number;
  /** Distance between the dots of the border (px, before scaling). */
  dotSpacing: number;
}

/** The paisley outline in its own coordinates: belly bottom-left, tip curling top-right. ~80 × 118. */
export const paisleyOutline: Shape = [
  M([0, 50]),
  C([-35, 50], [-44, 12], [-32, -14]),
  C([-20, -40], [4, -58], [30, -64]),
  C([42, -67], [47, -56], [38, -50]),
  C([24, -42], [24, -24], [30, -6]),
  C([37, 16], [32, 50], [0, 50]),
  Z,
];

/** Centre of the belly: echoes shrink toward it, and the flower sits on it. */
export const bellyCentre: Point = [-3, 22];

/** Band scales (outer, inner) for 1–3 echoes, outermost first. */
const ECHO_BANDS: readonly (readonly [number, number])[] = [
  [0.84, 0.77],
  [0.68, 0.63],
  [0.55, 0.51],
];
const CORE_SCALE = 0.44;
/** The crisp outline band just inside the edge, like an outline block in block printing. */
const OUTLINE_SCALE = 0.94;

/** One paisley's shapes by layer, in its own coordinates. */
export function paisleyShapes(params: PaisleyParams) {
  const [cx, cy] = bellyCentre;
  const echoCount = Math.max(1, Math.min(3, Math.round(params.echoes)));
  const echoes = ECHO_BANDS.slice(0, echoCount).map(([outer, inner]) =>
    band(scaleAbout(paisleyOutline, cx, cy, outer), scaleAbout(paisleyOutline, cx, cy, inner)),
  );
  const petals = Math.max(5, Math.min(8, Math.round(params.petals)));
  const dotCentres = pointsAlong(paisleyOutline, params.dotSpacing, 6.5);
  return {
    body: [paisleyOutline],
    outline: [band(paisleyOutline, scaleAbout(paisleyOutline, cx, cy, OUTLINE_SCALE))],
    echoes,
    core: [scaleAbout(paisleyOutline, cx, cy, CORE_SCALE)],
    flower: flower(cx, cy, petals, 2.5, 12.5, 7.5, -Math.PI / 2, 0.55),
    flowerCentre: [circle(cx, cy, 3.2)],
    dots: dotCentres.map(([x, y]) => circle(x, y, 2.2)),
    dotCentres,
  };
}

/** A small five-petal buti for the space between paisleys. */
function buti(x: number, y: number, size: number, rotation: number): { petals: Shape[]; centre: Shape } {
  return { petals: flower(x, y, 5, size * 0.18, size, size * 0.62, rotation, 0.7), centre: circle(x, y, size * 0.26) };
}

/** A sprig of three leaves fanning out from (x, y) toward `angle` (degrees). */
function sprig(x: number, y: number, angle: number, size: number): Shape[] {
  const a = (angle * Math.PI) / 180;
  return [-0.55, 0, 0.55].map((spread, i) => petal(x, y, a + spread, 0, size * (i === 1 ? 1 : 0.78), size * 0.42, 0.15));
}

/** Three dots in a small triangle. */
function dotTriad(x: number, y: number, r = 2): Shape[] {
  return [circle(x, y - 4.2, r), circle(x - 3.8, y + 2.3, r), circle(x + 3.8, y + 2.3, r)];
}

const TILE = { width: 210, height: 240 } as const;

/** Where the two paisleys sit: the second is mirrored and half-dropped. */
const PLACEMENTS: readonly Transform[] = [place(64, 94, -18, 1.15), place(170, 214, 18, -1.15, 1.15)];

export const paisley: Motif<PaisleyParams> = {
  name: "Paisley",
  inspiredBy: "paisley (buta) in Indian block prints and shawls",
  tile: TILE,
  defaults: { echoes: 2, petals: 6, dotSpacing: 8 },
  layers(params): MotifLayer[] {
    const one = paisleyShapes(params);
    const placed = (shapes: readonly Shape[]) => PLACEMENTS.flatMap((t) => shapes.map((s) => mapShape(s, t)));

    const butis = [buti(160, 74, 12, 0.3), buti(56, 206, 12, -0.2)];
    const sprigs = [...sprig(118, 150, -70, 17), ...sprig(8, 26, 110, 15)];
    const triads = [...dotTriad(112, 26), ...dotTriad(12, 140), ...dotTriad(196, 134), ...dotTriad(100, 222)];

    return [
      { name: "Body", role: "secondary", weight: 1, windingRule: "NONZERO", shapes: placed(one.body) },
      { name: "Leaves", role: "primary", weight: 1, windingRule: "NONZERO", shapes: sprigs },
      { name: "Echo bands", role: "primary", weight: 2, windingRule: "NONZERO", shapes: placed(one.echoes) },
      { name: "Core", role: "secondary", weight: 2, windingRule: "NONZERO", shapes: placed(one.core) },
      { name: "Outline", role: "primary", weight: 3, windingRule: "NONZERO", shapes: placed(one.outline) },
      {
        name: "Flowers",
        role: "primary",
        weight: 3,
        windingRule: "NONZERO",
        shapes: [...placed(one.flower), ...butis.flatMap((b) => b.petals)],
      },
      {
        name: "Flower centres",
        role: "secondary",
        weight: 3,
        windingRule: "NONZERO",
        shapes: [...placed(one.flowerCentre), ...butis.map((b) => b.centre)],
      },
      { name: "Dots", role: "primary", weight: 2, windingRule: "NONZERO", shapes: [...placed(one.dots), ...triads] },
    ];
  },
};
