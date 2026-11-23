// Data table card (DESIGN_SPEC.md §5.7).
//
// Built row by row (Table → Header row / Row n → Cell), the structure a
// designer expects: select a row, duplicate it, edit one cell.
//
// Column widths: Figma auto-layout has no flex weights, so the spec's
// "first column weight 2, others 1" becomes: other columns get a fixed
// width of one unit, and the first column FILLs the rest (two units).
// Every row uses the same widths, so columns line up; if the card is
// widened, the first (name) column takes the extra space.

import { card, components, type Cell, type Column, type DataTableComponent } from "@promptboard/shared";
import { badge } from "../badge";
import { cardFrame, cardHeader, emptyState, viewAllLink } from "../card";
import { append, frame, text } from "../layout";
import type { RenderContext } from "../theme";

const t = components.dataTable;

export function renderDataTable(ctx: RenderContext, table: DataTableComponent, width: number): FrameNode {
  const root = cardFrame(ctx, `Data table / ${table.title}`, width);
  append(root, cardHeader(ctx, table.title, table.viewAll ? viewAllLink(ctx) : undefined), { h: "FILL" });

  const tableWidth = width - 2 * card.padding;
  const unit = tableWidth / (table.columns.length - 1 + t.firstColumnWeight);
  const columnWidth = (c: number) => (c === 0 ? tableWidth - unit * (table.columns.length - 1) : unit);

  const body = append(root, frame({ name: "Table", direction: "VERTICAL" }), { h: "FILL" });

  // Header row (kept even when there are no rows).
  const header = append(body, row(ctx, "Header row", t.headerRowHeight, true), { h: "FILL" });
  table.columns.forEach((column, c) => {
    const cell = append(header, cellFrame(column, c, columnWidth(c)), { h: c === 0 ? "FILL" : "FIXED" });
    append(cell, text({ name: "Label", content: column.label, style: "label", fills: ctx.paint("textMuted"), align: alignOf(column), maxLines: 1 }), { h: "FILL" });
  });

  if (table.rows.length === 0) {
    append(body, emptyState(ctx), { h: "FILL" });
    return root;
  }

  table.rows.forEach((r, i) => {
    const isLast = i === table.rows.length - 1;
    const rowFrame = append(body, row(ctx, `Row ${i + 1}`, t.rowHeight, !isLast), { h: "FILL" });
    r.cells.forEach((value, c) => {
      const column = table.columns[c];
      const cell = append(rowFrame, cellFrame(column, c, columnWidth(c)), { h: c === 0 ? "FILL" : "FIXED" });
      fillCell(ctx, cell, value, column, c, columnWidth(c) - 2 * t.cellPaddingX);
    });
  });
  return root;
}

/** A header or body row: fixed height, cells centred vertically, optional bottom divider. */
function row(ctx: RenderContext, name: string, height: number, divider: boolean): FrameNode {
  return frame({
    name,
    direction: "HORIZONTAL",
    height,
    crossAlign: "CENTER",
    ...(divider ? { strokes: ctx.paint("border"), strokeWeight: { bottom: card.borderWidth } } : {}),
  });
}

/** Cell frame: padding x 12; numbers align right, everything else left. */
function cellFrame(column: Column, index: number, width: number): FrameNode {
  return frame({
    name: `Cell / ${column.label}`,
    direction: "HORIZONTAL",
    width: index === 0 ? undefined : width,
    padding: { x: t.cellPaddingX },
    align: column.type === "number" ? "MAX" : "MIN",
    crossAlign: "CENTER",
  });
}

function fillCell(ctx: RenderContext, cell: FrameNode, value: Cell, column: Column, index: number, innerWidth: number) {
  if (typeof value !== "string") {
    // Status: tone badge, same look as the KPI trend badge.
    append(
      cell,
      badge(ctx, {
        name: `Status / ${value.tone}`,
        tone: value.tone,
        height: t.statusBadgeHeight,
        paddingX: t.statusBadgePaddingX,
        parts: [{ name: "Text", content: value.text }],
        maxWidth: innerWidth,
      }),
    );
    return;
  }
  // First column and numbers in `text`; other text columns muted.
  const color = index === 0 || column.type === "number" ? "text" : "textMuted";
  append(cell, text({ name: "Text", content: value, style: "body", fills: ctx.paint(color), align: alignOf(column), maxLines: 1 }), { h: "FILL" });
}

function alignOf(column: Column): "LEFT" | "RIGHT" {
  return column.type === "number" ? "RIGHT" : "LEFT";
}
