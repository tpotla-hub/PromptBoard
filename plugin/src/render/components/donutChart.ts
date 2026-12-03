// Donut chart card (DESIGN_SPEC.md §5.6).

import { accentOpacity, components, donutPairRamp, typography, type DonutChartComponent } from "@promptboard/shared";
import { cardFrame, cardHeader, emptyState } from "../card";
import { arcAngles, formatValue, groupSegments, legendDot, percentages, type Slice } from "../chart";
import { append, frame, plainFrame, text } from "../layout";
import type { RenderContext } from "../theme";

const d = components.donutChart;

export function renderDonutChart(ctx: RenderContext, chart: DonutChartComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `Donut chart / ${chart.title}`, width);
  append(root, cardHeader(ctx, chart.title), { h: "FILL" });

  const slices = groupSegments(chart.segments, d.maxNamedSegments);
  if (slices.every((s) => s.value === 0)) {
    // Also covers an empty list: there's nothing to draw a ring from.
    append(root, emptyState(ctx), { h: "FILL" });
    return root;
  }

  // Side by side when there's room; legend under the ring in narrow cards.
  const wide = width >= d.stackBelowWidth;
  const body = append(
    root,
    frame({ name: "Body", direction: wide ? "HORIZONTAL" : "VERTICAL", gap: d.bodyGap, crossAlign: "CENTER" }),
    { h: "FILL" },
  );

  const colors = slices.map((s, i) => sliceColor(ctx, s, i));
  append(body, ring(ctx, chart, slices, colors));
  append(body, legend(ctx, slices, colors), { h: "FILL" });
  return root;
}

/**
 * Colour by rank, per theme; "Other" is muted. One colour: the accent ramp
 * (tokens.ts `donutRamp`). With a secondary colour: primary and secondary
 * alternate (`donutPairRamp`, DESIGN_SPEC.md §8.1).
 */
function sliceColor(ctx: RenderContext, slice: Slice, index: number): SolidPaint[] {
  if (slice.isOther) return ctx.paint("textMuted");
  if (ctx.hasSecondary) return ctx.paint(index % 2 === 0 ? "accent" : "secondary", donutPairRamp[ctx.theme][index]);
  return ctx.paint("accent", accentOpacity.donutRamp[ctx.theme][index]);
}

/**
 * The ring: one Figma arc (an ellipse with arcData) per slice, all stacked in
 * a 160×160 frame, so each segment can be selected, recoloured or re-angled.
 */
function ring(ctx: RenderContext, chart: DonutChartComponent, slices: Slice[], colors: SolidPaint[][]): FrameNode {
  const ringFrame = plainFrame("Ring", d.diameter, d.diameter);
  const outer = d.diameter / 2;
  const innerRadius = (outer - d.thickness) / outer; // Figma wants a 0–1 ratio

  arcAngles(slices.map((s) => s.value)).forEach(({ start, end }, i) => {
    if (end === start) return; // zero value: nothing to draw (still in the legend)
    const arc = figma.createEllipse();
    arc.name = `Segment / ${slices[i].label}`;
    arc.resize(d.diameter, d.diameter);
    arc.arcData = { startingAngle: start, endingAngle: end, innerRadius };
    arc.fills = colors[i];
    ringFrame.appendChild(arc);
    arc.constraints = { horizontal: "SCALE", vertical: "SCALE" };
  });

  // Centre text sits in an auto-layout frame the size of the ring, so it stays
  // centred if a designer edits it. Shown only for what the AI provided.
  if (chart.centerValue || chart.centerLabel) {
    const centre = frame({
      name: "Centre",
      direction: "VERTICAL",
      width: d.diameter,
      height: d.diameter,
      align: "CENTER",
      crossAlign: "CENTER",
    });
    if (chart.centerValue) {
      append(centre, text({ name: "Value", content: chart.centerValue, style: "sectionTitle", fills: ctx.paint("text"), align: "CENTER" }));
    }
    if (chart.centerLabel) {
      append(centre, text({ name: "Label", content: chart.centerLabel, style: "small", fills: ctx.paint("textMuted"), align: "CENTER" }));
    }
    ringFrame.appendChild(centre);
    centre.constraints = { horizontal: "SCALE", vertical: "SCALE" };
  }
  return ringFrame;
}

/** Legend rows: dot · label (fills, "…") · value · percentage (fixed column). */
function legend(ctx: RenderContext, slices: Slice[], colors: SolidPaint[][]): FrameNode {
  const root = frame({ name: "Legend", direction: "VERTICAL", gap: d.legendGap });
  const pcts = percentages(slices.map((s) => s.value));

  slices.forEach((slice, i) => {
    const row = append(
      root,
      frame({ name: `Legend row / ${slice.label}`, direction: "HORIZONTAL", gap: d.legendRowGap, crossAlign: "CENTER" }),
      { h: "FILL" },
    );
    append(row, legendDot(colors[i], d.legendDotSize));
    append(row, text({ name: "Label", content: slice.label, style: "label", fills: ctx.paint("text"), maxLines: 1 }), { h: "FILL" });
    // "Other" shows only its percentage: its value is a sum the renderer can't
    // format (it doesn't know the unit), so "2,000" would sit next to "$3k".
    if (!slice.isOther) {
      append(row, text({ name: "Value", content: slice.displayValue ?? formatValue(slice.value), style: "body", fills: ctx.paint("text") }));
    }

    const pct = append(row, text({ name: "Percent", content: `${pcts[i]}%`, style: "small", fills: ctx.paint("textMuted"), align: "RIGHT" }));
    pct.resize(d.legendPercentWidth, typography.small.lineHeight);
    pct.textAutoResize = "HEIGHT"; // fixed width, so the % column lines up
  });
  return root;
}
