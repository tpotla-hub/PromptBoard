// Messages between the UI (ui.html) and the sandbox (code.ts).

import type { ValidationIssue } from "@promptboard/shared";

export type { ValidationIssue };

/** UI → sandbox */
export type UiMessage =
  | { type: "ready" }
  /** Render one of the bundled example dashboards. */
  | { type: "render"; exampleId: string }
  /** Render dashboard JSON from the backend. Untrusted: validated before drawing. */
  | { type: "render-dashboard"; data: unknown };

/** Sandbox → UI */
export type PluginMessage =
  | { type: "examples"; examples: { id: string; label: string }[] }
  | { type: "rendered"; title: string }
  | { type: "invalid"; issues: ValidationIssue[] }
  | { type: "error"; message: string };
