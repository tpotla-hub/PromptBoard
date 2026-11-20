// Bar chart card (DESIGN_SPEC.md §5.5).

import { components, type BarChartComponent } from "@promptboard/shared";
import { cardFrame, cardHeader, emptyState } from "../card";
import { barLayout, chartBody, niceScale, plotWidth, plotWithGridlines, valueToY } from "../chart";
import { append } from "../layout";
import type { RenderContext } from "../theme";

const b = components.barChart;

export function renderBarChart(ctx: RenderContext, chart: BarChartComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `Bar chart / ${chart.title}`, width);
  append(root, cardHeader(ctx, chart.title), { h: "FILL" });

  if (chart.bars.length === 0) {
    append(root, emptyState(ctx), { h: "FILL" });
    return root;
  }

  const plotW = plotWidth(width);
  const scale = niceScale(Math.max(...chart.bars.map((bar) => bar.value)), b.gridlines);
  const layout = barLayout(chart.bars.length, plotW, b.barGapRatio, b.maxBarWidth);
  const plot = plotWithGridlines(ctx, plotW, scale);

  chart.bars.forEach((bar, i) => {
    const top = valueToY(bar.value, scale.max, b.plotHeight);
    const height = b.plotHeight - top;
    if (height <= 0) return; // a zero bar draws nothing; its label still shows
    const rect = figma.createRectangle();
    rect.name = `Bar / ${bar.label}`;
    rect.resize(layout.barWidth, height);
    rect.x = layout.xs[i];
    rect.y = top;
    rect.fills = ctx.paint("accent");
    rect.topLeftRadius = b.barRadius;
    rect.topRightRadius = b.barRadius;
    plot.appendChild(rect);
    rect.constraints = { horizontal: "SCALE", vertical: "SCALE" };
  });

  // Each label is centred under its bar and may use the bar's width plus one
  // gap, but never past the plot edge (matters when bars fill the width).
  const xLabels = chart.bars.map((bar, i) => {
    const x = layout.xs[i] + layout.barWidth / 2;
    return { content: bar.label, x, slot: Math.min(layout.step, 2 * x, 2 * (plotW - x)), align: "CENTER" as const };
  });

  append(root, chartBody(ctx, plot, scale, xLabels, chart), { h: "FILL" });
  return root;
}
