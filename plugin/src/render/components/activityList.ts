// Activity list card (DESIGN_SPEC.md §5.8).
//
// Activity list / <title>
// ├─ Header                (title + optional "View all")
// └─ List                  vertical, gap 16 (or the empty state)
//    └─ Item / <actor>     horizontal, gap 12, top-aligned
//       ├─ Avatar / <actor>
//       └─ Text            vertical, gap 4
//          ├─ Line         actor (Medium, text) + action (Regular, textMuted), max 2 lines
//          └─ Time         1 line
//
// Built top-down: the list is attached to the card before its items, so every
// FILL resolves against the real width.

import { components, type ActivityItem, type ActivityListComponent } from "@promptboard/shared";
import { cardFrame, cardHeader, emptyState, viewAllLink } from "../card";
import { append, frame, richText, text } from "../layout";
import { avatar } from "../parts";
import type { RenderContext } from "../theme";

const a = components.activityList;

export function renderActivityList(ctx: RenderContext, list: ActivityListComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `Activity list / ${list.title}`, width);
  append(root, cardHeader(ctx, list.title, list.viewAll ? viewAllLink(ctx) : undefined), { h: "FILL" });

  if (list.items.length === 0) {
    append(root, emptyState(ctx), { h: "FILL" });
    return root;
  }

  // Top-aligned: in a card stretched by a taller neighbour, the space is left at the bottom.
  const body = append(root, frame({ name: "List", direction: "VERTICAL", gap: a.itemGap }), { h: "FILL" });
  for (const item of list.items) renderItem(ctx, body, item);
  return root;
}

function renderItem(ctx: RenderContext, list: FrameNode, item: ActivityItem): void {
  const row = append(list, frame({ name: `Item / ${item.actor}`, direction: "HORIZONTAL", gap: a.itemInnerGap }), { h: "FILL" });
  append(row, avatar(ctx, item.actor));

  const block = append(row, frame({ name: "Text", direction: "VERTICAL", gap: a.textGap }), { h: "FILL" });
  // One paragraph, so the actor is shown in full and the action is what gets cut.
  append(
    block,
    richText({
      name: "Line",
      style: "body",
      maxLines: a.maxTextLines,
      runs: [
        { content: `${item.actor} `, weight: 500, fills: ctx.paint("text") },
        { content: item.action, fills: ctx.paint("textMuted") },
      ],
    }),
    { h: "FILL" },
  );
  append(block, text({ name: "Time", content: item.time, style: "small", fills: ctx.paint("textMuted"), maxLines: 1 }), { h: "FILL" });
}
