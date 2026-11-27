// Small parts reused across components: icon slots and avatars.

import { accentOpacity, avatarSize, iconSize, radius } from "@promptboard/shared";
import { append, frame, text } from "./layout";
import type { RenderContext } from "./theme";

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

/** Round avatar with initials on a 12% accent tint. */
export function avatar(ctx: RenderContext, name: string): FrameNode {
  const a = frame({
    name: `Avatar / ${name}`,
    direction: "HORIZONTAL",
    width: avatarSize,
    height: avatarSize,
    radius: radius.full,
    fills: ctx.paint("accent", accentOpacity.subtle),
    align: "CENTER",
    crossAlign: "CENTER",
  });
  append(a, text({ name: "Initials", content: initials(name), style: "small", weight: 500, fills: ctx.paint("accent") }));
  return a;
}
