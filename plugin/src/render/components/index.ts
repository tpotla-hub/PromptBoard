// Component registry: maps each component `type` to its render function.
//
// To build a new component: add a file in this folder and register it below.
// Types without a renderer yet get a placeholder card.

import type { Component, ComponentType } from "@promptboard/shared";
import type { RenderContext } from "../theme";
import { renderBarChart } from "./barChart";
import { renderDataTable } from "./dataTable";
import { renderDonutChart } from "./donutChart";
import { renderKpiCard } from "./kpiCard";
import { renderLineChart } from "./lineChart";
import { renderPlaceholderCard } from "./placeholderCard";

type Renderer<T extends Component> = (ctx: RenderContext, component: T, width: number) => FrameNode;

const renderers: { [K in ComponentType]?: Renderer<Extract<Component, { type: K }>> } = {
  kpi: renderKpiCard,
  lineChart: renderLineChart,
  barChart: renderBarChart,
  donutChart: renderDonutChart,
  dataTable: renderDataTable,
};

export function renderComponent(ctx: RenderContext, component: Component, width: number): FrameNode {
  const render = renderers[component.type] as Renderer<Component> | undefined;
  return render ? render(ctx, component, width) : renderPlaceholderCard(ctx, component, width);
}

export { renderSidebar } from "./sidebar";
export { renderTopBar } from "./topBar";
