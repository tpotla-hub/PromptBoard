// Temporary stand-in for component types that aren't built yet.
// Real card base and title, at the right width, with a body roughly as tall
// as the real component will be, so rows look about right in the meantime.

import { avatarSize, card, components, radius, typography, type Component } from "@promptboard/shared";
import { cardFrame, cardHeader } from "../card";
import { append, frame, text } from "../layout";
import type { RenderContext } from "../theme";

export const componentLabel: Record<Component["type"], string> = {
  kpi: "KPI card",
  lineChart: "Line chart",
  barChart: "Bar chart",
  donutChart: "Donut chart",
  dataTable: "Data table",
  activityList: "Activity list",
};

export function renderPlaceholderCard(ctx: RenderContext, component: Component, width: number): FrameNode {
  const label = componentLabel[component.type];
  const title = "title" in component ? component.title : component.label;
  const root = cardFrame(ctx, `Placeholder / ${label} / ${title}`, width);

  append(root, cardHeader(ctx, title), { h: "FILL" });
  const body = append(
    root,
    frame({
      name: "Placeholder body",
      direction: "VERTICAL",
      height: estimatedBodyHeight(component),
      radius: radius.md,
      align: "CENTER",
      crossAlign: "CENTER",
      fills: ctx.paint("background"),
    }),
    { h: "FILL" },
  );
  append(body, text({ name: "Note", content: `${label} · not built yet`, style: "small", fills: ctx.paint("textMuted") }));
  return root;
}

/** Rough body height of the finished component, from tokens. */
function estimatedBodyHeight(c: Component): number {
  const axisLabels = components.lineChart.axisLabelGap + typography.small.lineHeight;
  switch (c.type) {
    case "lineChart":
      return components.lineChart.plotHeight + axisLabels;
    case "barChart":
      return c.bars.length ? components.barChart.plotHeight + axisLabels : card.emptyMinHeight;
    case "donutChart":
      return c.segments.length ? components.donutChart.diameter : card.emptyMinHeight;
    case "dataTable": {
      const t = components.dataTable;
      return t.headerRowHeight + (c.rows.length ? c.rows.length * t.rowHeight : card.emptyMinHeight);
    }
    case "activityList": {
      if (!c.items.length) return card.emptyMinHeight;
      const a = components.activityList;
      const item = Math.max(avatarSize, typography.body.lineHeight + a.textGap + typography.small.lineHeight);
      return c.items.length * item + (c.items.length - 1) * a.itemGap;
    }
    case "kpi":
      return card.emptyMinHeight; // KPI cards are fully built; never used
  }
}
