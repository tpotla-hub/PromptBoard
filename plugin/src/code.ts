// Runs in Figma's sandbox: has access to the canvas (figma.*) but not the DOM.
// Validates the chosen example with the shared schema, then renders it.

import { DashboardSchema } from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import * as z from "zod";
import type { PluginMessage, UiMessage, ValidationIssue } from "./messages";
import { renderDashboard } from "./render";

// Zod normally speeds itself up by generating code at runtime, which Figma's
// sandbox may not allow. Validate the plain way instead.
z.config({ jitless: true });

figma.showUI(__html__, { width: 360, height: 440, title: "PromptBoard", themeColors: true });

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

    // Validate before drawing anything.
    const result = DashboardSchema.safeParse(example.data);
    if (!result.success) {
      const issues = result.error.issues.map(toIssue);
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
};

/** Zod issue → { path: "rows[0].components", message } */
function toIssue(issue: z.core.$ZodIssue): ValidationIssue {
  const path = issue.path
    .map((key, i) => (typeof key === "number" ? `[${key}]` : `${i === 0 ? "" : "."}${String(key)}`))
    .join("");
  return { path, message: issue.message };
}
