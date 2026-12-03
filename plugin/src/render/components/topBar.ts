// Top bar (DESIGN_SPEC.md §5.2).

import { borderWidth, components, decorativeTint, layout, type Dashboard } from "@promptboard/shared";
import { append, frame, text } from "../layout";
import { avatar, icon } from "../parts";
import type { RenderContext } from "../theme";

const t = components.topBar;

export function renderTopBar(ctx: RenderContext, dashboard: Dashboard): FrameNode {
  const root = frame({
    name: "Top bar",
    direction: "HORIZONTAL",
    height: layout.dashboard.topBarHeight,
    padding: { x: t.paddingX },
    align: "SPACE_BETWEEN",
    crossAlign: "CENTER",
    fills: ctx.paint("surface"),
    strokes: ctx.paint("border"),
    // With a pattern on, it floats on the wallpaper as a card (§8.5); otherwise a bottom border.
    ...(ctx.pattern ? { radius: ctx.mood.cardRadius, strokeWeight: borderWidth } : { strokeWeight: { bottom: borderWidth } }),
  });

  const titleBlock = append(root, frame({ name: "Title block", direction: "VERTICAL" }));
  append(titleBlock, text({ name: "Title", content: dashboard.title, style: "pageTitle", fills: ctx.paint("text") }));
  if (dashboard.subtitle) {
    append(titleBlock, text({ name: "Subtitle", content: dashboard.subtitle, style: "small", fills: ctx.paint("textMuted") }));
  }

  const right = append(root, frame({ name: "Actions", direction: "HORIZONTAL", gap: t.gap, crossAlign: "CENTER" }));
  if (dashboard.dateRange) {
    const pill = append(
      right,
      frame({
        name: "Date range",
        direction: "HORIZONTAL",
        height: t.dateRangeHeight,
        padding: { x: t.dateRangePaddingX },
        gap: t.dateRangeGap,
        radius: ctx.mood.controlRadius,
        crossAlign: "CENTER",
        // Playful: a soft tint (decorative, so lighter tints are fine) instead of a border.
        ...(ctx.mood.tintedPill
          ? { fills: ctx.paintHex(ctx.decorColor, decorativeTint.pill) }
          : { strokes: ctx.paint("border") }),
      }),
    );
    append(pill, text({ name: "Label", content: dashboard.dateRange, style: "label", fills: ctx.paint("text") }));
    append(pill, icon(ctx, "chevron-down"));
  }
  if (dashboard.sidebar.user) append(right, avatar(ctx, dashboard.sidebar.user.name));

  return root;
}
