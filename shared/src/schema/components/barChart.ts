import * as z from "zod";
import { components } from "../../tokens";
import { cardBase, chartValue, listOrEmpty, text, valueAffixes } from "../primitives";

const { minBars, maxBars } = components.barChart;

export const BarSchema = z.object({
  label: text("axisLabel"),
  value: chartValue,
});

export const BarChartSchema = z.object({
  type: z.literal("barChart"),
  ...cardBase,
  bars: listOrEmpty(BarSchema, minBars, maxBars),
  ...valueAffixes,
});

export type Bar = z.output<typeof BarSchema>;
export type BarChartComponent = z.output<typeof BarChartSchema>;
