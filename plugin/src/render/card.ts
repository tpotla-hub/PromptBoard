// The card base shared by every component in a row (DESIGN_SPEC.md §4.1).

import { card } from "@promptboard/shared";
import { append, frame, text } from "./layout";
import type { RenderContext } from "./theme";

/** Card frame: surface fill, 1px border, radius lg, padding 24, vertical. */
export function cardFrame(ctx: RenderContext, name: string, width: number, gap: number = card.gap): FrameNode {
  return frame({
    name,
    direction: "VERTICAL",
    width,
    padding: card.padding,
    gap,
    radius: card.radius,
    fills: ctx.paint("surface"),
    strokes: ctx.paint("border"),
    strokeWeight: card.borderWidth,
  });
}

/** Card header: title on the left, optional element (legend, "View all") on the right. */
export function cardHeader(ctx: RenderContext, title: string, right?: SceneNode & LayoutMixin): FrameNode {
  const header = frame({ name: "Header", direction: "HORIZONTAL", align: "SPACE_BETWEEN", crossAlign: "CENTER" });
  append(header, text({ name: "Title", content: title, style: "sectionTitle", fills: ctx.paint("text"), maxLines: 1 }), { h: "FILL" });
  if (right) append(header, right);
  return header;
}

/**
 * Empty state (DESIGN_SPEC.md §4.2): replaces the body when a component's list
 * is empty. At least 160 tall, so the card keeps its size and the row stays even.
 */
export function emptyState(ctx: RenderContext): FrameNode {
  const body = frame({
    name: "Empty state",
    direction: "VERTICAL",
    minHeight: card.emptyMinHeight,
    align: "CENTER",
    crossAlign: "CENTER",
  });
  append(body, text({ name: "Message", content: "No data yet", style: "body", fills: ctx.paint("textMuted") }));
  return body;
}

/** "View all" link for the card header (DESIGN_SPEC.md §4.3): there's more data than shown. */
export function viewAllLink(ctx: RenderContext): TextNode {
  return text({ name: "View all", content: "View all", style: "label", fills: ctx.paint("accent") });
}
