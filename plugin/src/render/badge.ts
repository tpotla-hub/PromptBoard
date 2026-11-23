// Tone badge shared by KPI trends (§5.3) and table status cells (§5.7):
// tone colour on a 12% tint of itself; neutral is muted text on `border`.

import { radius, statusBadgeOpacity } from "@promptboard/shared";
import { append, frame, text } from "./layout";
import type { RenderContext } from "./theme";
import type { Tone } from "./trend";

export function toneColors(ctx: RenderContext, tone: Tone): { text: SolidPaint[]; background: SolidPaint[] } {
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
  /** Cap the width (narrow table columns); anything wider is clipped. */
  maxWidth?: number;
}

export function badge(ctx: RenderContext, o: BadgeOptions): FrameNode {
  const colors = toneColors(ctx, o.tone);
  const root = frame({
    name: o.name,
    direction: "HORIZONTAL",
    height: o.height,
    padding: { x: o.paddingX },
    gap: o.gap,
    radius: radius.sm,
    crossAlign: "CENTER",
    fills: colors.background,
  });
  for (const part of o.parts) {
    append(root, text({ name: part.name, content: part.content, style: "small", weight: 500, fills: colors.text }));
  }
  // A hugging frame with a max width only changes anything when the text is
  // too long, so it's safe to always set it.
  if (o.maxWidth !== undefined) {
    root.maxWidth = o.maxWidth;
    root.clipsContent = true;
  }
  return root;
}
