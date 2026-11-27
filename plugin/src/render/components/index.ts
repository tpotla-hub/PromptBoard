// Component registry: maps each component `type` to its render function.
//
// To add a component: add a file in this folder and register it below. The
// map must cover every type, so a new schema variant without a renderer is a
// type error rather than a blank card.

import type { Component, ComponentType } from "@promptboard/shared";
import type { RenderContext } from "../theme";
import { renderActivityList } from "./activityList";
import { renderBarChart } from "./barChart";
import { renderDataTable } from "./dataTable";
import { renderDonutChart } from "./donutChart";
import { renderKpiCard } from "./kpiCard";
import { renderLineChart } from "./lineChart";

type Renderer<T extends Component> = (ctx: RenderContext, component: T, width: number) => FrameNode;

const renderers: { [K in ComponentType]: Renderer<Extract<Component, { type: K }>> } = {
  kpi: renderKpiCard,
  lineChart: renderLineChart,
  barChart: renderBarChart,
  donutChart: renderDonutChart,
  dataTable: renderDataTable,
  activityList: renderActivityList,
};

export function renderComponent(ctx: RenderContext, component: Component, width: number): FrameNode {
  const render = renderers[component.type] as Renderer<Component>;
  return render(ctx, component, width);
}

export { renderSidebar } from "./sidebar";
export { renderTopBar } from "./topBar";
