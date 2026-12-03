// Sidebar (DESIGN_SPEC.md §5.1).

import { accentOpacity, borderWidth, components, layout, type Sidebar } from "@promptboard/shared";
import { append, frame, text } from "../layout";
import { avatar, icon } from "../parts";
import type { RenderContext } from "../theme";

const s = components.sidebar;

export function renderSidebar(ctx: RenderContext, sidebar: Sidebar): FrameNode {
  const root = frame({
    name: "Sidebar",
    direction: "VERTICAL",
    width: layout.dashboard.sidebarWidth,
    padding: s.padding,
    gap: s.sectionGap,
    fills: ctx.paint("surface"),
    strokes: ctx.paint("border"),
    // With a pattern on, it floats on the wallpaper as a card (§8.5); otherwise a right border.
    ...(ctx.pattern ? { radius: ctx.mood.cardRadius, strokeWeight: borderWidth } : { strokeWeight: { right: borderWidth } }),
  });

  // Product: logo square + app name
  const product = append(
    root,
    frame({ name: "Product", direction: "HORIZONTAL", gap: s.productRowGap, crossAlign: "CENTER" }),
    { h: "FILL" },
  );
  append(
    product,
    frame({
      name: "Logo",
      direction: "HORIZONTAL",
      width: s.logoSize,
      height: s.logoSize,
      radius: ctx.mood.logoRadius,
      fills: ctx.paint("accent"),
    }),
  );
  append(product, text({ name: "App name", content: sidebar.appName, style: "body", weight: 600, fills: ctx.paint("text") }));

  // Nav: one item active (the marked one, or the first)
  const nav = append(root, frame({ name: "Nav", direction: "VERTICAL", gap: s.navItemGap }), { h: "FILL" });
  const activeIndex = Math.max(0, sidebar.navItems.findIndex((item) => item.active));
  sidebar.navItems.forEach((item, i) => {
    const active = i === activeIndex;
    const navItem = append(
      nav,
      frame({
        name: `Nav item / ${item.label}${active ? " (active)" : ""}`,
        direction: "HORIZONTAL",
        height: s.navItemHeight,
        padding: { x: s.navItemPaddingX },
        gap: s.navItemIconGap,
        radius: ctx.mood.controlRadius,
        crossAlign: "CENTER",
        fills: active ? ctx.paint("accent", accentOpacity.subtle) : [],
      }),
      { h: "FILL" },
    );
    append(navItem, icon(ctx, item.icon, active));
    append(navItem, text({ name: "Label", content: item.label, style: "label", fills: ctx.paint(active ? "text" : "textMuted") }));
  });

  // Spacer pushes the user row to the bottom
  append(root, frame({ name: "Spacer", direction: "VERTICAL" }), { h: "FILL", v: "FILL" });

  if (sidebar.user) {
    const user = append(
      root,
      frame({ name: "User", direction: "HORIZONTAL", gap: s.userRowGap, crossAlign: "CENTER" }),
      { h: "FILL" },
    );
    append(user, avatar(ctx, sidebar.user.name));
    append(user, text({ name: "Name", content: sidebar.user.name, style: "label", fills: ctx.paint("text") }));
  }

  return root;
}
