// Pattern wallpaper (DESIGN_SPEC.md §8.5). One tile is a COMPONENT (one vector
// per colour layer, on the wallpaper's base colour); the wallpaper is a grid of
// its instances, so recolouring the tile recolours the whole wallpaper.
// (Figma's PATTERN fill can't be set from a plugin: the C1 spike showed the
// runtime only accepts SOLID, GRADIENT_*, IMAGE, VIDEO and SHADER fills.)

import type { BuiltTile, WallpaperColors } from "@promptboard/shared";
import { plainFrame } from "../layout";
import { hexToRgb } from "../theme";

const solid = (hex: string): SolidPaint[] => [{ type: "SOLID", color: hexToRgb(hex) }];

const WEIGHT_NAMES = { 1: "soft", 2: "mid", 3: "strong" } as const;

/** The tile as a component: base fill + one vector per layer, named for editing ("Echo bands · secondary, mid"). */
export function tileComponent(name: string, tile: BuiltTile, colors: WallpaperColors): ComponentNode {
  const component = figma.createComponent();
  component.name = name;
  component.resize(tile.width, tile.height);
  component.clipsContent = true;
  component.fills = solid(colors.ground);
  for (const layer of tile.layers) {
    const vector = figma.createVector();
    component.appendChild(vector);
    // Figma moves the vector to its path's bounds by itself (paths are in tile coordinates).
    vector.vectorPaths = [{ windingRule: layer.windingRule, data: layer.data }];
    vector.name = `${layer.name} · ${layer.role}, ${WEIGHT_NAMES[layer.weight]}`;
    vector.fills = solid(colors.layer(layer.role, layer.weight));
    vector.strokes = [];
  }
  return component;
}

/**
 * Covers `width` × `height` of `container` (a frame without auto-layout) with
 * the tile: instances in a grid, plus `extraRows` rows below so the wallpaper
 * still covers the page if a designer makes the dashboard taller. If `main`
 * is true, the component itself takes the top-left slot (board swatches).
 */
export function tileGrid(container: FrameNode, tile: ComponentNode, width: number, height: number, extraRows = 0, main = false) {
  const cols = Math.ceil(width / tile.width);
  const rows = Math.ceil(height / tile.height) + extraRows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const node = main && r === 0 && c === 0 ? tile : tile.createInstance();
      container.appendChild(node);
      node.x = c * tile.width;
      node.y = r * tile.height;
    }
  }
}

/** A clipped frame of tile instances, sized to the page; stretches with it. */
export function wallpaperFrame(tile: ComponentNode, width: number, height: number): FrameNode {
  const wallpaper = plainFrame("Wallpaper", width, height);
  wallpaper.clipsContent = true;
  wallpaper.locked = true; // clicks go to the cards, not the 40-odd tiles behind them
  tileGrid(wallpaper, tile, width, height, 2);
  return wallpaper;
}
