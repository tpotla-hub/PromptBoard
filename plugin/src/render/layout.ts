// Small helpers for auto-layout frames and text, so components stay short.
// They take values (from tokens) and paints (from RenderContext.paint); they
// never contain design values themselves.

import { borderWidth, typography, type FontWeight, type TypographyToken } from "@promptboard/shared";
import { fontName } from "./fonts";

export type Sizing = "FIXED" | "HUG" | "FILL";

type Padding = number | { x?: number; y?: number; top?: number; right?: number; bottom?: number; left?: number };

/** Stroke widths per side, for borders on one edge only (e.g. the sidebar's right border). */
type StrokeSides = { top?: number; right?: number; bottom?: number; left?: number };

export interface FrameOptions {
  name: string;
  /** Auto-layout direction. Every frame we draw uses auto-layout. */
  direction: "HORIZONTAL" | "VERTICAL";
  padding?: Padding;
  gap?: number;
  fills?: Paint[];
  strokes?: Paint[];
  /** One width for all sides, or per side. Defaults to the `borderWidth` token. */
  strokeWeight?: number | StrokeSides;
  radius?: number;
  /** Fixed width. Without it the frame hugs its content horizontally. */
  width?: number;
  /** Fixed height. Without it the frame hugs its content vertically. */
  height?: number;
  minHeight?: number;
  /** Alignment along the layout direction. */
  align?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  /** Alignment across the layout direction. */
  crossAlign?: "MIN" | "CENTER" | "MAX";
}

export function frame(o: FrameOptions): FrameNode {
  const f = figma.createFrame();
  f.name = o.name;
  f.layoutMode = o.direction;
  f.fills = o.fills ?? [];
  f.clipsContent = false;

  const p = typeof o.padding === "number" ? { x: o.padding, y: o.padding } : (o.padding ?? {});
  f.paddingTop = p.top ?? p.y ?? 0;
  f.paddingBottom = p.bottom ?? p.y ?? 0;
  f.paddingLeft = p.left ?? p.x ?? 0;
  f.paddingRight = p.right ?? p.x ?? 0;
  f.itemSpacing = o.gap ?? 0;
  f.primaryAxisAlignItems = o.align ?? "MIN";
  f.counterAxisAlignItems = o.crossAlign ?? "MIN";

  if (o.radius !== undefined) f.cornerRadius = o.radius;
  if (o.strokes) {
    f.strokes = o.strokes;
    f.strokeAlign = "INSIDE";
    const w = o.strokeWeight ?? borderWidth;
    if (typeof w === "number") {
      f.strokeWeight = w;
    } else {
      f.strokeTopWeight = w.top ?? 0;
      f.strokeRightWeight = w.right ?? 0;
      f.strokeBottomWeight = w.bottom ?? 0;
      f.strokeLeftWeight = w.left ?? 0;
    }
  }

  // Size: fixed where given, hug otherwise. FILL is set by `append`, since it
  // depends on the parent.
  f.resize(o.width ?? f.width, o.height ?? f.height);
  f.layoutSizingHorizontal = o.width !== undefined ? "FIXED" : "HUG";
  f.layoutSizingVertical = o.height !== undefined ? "FIXED" : "HUG";
  if (o.minHeight !== undefined) f.minHeight = o.minHeight;
  return f;
}

/**
 * Appends a child to an auto-layout frame and sets how it sizes inside it.
 * FILL can only be set once the child is inside an auto-layout parent.
 */
export function append<T extends SceneNode & AutoLayoutChildrenMixin & LayoutMixin>(
  parent: FrameNode,
  child: T,
  sizing: { h?: Sizing; v?: Sizing } = {},
): T {
  parent.appendChild(child);
  if (sizing.h) child.layoutSizingHorizontal = sizing.h;
  if (sizing.v) child.layoutSizingVertical = sizing.v;
  if (child.type === "TEXT" && sizing.h === "FILL") {
    // Text that fills its width must wrap (grow in height) instead of growing
    // sideways; with maxLines it truncates once its width is fixed.
    const lines = pendingMaxLines.get(child);
    if (lines !== undefined) truncate(child, lines);
    else child.textAutoResize = "HEIGHT";
  }
  return child;
}

/**
 * maxLines asked for in text(), applied by append() once the width is fixed.
 * Setting it while the node still auto-sizes its width (WIDTH_AND_HEIGHT)
 * doesn't stick: table text wrapped onto 2–3 lines despite maxLines: 1.
 */
const pendingMaxLines = new WeakMap<TextNode, number>();

/**
 * Truncate with "…" after `lines` lines. Call only once the node's width is
 * fixed (FILL or resized), and in this order: auto height, then truncation,
 * then the line limit.
 */
export function truncate(node: TextNode, lines: number): TextNode {
  node.textAutoResize = "HEIGHT";
  node.textTruncation = "ENDING";
  node.maxLines = lines;
  return node;
}

export interface TextOptions {
  name: string;
  content: string;
  style: TypographyToken;
  fills: Paint[];
  /** Override the style's weight (e.g. a Medium badge in `small`). */
  weight?: FontWeight;
  align?: "LEFT" | "CENTER" | "RIGHT";
  /**
   * Truncate with "…" after this many lines. Applied when the node is appended
   * with `{ h: "FILL" }`; for a fixed width, call `truncate()` after resizing.
   */
  maxLines?: number;
}

/** A text layer using a typography token. Fonts must be loaded first. */
export function text(o: TextOptions): TextNode {
  const style = typography[o.style];
  const t = figma.createText();
  t.name = o.name;
  t.fontName = fontName(o.weight ?? style.fontWeight);
  t.characters = o.content;
  t.fontSize = style.fontSize;
  t.lineHeight = { unit: "PIXELS", value: style.lineHeight };
  t.letterSpacing = { unit: "PERCENT", value: style.letterSpacing };
  t.fills = o.fills;
  t.textAlignHorizontal = o.align ?? "LEFT";
  if (o.maxLines !== undefined) pendingMaxLines.set(t, o.maxLines);
  return t;
}

export interface TextRun {
  content: string;
  fills: Paint[];
  /** Override the style's weight for this run. */
  weight?: FontWeight;
}

/**
 * One text layer made of runs with their own weight and colour, e.g.
 * "**Jane Doe** placed order #1042". One node (not one per run) so the runs
 * wrap together as a paragraph and `maxLines` truncates them as a whole.
 */
export function richText(o: Omit<TextOptions, "content" | "fills" | "weight"> & { runs: TextRun[] }): TextNode {
  const t = text({ ...o, content: o.runs.map((r) => r.content).join(""), fills: o.runs[0].fills });
  const base = typography[o.style].fontWeight;
  let start = 0;
  for (const run of o.runs) {
    const end = start + run.content.length;
    if (end > start) {
      t.setRangeFontName(start, end, fontName(run.weight ?? base));
      t.setRangeFills(start, end, run.fills);
    }
    start = end;
  }
  return t;
}

/**
 * A frame WITHOUT auto-layout, for content positioned by data values (chart
 * plots and axis labels). Children are placed with x/y and use constraints so
 * they stretch or scale if a designer resizes the frame.
 */
export function plainFrame(name: string, width: number, height: number): FrameNode {
  const f = figma.createFrame();
  f.name = name;
  f.fills = [];
  f.clipsContent = false;
  f.resize(width, height);
  return f;
}
