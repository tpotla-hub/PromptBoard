// KPI card (DESIGN_SPEC.md §5.3).

import { components, contrast, contrastRatio, decorativeTint, mix, readableFill, type KpiComponent, type Trend } from "@promptboard/shared";
import { badge } from "../badge";
import { cardFrame } from "../card";
import { append, frame, text } from "../layout";
import type { RenderContext } from "../theme";
import { trendArrow, trendTone } from "../trend";

const k = components.kpiCard;

/** Text colours for a KPI card: the normal tokens, or ink on the hero card's fill. */
interface KpiInk {
  value: SolidPaint[];
  muted: SolidPaint[];
  onFill: boolean;
}

export function renderKpiCard(ctx: RenderContext, kpi: KpiComponent, width: number): FrameNode {
  const hero = ctx.heroKpi === kpi ? heroColors(ctx) : undefined;
  const name = `KPI card / ${kpi.label}${hero ? " (hero)" : ""}`;
  const root = cardFrame(ctx, name, width, k.gap, hero?.fill);
  const ink: KpiInk = hero
    ? { value: hero.value, muted: hero.muted, onFill: true }
    : { value: ctx.paint("text"), muted: ctx.paint("textMuted"), onFill: false };

  // Label and value fill the card width and truncate, so long text can't overflow.
  append(root, text({ name: "Label", content: kpi.label, style: "label", fills: ink.muted, maxLines: 1 }), { h: "FILL" });
  append(root, text({ name: "Value", content: kpi.value, style: "bigNumber", fills: ink.value, maxLines: 1 }), { h: "FILL" });
  if (kpi.trend) append(root, renderTrend(ctx, kpi.trend, ink));

  return root;
}

/**
 * Hero card colours (DESIGN_SPEC.md §8.2): filled with the primary colour; text
 * in white or dark ink, whichever contrasts more (the fill is darkened if neither
 * reaches the text minimum). Muted text is ink at 80% if that still reaches it.
 */
function heroColors(ctx: RenderContext) {
  const { fill, ink } = readableFill(ctx.colors.accent);
  const mutedReadable = contrastRatio(mix(fill, ink, decorativeTint.heroMutedInk), fill) >= contrast.text;
  return {
    fill,
    value: ctx.paintHex(ink),
    muted: ctx.paintHex(ink, mutedReadable ? decorativeTint.heroMutedInk : 1),
  };
}

function renderTrend(ctx: RenderContext, trend: Trend, ink: KpiInk): FrameNode {
  const tone = trendTone(trend.direction, trend.upIsGood);
  const row = frame({ name: "Trend", direction: "HORIZONTAL", gap: k.trendGap, crossAlign: "CENTER" });

  append(
    row,
    badge(ctx, {
      name: `Badge / ${trend.direction} / ${tone}`,
      tone,
      onFill: ink.onFill,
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
    append(row, text({ name: "Comparison", content: trend.comparison, style: "small", fills: ink.muted }));
  }
  return row;
}
