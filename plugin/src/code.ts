// Runs in Figma's sandbox: has access to the canvas (figma.*) but not the DOM.
// Validates dashboard JSON (a bundled example, or the backend's output fetched
// by the UI) with the shared schema, then renders it.

import { DashboardSchema, formatIssues } from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import * as z from "zod";
import type { PluginMessage, UiMessage } from "./messages";
import { renderDashboard } from "./render";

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
    await validateAndRender(example.data);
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

  try {
    await renderDashboard(result.data);
    figma.notify(`Rendered "${result.data.title}"`);
    send({ type: "rendered", title: result.data.title });
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    figma.notify(`Render failed: ${text}`, { error: true });
    send({ type: "error", message: text });
  }
}
