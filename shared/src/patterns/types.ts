// What a motif is: a function from parameters to colour layers of shapes.

import type { Shape } from "./geometry";

/** Which palette colour a layer takes (mapped by `style.pattern.colors`). */
export type ColorRole = "primary" | "secondary";

/** 1 = softest (closest to the base), 3 = strongest. Contrast targets in tokens.ts `patternStrength`. */
export type LayerWeight = 1 | 2 | 3;

export interface MotifLayer {
  /** Layer name in Figma, e.g. "Body". */
  readonly name: string;
  readonly role: ColorRole;
  readonly weight: LayerWeight;
  /** EVENODD for layers made of bands (two subpaths per shape). */
  readonly windingRule: "NONZERO" | "EVENODD";
  /** Shapes in tile coordinates; may cross the tile edges (wrapped by buildTile). */
  readonly shapes: readonly Shape[];
}

export interface Motif<P = Record<string, number>> {
  /** Display name, e.g. "Paisley". */
  readonly name: string;
  /** Honest provenance for layer names and docs. */
  readonly inspiredBy: string;
  readonly tile: { readonly width: number; readonly height: number };
  /** Default parameters (reviewed on the pattern board). */
  readonly defaults: P;
  /** Layers bottom to top. */
  layers(params: P): MotifLayer[];
}

/** A built tile: layers with seamless-wrapped Figma path data. */
export interface BuiltTile {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly (Omit<MotifLayer, "shapes"> & { readonly data: string; readonly shapeCount: number })[];
}
