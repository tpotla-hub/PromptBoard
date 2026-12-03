// Builds a motif's tile: every shape wrapped so the tile repeats seamlessly,
// each layer written as one Figma path (one vector per colour layer).

import { toPathData, wrapInTile } from "./geometry";
import type { BuiltTile, Motif } from "./types";

export function buildTile<P>(motif: Motif<P>, params: Partial<P> = {}): BuiltTile {
  const { width, height } = motif.tile;
  const layers = motif.layers({ ...motif.defaults, ...params }).map(({ shapes, ...layer }) => {
    const wrapped = shapes.flatMap((shape) => wrapInTile(shape, width, height));
    return { ...layer, data: toPathData(wrapped), shapeCount: wrapped.length };
  });
  return { width, height, layers };
}
