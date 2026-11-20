import { z } from "zod";
import { components, DEFAULT_ACCENT, layout, type CardSpan } from "../tokens";
import { ComponentSchema } from "./components";
import { hexColor, list, text } from "./primitives";

const { minNavItems, maxNavItems } = components.sidebar;
const { maxRows, minComponentsPerRow, maxComponentsPerRow } = layout.dashboard;

/* Sidebar ------------------------------------------------------------ */

export const NavItemSchema = z.object({
  label: text("navLabel"),
  icon: text("iconName").optional().describe('Lucide icon name, e.g. "layout-dashboard".'),
  active: z.boolean().optional(),
});

export const SidebarSchema = z.object({
  appName: text("appName"),
  navItems: list(NavItemSchema, minNavItems, maxNavItems)
    .refine((items) => items.filter((item) => item.active).length <= 1, {
      message: "at most one nav item can be active (if none is, the first one is)",
    })
    .describe("Mark the item for the current page as active."),
  user: z.object({ name: text("userName") }).optional(),
});

/* Rows --------------------------------------------------------------- */

/** Spans in twelfths, so they add up exactly (no floating-point error). */
const SPAN_TWELFTHS: Record<CardSpan, number> = {
  "1/4": 3,
  "1/3": 4,
  "1/2": 6,
  "2/3": 8,
  "3/4": 9,
  "1/1": 12,
};

export const RowSchema = z
  .object({
    components: list(ComponentSchema, minComponentsPerRow, maxComponentsPerRow),
  })
  .superRefine((row, ctx) => {
    const spans = row.components.map((c) => c.span);
    const given = spans.filter((s) => s !== undefined);
    if (given.length === 0) return; // no spans: equal widths

    if (given.length !== spans.length) {
      ctx.addIssue({
        code: "custom",
        path: ["components"],
        message: "give every component in the row a span, or none (for equal widths)",
      });
      return;
    }
    const total = given.reduce((sum, s) => sum + SPAN_TWELFTHS[s], 0);
    if (total !== 12) {
      ctx.addIssue({
        code: "custom",
        path: ["components"],
        message: `spans add up to ${given.join(" + ")} = ${+(total / 12).toFixed(2)}, but must add up to 1`,
      });
    }
  });

/* Dashboard ---------------------------------------------------------- */

export const DashboardSchema = z.object({
  kind: z.literal("dashboard"),
  schemaVersion: z.literal(1),
  title: text("pageTitle").describe("Top bar title."),
  subtitle: text("pageSubtitle").optional(),
  dateRange: text("dateRange").optional().describe('e.g. "Last 30 days"'),
  theme: z.enum(["light", "dark"]),
  accent: hexColor.default(DEFAULT_ACCENT),
  sidebar: SidebarSchema,
  rows: list(RowSchema, 1, maxRows).describe("Rows top to bottom, each a horizontal group of cards."),
});

export type NavItem = z.output<typeof NavItemSchema>;
export type Sidebar = z.output<typeof SidebarSchema>;
export type Row = z.output<typeof RowSchema>;
/** Validated dashboard, with defaults filled in. What the renderer reads. */
export type Dashboard = z.output<typeof DashboardSchema>;
/** Dashboard before validation/defaults. What the AI produces. */
export type DashboardInput = z.input<typeof DashboardSchema>;
