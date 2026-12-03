import * as z from "zod";
import { SPAN_TWELFTHS } from "../spans";
import { contrastRatio, HEX_PATTERN, isPaletteName, resolveColor, surfaceOf } from "../color";
import { components, contrast, layout } from "../tokens";
import { ComponentSchema } from "./components";
import { list, text } from "./primitives";
import { NotesSchema, StyleSchema } from "./style";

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

export const DashboardSchema = z
  .object({
    kind: z.literal("dashboard"),
    schemaVersion: z.literal(2),
    title: text("pageTitle").describe("Top bar title."),
    subtitle: text("pageSubtitle").optional(),
    dateRange: text("dateRange").optional().describe('e.g. "Last 30 days"'),
    theme: z.enum(["light", "dark"]),
    style: StyleSchema,
    sidebar: SidebarSchema,
    rows: list(RowSchema, 1, maxRows).describe("Rows top to bottom, each a horizontal group of cards."),
    notes: NotesSchema,
  })
  .superRefine((dashboard, ctx) => {
    // A hex colour must be readable as chart data on this theme's cards. Palette
    // names always are (each has a shade per theme, checked in test:schema).
    for (const role of ["primary", "secondary"] as const) {
      const choice = dashboard.style[role];
      // Palette names pass; an invalid value already has its own issue (ColorChoiceSchema).
      if (choice === undefined || isPaletteName(choice) || !HEX_PATTERN.test(choice)) continue;
      const hex = resolveColor(choice, dashboard.theme);
      const ratio = contrastRatio(hex, surfaceOf(dashboard.theme));
      if (ratio < contrast.graphics) {
        ctx.addIssue({
          code: "custom",
          path: ["style", role],
          message:
            `${choice} is only ${ratio.toFixed(1)}:1 on the ${dashboard.theme} theme's cards; chart colours need at ` +
            `least ${contrast.graphics}:1. Use a ${dashboard.theme === "light" ? "darker" : "lighter"} shade, or a palette name.`,
        });
      }
    }
  });

export type NavItem = z.output<typeof NavItemSchema>;
export type Sidebar = z.output<typeof SidebarSchema>;
export type Row = z.output<typeof RowSchema>;
/** Validated dashboard, with defaults filled in. What the renderer reads. */
export type Dashboard = z.output<typeof DashboardSchema>;
/** Dashboard before validation/defaults. What the AI produces. */
export type DashboardInput = z.input<typeof DashboardSchema>;
