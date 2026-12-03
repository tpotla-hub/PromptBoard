// Pattern sets (DESIGN_SPEC.md §8.5): set → motif → definition.
//
// To add a motif: one file in sets/<set>/, one entry below. To add a set: a
// folder and an entry in `patternSets`. The schema's motif lists come from
// here, so the AI can only pick motifs that exist.

import { paisley } from "./sets/indianTextiles/paisley";
import type { Motif } from "./types";

export const patternSets = {
  indianTextiles: {
    label: "Indian textiles",
    motifs: { paisley },
  },
} as const satisfies Record<string, { label: string; motifs: Record<string, Motif<any>> }>;

export type PatternSetName = keyof typeof patternSets;
export type MotifName<S extends PatternSetName> = keyof (typeof patternSets)[S]["motifs"] & string;

export function motifNames<S extends PatternSetName>(set: S): MotifName<S>[] {
  return Object.keys(patternSets[set].motifs) as MotifName<S>[];
}

export function getMotif(set: PatternSetName, motif: string): Motif<any> {
  const found = (patternSets[set].motifs as Record<string, Motif<any>>)[motif];
  if (!found) throw new Error(`Unknown motif "${motif}" in pattern set "${set}"`);
  return found;
}

export * from "./choice";
export * from "./colors";
export * from "./geometry";
export * from "./tile";
export * from "./types";
export { paisleyOutline, paisleyShapes, bellyCentre, type PaisleyParams } from "./sets/indianTextiles/paisley";
