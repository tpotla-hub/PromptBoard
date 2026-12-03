// Draws a validated dashboard as an auto-layout frame (DESIGN_SPEC.md §3).
// With a pattern on (§8.5): page padding 48 and gaps 40, the sidebar and top
// bar float as cards, and a wallpaper of tile instances sits behind everything.

import { buildTile, cardWidths, layout, patternLayout, type Dashboard, type Row } from "@promptboard/shared";
import { renderComponent, renderSidebar, renderTopBar } from "./components";
import { loadFonts } from "./fonts";
import { append, frame } from "./layout";
import { tileComponent, wallpaperFrame } from "./pattern/wallpaper";
import { createContext, type RenderContext, type RenderOptions } from "./theme";

export type { RenderOptions };

const d = layout.dashboard;
const p = patternLayout;

export async function renderDashboard(dashboard: Dashboard, options: RenderOptions = {}): Promise<FrameNode> {
  await loadFonts();
  const ctx = createContext(dashboard, options);
  const pattern = ctx.pattern;

  const root = frame({
    name: `Dashboard / ${dashboard.title}`,
    direction: "HORIZONTAL",
    width: d.frameWidth,
    minHeight: d.frameMinHeight,
    padding: pattern ? p.pagePadding : 0,
    gap: pattern ? p.gap : 0,
    fills: ctx.paintHex(ctx.pageBackground), // theme background; tinted in some moods (§8.2); the wallpaper base with a pattern
  });
  root.clipsContent = true;
  let tile: ComponentNode | undefined;

  try {
    append(root, renderSidebar(ctx, dashboard.sidebar), { v: "FILL" });

    const main = append(root, frame({ name: "Main", direction: "VERTICAL", gap: pattern ? p.gap : 0 }), { h: "FILL" });
    append(main, renderTopBar(ctx, dashboard), { h: "FILL" });

    const content = append(
      main,
      frame({
        name: "Content",
        direction: "VERTICAL",
        padding: pattern ? 0 : d.contentPadding,
        gap: pattern ? p.gap : d.rowGap,
      }),
      { h: "FILL" },
    );
    dashboard.rows.forEach((row, i) => append(content, renderRow(ctx, row, i), { h: "FILL" }));

    // Wallpaper last, once the page's height is known; then moved to the bottom.
    // Doodle edges ("doodles", and the doodle half of "both") come in step C2.
    if (pattern && pattern.choice.placement !== "doodles") {
      tile = tileComponent(
        `Pattern tile / ${pattern.motif.name} (edit to recolour the wallpaper)`,
        buildTile(pattern.motif),
        pattern.colors,
      );
      const wallpaper = wallpaperFrame(tile, root.width, root.height);
      root.insertChild(0, wallpaper);
      wallpaper.layoutPositioning = "ABSOLUTE";
      wallpaper.x = 0;
      wallpaper.y = 0;
      wallpaper.constraints = { horizontal: "STRETCH", vertical: "STRETCH" };
    }
  } catch (error) {
    root.remove(); // never leave a half-drawn dashboard behind
    tile?.remove();
    throw error;
  }

  placeOnCanvas(root, tile ? [tile] : []);
  return root;
}

function renderRow(ctx: RenderContext, row: Row, index: number): FrameNode {
  const rowFrame = frame({ name: `Row ${index + 1}`, direction: "HORIZONTAL", gap: ctx.rowSpacing.cardGap });
  const widths = cardWidths(
    row.components.map((c) => c.span),
    ctx.rowSpacing,
  );
  const cards = row.components.map((c, i) => append(rowFrame, renderComponent(ctx, c, widths[i])));

  // Even bottom edges: the tallest card hugs its content and sets the row's
  // height; the others fill that height. The row itself keeps hugging, so it
  // still grows if a designer adds content to the tallest card.
  const tallest = cards.reduce((a, b) => (b.height > a.height ? b : a));
  for (const card of cards) if (card !== tallest) card.layoutSizingVertical = "FILL";

  return rowFrame;
}

/** Marks frames we created, so later renders can line up next to them. */
const DASHBOARD_KEY = "promptboard";

/**
 * Places a new dashboard on the canvas, selects it and zooms to it.
 * - Empty page: centred in the current view.
 * - Otherwise: canvasGap to the right of everything already on the page (so
 *   nothing overlaps), top-aligned with the most recent dashboard if there is one.
 * `companions` (e.g. the pattern tile component) go to its right, top-aligned,
 * `patternLayout.gap` apart, so they're easy to find.
 */
export function placeOnCanvas(node: FrameNode, companions: SceneNode[] = []) {
  node.setPluginData(DASHBOARD_KEY, "dashboard");
  const skip = new Set([node.id, ...companions.map((c) => c.id)]);
  const others = figma.currentPage.children.filter((n) => !skip.has(n.id));

  if (others.length === 0) {
    const { x, y } = figma.viewport.center;
    node.x = Math.round(x - node.width / 2);
    node.y = Math.round(y - node.height / 2);
  } else {
    const right = Math.max(...others.map((n) => n.x + n.width));
    const dashboards = others.filter(
      (n) => n.getPluginData(DASHBOARD_KEY) === "dashboard" || n.name.startsWith("Dashboard / "),
    );
    const anchor = dashboards[dashboards.length - 1]; // children are in creation order unless reordered
    node.x = Math.round(right + d.canvasGap);
    node.y = Math.round(anchor ? anchor.y : Math.min(...others.map((n) => n.y)));
  }

  let x = node.x + node.width + p.gap;
  for (const companion of companions) {
    if (companion.parent !== figma.currentPage) figma.currentPage.appendChild(companion);
    companion.x = Math.round(x);
    companion.y = node.y;
    x += companion.width + p.gap;
  }

  figma.currentPage.selection = [node];
  figma.viewport.scrollAndZoomIntoView([node, ...companions]);
}
