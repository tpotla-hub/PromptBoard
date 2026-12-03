// Tone badge shared by KPI trends (§5.3) and table status cells (§5.7):
// tone colour on a 12% tint of itself; neutral is muted text on `border`.
// Corner radius from the mood; on the hero KPI card, a solid surface pill (§8.2).

import { statusBadgeOpacity } from "@promptboard/shared";
import { append, frame, text, truncate } from "./layout";
import type { RenderContext } from "./theme";
import type { Tone } from "./trend";

export function toneColors(ctx: RenderContext, tone: Tone, onFill = false): { text: SolidPaint[]; background: SolidPaint[] } {
  // On a filled card (hero KPI) a 12% tint would take the fill's colour, so the
  // badge is a solid surface pill; tone colours already reach AA on the surface.
  if (onFill) return { text: ctx.paint(tone === "neutral" ? "textMuted" : tone), background: ctx.paint("surface") };
  return tone === "neutral"
    ? { text: ctx.paint("textMuted"), background: ctx.paint("border") }
    : { text: ctx.paint(tone), background: ctx.paint(tone, statusBadgeOpacity) };
}

export interface BadgeOptions {
  name: string;
  tone: Tone;
  height: number;
  paddingX: number;
  /** Between parts (e.g. arrow and change). */
  gap?: number;
  /** Text pieces, each its own layer so a designer can edit them separately. */
  parts: { name: string; content: string }[];
  /** Cap the width (narrow table columns); the last text part truncates with "…". */
  maxWidth?: number;
  /** Sits on a filled card (the hero KPI): solid surface pill instead of a tint. */
  onFill?: boolean;
}

export function badge(ctx: RenderContext, o: BadgeOptions): FrameNode {
  const colors = toneColors(ctx, o.tone, o.onFill);
  const root = frame({
    name: o.name,
    direction: "HORIZONTAL",
    height: o.height,
    padding: { x: o.paddingX },
    gap: o.gap,
    radius: ctx.mood.badgeRadius,
    crossAlign: "CENTER",
    fills: colors.background,
  });
  const parts = o.parts.map((part) =>
    append(root, text({ name: part.name, content: part.content, style: "small", weight: 500, fills: colors.text })),
  );
  // Too wide for its slot: fix the badge at the max width and let the last
  // text part fill the rest and truncate ("Needs atte…"). Clipping instead
  // showed the middle of the text ("attent").
  if (o.maxWidth !== undefined && root.width > o.maxWidth) {
    root.resize(o.maxWidth, root.height);
    root.layoutSizingHorizontal = "FIXED";
    const last = parts[parts.length - 1];
    last.layoutSizingHorizontal = "FILL";
    truncate(last, 1);
  }
  return root;
}
