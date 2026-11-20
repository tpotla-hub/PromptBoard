import * as z from "zod";
import { components } from "../../tokens";
import { cardBase, chartValue, list, text, valueAffixes } from "../primitives";

const { minPoints, maxPoints, minSeries, maxSeries } = components.lineChart;

export const LineSeriesSchema = z.object({
  name: text("seriesName"),
  values: list(chartValue, minPoints, maxPoints).describe("One value per x label."),
});

export const LineChartSchema = z
  .object({
    type: z.literal("lineChart"),
    ...cardBase,
    xLabels: list(text("axisLabel"), minPoints, maxPoints),
    series: list(LineSeriesSchema, minSeries, maxSeries).describe(
      "The first series is primary (accent). An optional second is a muted comparison.",
    ),
    ...valueAffixes,
  })
  .superRefine((chart, ctx) => {
    chart.series.forEach((s, i) => {
      if (s.values.length !== chart.xLabels.length) {
        ctx.addIssue({
          code: "custom",
          path: ["series", i, "values"],
          message: `has ${s.values.length} values but there are ${chart.xLabels.length} x labels; they must match`,
        });
      }
    });
  });

export type LineSeries = z.output<typeof LineSeriesSchema>;
export type LineChartComponent = z.output<typeof LineChartSchema>;
