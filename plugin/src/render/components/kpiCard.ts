// KPI card (DESIGN_SPEC.md §5.3).

import { components, type KpiComponent, type Trend } from "@promptboard/shared";
import { badge } from "../badge";
import { cardFrame } from "../card";
import { append, frame, text } from "../layout";
import type { RenderContext } from "../theme";
import { trendArrow, trendTone } from "../trend";

const k = components.kpiCard;

export function renderKpiCard(ctx: RenderContext, kpi: KpiComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `KPI card / ${kpi.label}`, width, k.gap);

  // Label and value fill the card width and truncate, so long text can't overflow.
  append(root, text({ name: "Label", content: kpi.label, style: "label", fills: ctx.paint("textMuted"), maxLines: 1 }), { h: "FILL" });
  append(root, text({ name: "Value", content: kpi.value, style: "bigNumber", fills: ctx.paint("text"), maxLines: 1 }), { h: "FILL" });
  if (kpi.trend) append(root, renderTrend(ctx, kpi.trend));

  return root;
}

function renderTrend(ctx: RenderContext, trend: Trend): FrameNode {
  const tone = trendTone(trend.direction, trend.upIsGood);
  const row = frame({ name: "Trend", direction: "HORIZONTAL", gap: k.trendGap, crossAlign: "CENTER" });

  append(
    row,
    badge(ctx, {
      name: `Badge / ${trend.direction} / ${tone}`,
      tone,
      height: k.badgeHeight,
      paddingX: k.badgePaddingX,
      gap: k.badgeGap,
      parts: [
        { name: "Arrow", content: trendArrow[trend.direction] },
        { name: "Change", content: trend.change },
      ],
    }),
  );

  if (trend.comparison) {
    append(row, text({ name: "Comparison", content: trend.comparison, style: "small", fills: ctx.paint("textMuted") }));
  }
  return row;
}
