// All component types, combined into one discriminated union on "type".
//
// To add a component type (e.g. v2 website sections):
//   1. Describe it in docs/DESIGN_SPEC.md (and add any limits to tokens.ts).
//   2. Create a schema file here with `type: z.literal("yourType")`.
//   3. Add it to `componentSchemas` below and re-export it.

import * as z from "zod";
import { ActivityListSchema } from "./activityList";
import { BarChartSchema } from "./barChart";
import { DataTableSchema } from "./dataTable";
import { DonutChartSchema } from "./donutChart";
import { KpiSchema } from "./kpi";
import { LineChartSchema } from "./lineChart";

export const componentSchemas = [
  KpiSchema,
  LineChartSchema,
  BarChartSchema,
  DonutChartSchema,
  DataTableSchema,
  ActivityListSchema,
] as const;

export const ComponentSchema = z.discriminatedUnion("type", componentSchemas);

export type Component = z.output<typeof ComponentSchema>;
export type ComponentInput = z.input<typeof ComponentSchema>;
export type ComponentType = Component["type"];

export * from "./activityList";
export * from "./barChart";
export * from "./dataTable";
export * from "./donutChart";
export * from "./kpi";
export * from "./lineChart";
