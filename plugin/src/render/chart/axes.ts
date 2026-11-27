// Chart building blocks shared by the line and bar charts (and, for markers
// and formatting, the donut): plot frame, gridlines, axis labels, legend.
//
// Structure of a chart body:
//   Chart (vertical auto-layout, gap 8)
//   ├─ Plot row (horizontal auto-layout, gap 8)
//   │  ├─ Y axis   40 × 240, labels right-aligned on each gridline
//   │  └─ Plot     fill × 240: gridlines, then bars / lines
//   └─ X axis      horizontal auto-layout, left padding so labels line up with the plot
//
// Plot, Y axis and X labels are plain frames (no auto-layout): what's inside
// them is positioned by data values. Everything around them is auto-layout.

import { borderWidth, card, components, typography } from "@promptboard/shared";
import { append, frame, plainFrame, text } from "../layout";
import type { RenderContext } from "../theme";
import { formatValue, valueToY, type AxisScale } from "./scale";

const c = components.chart;
const labelHeight = typography.small.lineHeight;

/** Width of the plot inside a chart card of the given width. */
export function plotWidth(cardWidth: number): number {
  return cardWidth - 2 * card.padding - c.yAxisLabelWidth - c.axisLabelGap;
}

/** Empty plot frame with the gridlines already drawn (bottom layer). */
export function plotWithGridlines(ctx: RenderContext, width: number, scale: AxisScale): FrameNode {
  const plot = plainFrame("Plot", width, c.plotHeight);
  for (const tick of scale.ticks) {
    const line = figma.createLine();
    line.name = `Gridline / ${tick}`;
    line.resize(width, 0);
    line.x = 0;
    line.y = valueToY(tick, scale.max, c.plotHeight);
    line.strokes = ctx.paint("border");
    line.strokeWeight = borderWidth;
    plot.appendChild(line);
    line.constraints = { horizontal: "STRETCH", vertical: "SCALE" };
  }
  return plot;
}

/** Y labels, right-aligned and vertically centred on each gridline. */
function yAxis(ctx: RenderContext, scale: AxisScale, prefix?: string, suffix?: string): FrameNode {
  const axis = plainFrame("Y axis", c.yAxisLabelWidth, c.plotHeight);
  for (const tick of scale.ticks) {
    const content = formatValue(tick, prefix, suffix);
    const label = text({ name: `Y label / ${content}`, content, style: "small", fills: ctx.paint("textMuted"), align: "RIGHT" });
    axis.appendChild(label);
    // Hugs its text; pinned to the right edge so longer labels grow leftwards.
    label.x = c.yAxisLabelWidth - label.width;
    label.y = valueToY(tick, scale.max, c.plotHeight) - labelHeight / 2;
    // Never SCALE text: a scaled text box multiplies its width (see xAxis).
    label.constraints = { horizontal: "MAX", vertical: "MIN" };
  }
  return axis;
}

export interface XLabel {
  content: string;
  /** x of the point or bar centre the label belongs to (plot coordinates). */
  x: number;
  /** Width the label may use before truncating with "…". */
  slot: number;
  /** CENTER under its point; LEFT/RIGHT for the first/last point of a line. */
  align: "LEFT" | "CENTER" | "RIGHT";
}

function xAxis(ctx: RenderContext, width: number, labels: XLabel[]): FrameNode {
  const axis = plainFrame("X labels", width, labelHeight);
  for (const l of labels) {
    const label = text({
      name: `X label / ${l.content}`,
      content: l.content,
      style: "small",
      fills: ctx.paint("textMuted"),
      align: l.align,
      maxLines: 1,
    });
    axis.appendChild(label);
    label.resize(l.slot, labelHeight);
    label.textAutoResize = "HEIGHT"; // fixed width, truncates instead of growing
    label.x = l.align === "LEFT" ? l.x : l.align === "RIGHT" ? l.x - l.slot : l.x - l.slot / 2;
    label.y = 0;
    // Fixed width, placed by x. Not SCALE: Figma once resized this frame from
    // ~1px to the plot width, and SCALE multiplied every label's x and width
    // by ~643 (Jan became 18,871px wide; the rest were pushed off the card).
    label.constraints = { horizontal: "MIN", vertical: "MIN" };
  }
  return axis;
}

/**
 * Builds the chart body inside `card`, top-down: the body is attached to the
 * fixed-width card FIRST, and each row is attached before its children, so
 * every FILL resolves against a real width. (Building detached and attaching
 * at the end made FILL frames pass through a ~1px width on the way.)
 */
export function chartBody(
  ctx: RenderContext,
  card: FrameNode,
  plot: FrameNode,
  scale: AxisScale,
  xLabels: XLabel[],
  affixes: { yPrefix?: string; ySuffix?: string },
): FrameNode {
  const body = append(card, frame({ name: "Chart", direction: "VERTICAL", gap: c.axisLabelGap }), { h: "FILL" });

  const plotRow = append(body, frame({ name: "Plot row", direction: "HORIZONTAL", gap: c.axisLabelGap }), { h: "FILL" });
  append(plotRow, yAxis(ctx, scale, affixes.yPrefix, affixes.ySuffix));
  append(plotRow, plot, { h: "FILL" });

  const xRow = append(
    body,
    frame({ name: "X axis", direction: "HORIZONTAL", padding: { left: c.yAxisLabelWidth + c.axisLabelGap } }),
    { h: "FILL" },
  );
  append(xRow, xAxis(ctx, plot.width, xLabels), { h: "FILL" });
  return body;
}

/* Legend ------------------------------------------------------------- */

const l = components.lineChart;

/** Round legend dot (also used by the donut legend). */
export function legendDot(color: Paint[], size: number = l.legendDotSize): EllipseNode {
  const dot = figma.createEllipse();
  dot.name = "Dot";
  dot.resize(size, size);
  dot.fills = color;
  return dot;
}

/** Short dashed line matching the comparison series' dash pattern. */
export function legendDash(ctx: RenderContext): LineNode {
  const [dash, gap] = l.comparisonDash;
  const line = figma.createLine();
  line.name = "Dash";
  line.resize(dash * 2 + gap, 0); // two dashes and the gap between them
  line.strokes = ctx.paint("textMuted");
  line.strokeWeight = l.lineWidth;
  line.dashPattern = [...l.comparisonDash];
  return line;
}

export function legend(ctx: RenderContext, items: { name: string; marker: SceneNode & LayoutMixin }[]): FrameNode {
  const root = frame({ name: "Legend", direction: "HORIZONTAL", gap: l.legendGap, crossAlign: "CENTER" });
  for (const item of items) {
    const row = append(
      root,
      frame({ name: `Legend item / ${item.name}`, direction: "HORIZONTAL", gap: l.legendMarkerGap, crossAlign: "CENTER" }),
    );
    row.appendChild(item.marker);
    append(row, text({ name: "Name", content: item.name, style: "small", fills: ctx.paint("textMuted") }));
  }
  return root;
}
