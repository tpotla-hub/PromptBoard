// Draws a validated dashboard as an auto-layout frame (DESIGN_SPEC.md §3).

import { cardWidths, layout, type Dashboard, type Row } from "@promptboard/shared";
import { renderComponent, renderSidebar, renderTopBar } from "./components";
import { loadFonts } from "./fonts";
import { append, frame } from "./layout";
import { createContext, type RenderContext } from "./theme";

const d = layout.dashboard;

export async function renderDashboard(dashboard: Dashboard): Promise<FrameNode> {
  await loadFonts();
  const ctx = createContext(dashboard);

  const root = frame({
    name: `Dashboard / ${dashboard.title}`,
    direction: "HORIZONTAL",
    width: d.frameWidth,
    minHeight: d.frameMinHeight,
    fills: ctx.paintHex(ctx.pageBackground), // the theme background, tinted in some moods (§8.2)
  });
  root.clipsContent = true;

  try {
    append(root, renderSidebar(ctx, dashboard.sidebar), { v: "FILL" });

    const main = append(root, frame({ name: "Main", direction: "VERTICAL" }), { h: "FILL" });
    append(main, renderTopBar(ctx, dashboard), { h: "FILL" });

    const content = append(
      main,
      frame({ name: "Content", direction: "VERTICAL", padding: d.contentPadding, gap: d.rowGap }),
      { h: "FILL" },
    );
    dashboard.rows.forEach((row, i) => append(content, renderRow(ctx, row, i), { h: "FILL" }));
  } catch (error) {
    root.remove(); // never leave a half-drawn dashboard behind
    throw error;
  }

  placeOnCanvas(root);
  return root;
}

function renderRow(ctx: RenderContext, row: Row, index: number): FrameNode {
  const rowFrame = frame({ name: `Row ${index + 1}`, direction: "HORIZONTAL", gap: d.cardGap });
  const widths = cardWidths(row.components.map((c) => c.span));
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
 */
export function placeOnCanvas(node: FrameNode) {
  node.setPluginData(DASHBOARD_KEY, "dashboard");
  const others = figma.currentPage.children.filter((n) => n.id !== node.id);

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

  figma.currentPage.selection = [node];
  figma.viewport.scrollAndZoomIntoView([node]);
}
