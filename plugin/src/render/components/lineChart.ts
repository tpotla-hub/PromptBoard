// Line chart card (DESIGN_SPEC.md §5.4).

import { components, type LineChartComponent, type LineSeries } from "@promptboard/shared";
import { cardFrame, cardHeader } from "../card";
import {
  chartBody,
  legend,
  legendDash,
  legendDot,
  niceScale,
  plotWidth,
  plotWithGridlines,
  pointXs,
  valueToY,
  type AxisScale,
  type XLabel,
} from "../chart";
import { append } from "../layout";
import type { RenderContext } from "../theme";

const l = components.lineChart;

export function renderLineChart(ctx: RenderContext, chart: LineChartComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `Line chart / ${chart.title}`, width);
  const [primary, comparison] = chart.series;

  // Legend only when there's a comparison series to tell apart.
  const key = comparison
    ? legend(ctx, [
        { name: primary.name, marker: legendDot(ctx.paint("accent")) },
        { name: comparison.name, marker: legendDash(comparisonPaint(ctx)) },
      ])
    : undefined;
  append(root, cardHeader(ctx, chart.title, key), { h: "FILL" });

  const plotW = plotWidth(width);
  const scale = niceScale(Math.max(...chart.series.flatMap((s) => s.values)), l.gridlines);
  const xs = pointXs(chart.xLabels.length, plotW);
  const plot = plotWithGridlines(ctx, plotW, scale);

  // Comparison first, so the primary line is drawn on top of it.
  if (comparison) plot.appendChild(seriesLine(ctx, comparison, xs, scale, true));
  plot.appendChild(seriesLine(ctx, primary, xs, scale, false));

  chartBody(ctx, root, plot, scale, xLabelsFor(chart.xLabels, xs), chart);
  return root;
}

/** The comparison series: the secondary colour if there is one (§8.1), otherwise muted. Always dashed. */
function comparisonPaint(ctx: RenderContext): SolidPaint[] {
  return ctx.paint(ctx.hasSecondary ? "secondary" : "textMuted");
}

/** One series as a single vector path through its points. */
function seriesLine(ctx: RenderContext, series: LineSeries, xs: number[], scale: AxisScale, isComparison: boolean): VectorNode {
  const points = series.values.map((v, i) => ({ x: xs[i], y: valueToY(v, scale.max, l.plotHeight) }));

  // Write the path relative to its own top-left corner, then place the node
  // there. That way it lands correctly however Figma normalises vector bounds.
  const minX = Math.min(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const data = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${round(p.x - minX)} ${round(p.y - minY)}`)
    .join(" ");

  const vector = figma.createVector();
  vector.name = `Line / ${series.name}`;
  vector.vectorPaths = [{ windingRule: "NONE", data }];
  vector.fills = [];
  vector.strokes = isComparison ? comparisonPaint(ctx) : ctx.paint("accent");
  vector.strokeWeight = l.lineWidth;
  vector.strokeJoin = "ROUND";
  vector.strokeCap = "ROUND";
  if (isComparison) vector.dashPattern = [...l.comparisonDash];
  vector.x = minX;
  vector.y = minY;
  vector.constraints = { horizontal: "SCALE", vertical: "SCALE" };
  return vector;
}

/**
 * Labels centred under their points; the first and last are aligned to the
 * plot edges (and get half the room) so they don't stick out of the card. Above 12 labels, every
 * second one is shown (and gets twice the room).
 */
function xLabelsFor(labels: string[], xs: number[]): XLabel[] {
  const every = labels.length > l.maxXLabels ? 2 : 1;
  const slot = (xs[1] - xs[0]) * every;
  const last = labels.length - 1;
  return labels.flatMap((content, i) => {
    if (i % every !== 0) return [];
    // Edge labels own only the half-slot on their inner side, so no two label
    // boxes overlap.
    if (i === 0) return [{ content, x: xs[i], slot: slot / 2, align: "LEFT" } as XLabel];
    if (i === last) return [{ content, x: xs[i], slot: slot / 2, align: "RIGHT" } as XLabel];
    return [{ content, x: xs[i], slot, align: "CENTER" } as XLabel];
  });
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
