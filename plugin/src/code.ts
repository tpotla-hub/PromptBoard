// Runs in Figma's sandbox: has access to the canvas (figma.*) but not the DOM.
// Validates dashboard JSON (a bundled example, or the backend's output fetched
// by the UI) with the shared schema, then renders it.

import { DashboardSchema, formatIssues, getMotif, type Dashboard, type PatternChoice } from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import * as z from "zod";
import type { PluginMessage, UiMessage } from "./messages";
import { renderDashboard, type RenderOptions } from "./render";
import { renderPaletteBoard } from "./render/preview/palette";
import { renderPatternBoard } from "./render/preview/patternBoard";

// Zod normally speeds itself up by generating code at runtime, which Figma's
// sandbox may not allow. Validate the plain way instead.
z.config({ jitless: true });

figma.showUI(__html__, { width: 360, height: 560, title: "PromptBoard", themeColors: true });

function send(message: PluginMessage) {
  figma.ui.postMessage(message);
}

figma.ui.onmessage = async (message: UiMessage) => {
  if (message.type === "ready") {
    send({ type: "examples", examples: examples.map(({ id, label }) => ({ id, label })) });
    return;
  }

  if (message.type === "render") {
    const example = examples.find((e) => e.id === message.exampleId);
    if (!example) {
      send({ type: "error", message: `Unknown example "${message.exampleId}".` });
      return;
    }
    const patterns = example.patterns ?? [];
    if (example.board === "palette") await renderBoard(example.label, renderPaletteBoard);
    else if (example.board === "paisley") await renderBoard(example.label, () => renderPatternBoard(getMotif("indianTextiles", "paisley"), 1));
    else if (example.variants) await validateAndRenderAll(example.label, example.variants, patterns);
    else await validateAndRenderAll(undefined, [example.data], patterns);
    return;
  }

  if (message.type === "render-dashboard") {
    // The server validated it already; validate again anyway: the plugin
    // never draws anything that hasn't passed the schema here.
    await validateAndRender(message.data);
  }
};

/** Validate before drawing anything; on failure, report and draw nothing. */
async function validateAndRender(data: unknown): Promise<void> {
  await validateAndRenderAll(undefined, [data]);
}

/**
 * Several dashboards side by side (e.g. the style preview). All are validated
 * first; if any fails, nothing is drawn.
 */
async function validateAndRenderAll(
  label: string | undefined,
  items: unknown[],
  patterns: readonly (PatternChoice | undefined)[] = [],
): Promise<void> {
  const dashboards: Dashboard[] = [];
  for (const data of items) {
    const result = DashboardSchema.safeParse(data);
    if (!result.success) {
      const issues = formatIssues(result.error);
      const first = issues[0];
      const more = issues.length > 1 ? ` (+${issues.length - 1} more)` : "";
      figma.notify(`Invalid dashboard: ${first.message}${first.path ? ` at ${first.path}` : ""}${more}`, {
        error: true,
      });
      send({ type: "invalid", issues });
      return;
    }
    dashboards.push(result.data);
  }

  const title = label ?? dashboards[0].title;
  await renderBoard(title, async () => {
    for (const [i, dashboard] of dashboards.entries()) {
      const options: RenderOptions = { pattern: patterns[i] };
      await renderDashboard(dashboard, options);
    }
  });
}

/** Runs a render, then reports success or the error to the user and the UI. */
async function renderBoard(title: string, render: () => Promise<unknown>): Promise<void> {
  try {
    const started = Date.now();
    await render();
    const renderMs = Date.now() - started;
    figma.notify(`Rendered "${title}" in ${(renderMs / 1000).toFixed(1)} s`);
    send({ type: "rendered", title, renderMs });
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    figma.notify(`Render failed: ${text}`, { error: true });
    send({ type: "error", message: text });
  }
}
