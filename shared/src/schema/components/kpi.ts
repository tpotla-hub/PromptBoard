import * as z from "zod";
import { componentBase, text } from "../primitives";

export const TrendSchema = z.object({
  direction: z.enum(["up", "down", "flat"]).describe("Which way the number moved."),
  change: text("trendChange").describe('Formatted change, e.g. "12.4%" or "0.4 pts".'),
  comparison: text("trendComparison").optional().describe('e.g. "vs last month"'),
  upIsGood: z
    .boolean()
    .default(true)
    .describe(
      "Whether going up is good for this metric. false for metrics like churn or costs, so a rise shows red.",
    ),
});

export const KpiSchema = z.object({
  type: z.literal("kpi"),
  ...componentBase,
  label: text("kpiLabel"),
  value: text("kpiValue").describe('Pre-formatted, e.g. "$48,210".'),
  trend: TrendSchema.optional(),
});

export type Trend = z.output<typeof TrendSchema>;
export type KpiComponent = z.output<typeof KpiSchema>;
