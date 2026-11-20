import * as z from "zod";
import { components } from "../../tokens";
import { cardBase, chartValue, listOrEmpty, text } from "../primitives";

const { minSegments, maxSegments } = components.donutChart;

export const DonutSegmentSchema = z.object({
  label: text("legendLabel"),
  value: chartValue,
  displayValue: text("displayValue")
    .optional()
    .describe('Formatted value for the legend, e.g. "$24k". Falls back to the raw number.'),
});

export const DonutChartSchema = z.object({
  type: z.literal("donutChart"),
  ...cardBase,
  segments: listOrEmpty(DonutSegmentSchema, minSegments, maxSegments).describe(
    'Beyond the 4 largest, segments are grouped into "Other".',
  ),
  centerValue: text("centerValue").optional().describe('Formatted total, e.g. "$48k".'),
  centerLabel: text("centerLabel").optional().describe('e.g. "Total"'),
});

export type DonutSegment = z.output<typeof DonutSegmentSchema>;
export type DonutChartComponent = z.output<typeof DonutChartSchema>;
