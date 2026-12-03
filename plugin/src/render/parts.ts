// Small parts reused across components: icon slots and avatars.

import { accentOpacity, avatarSize, iconSize, radius } from "@promptboard/shared";
import { append, frame, text } from "./layout";
import { subtleTintOn, type RenderContext } from "./theme";

/**
 * A 16×16 icon slot. For now it's a stand-in square named after the icon,
 * so real Lucide icons can replace it later (DESIGN_SPEC.md §4.6).
 */
export function icon(ctx: RenderContext, name: string | undefined, active = false): FrameNode {
  return frame({
    name: `Icon / ${name ?? "placeholder"}`,
    direction: "HORIZONTAL",
    width: iconSize,
    height: iconSize,
    radius: radius.sm,
    fills: ctx.paint(active ? "accent" : "border"),
  });
}

/**
 * Up to two initials from a name, using the first letter of each word and
 * skipping non-letters: "Jane Doe" → "JD", "#ops-bot" → "O",
 * "Mary-Jane O'Neil" → "MO". No letters at all → "?".
 */
export function initials(name: string): string {
  const letters = name
    .split(/\s+/)
    .map((word) => word.match(/\p{L}/u)?.[0])
    .filter((letter): letter is string => letter !== undefined)
    .slice(0, 2)
    .map((letter) => letter.toUpperCase())
    .join("");
  return letters || "?";
}

/**
 * Round avatar with initials on a 12% tint of the secondary colour (or the accent
 * when there's none). Initials are that colour, adjusted to reach text contrast
 * on the tint over `base` (the surface it sits on).
 */
export function avatar(ctx: RenderContext, name: string, base: string = ctx.colors.surface): FrameNode {
  const color = ctx.hasSecondary ? "secondary" : "accent";
  const a = frame({
    name: `Avatar / ${name}`,
    direction: "HORIZONTAL",
    width: avatarSize,
    height: avatarSize,
    radius: radius.full,
    fills: ctx.paint(color, accentOpacity.subtle),
    align: "CENTER",
    crossAlign: "CENTER",
  });
  const tint = subtleTintOn(base, ctx.colors[color]);
  append(a, text({ name: "Initials", content: initials(name), style: "small", weight: 500, fills: ctx.textPaint(color, tint) }));
  return a;
}
