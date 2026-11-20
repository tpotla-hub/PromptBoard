import * as z from "zod";
import { components } from "../../tokens";
import { cardBase, list, text } from "../primitives";

const { minColumns, maxColumns, maxRows } = components.dataTable;

export const ColumnSchema = z.object({
  label: text("columnLabel"),
  type: z
    .enum(["text", "number", "status"])
    .describe("number columns are right-aligned; status columns hold status badges."),
});

export const StatusCellSchema = z.object({
  text: text("statusText"),
  tone: z.enum(["positive", "negative", "neutral"]),
});

export const CellSchema = z.union([text("tableCell"), StatusCellSchema]);

export const TableRowSchema = z.object({
  cells: z.array(CellSchema).describe("One cell per column, in column order."),
});

export const DataTableSchema = z
  .object({
    type: z.literal("dataTable"),
    ...cardBase,
    columns: list(ColumnSchema, minColumns, maxColumns),
    rows: z.array(TableRowSchema).max(maxRows, `must have at most ${maxRows} items`),
    viewAll: z.boolean().optional().describe('Show a "View all" link (there is more data).'),
  })
  .superRefine((table, ctx) => {
    table.rows.forEach((row, r) => {
      if (row.cells.length !== table.columns.length) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", r, "cells"],
          message: `has ${row.cells.length} cells but there are ${table.columns.length} columns; they must match`,
        });
        return;
      }
      row.cells.forEach((cell, c) => {
        const isStatusColumn = table.columns[c].type === "status";
        const isStatusCell = typeof cell !== "string";
        if (isStatusColumn !== isStatusCell) {
          ctx.addIssue({
            code: "custom",
            path: ["rows", r, "cells", c],
            message: isStatusColumn
              ? `column "${table.columns[c].label}" is a status column, so this cell must be { text, tone }`
              : `column "${table.columns[c].label}" is not a status column, so this cell must be a string`,
          });
        }
      });
    });
  });

export type Column = z.output<typeof ColumnSchema>;
export type StatusCell = z.output<typeof StatusCellSchema>;
export type Cell = z.output<typeof CellSchema>;
export type DataTableComponent = z.output<typeof DataTableSchema>;
