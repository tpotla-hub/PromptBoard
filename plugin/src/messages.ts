// Messages between the UI (ui.html) and the sandbox (code.ts).

/** UI → sandbox */
export type UiMessage = { type: "ready" } | { type: "render"; exampleId: string };

export interface ValidationIssue {
  /** Where the problem is, e.g. "rows[0].components". Empty for the root. */
  path: string;
  message: string;
}

/** Sandbox → UI */
export type PluginMessage =
  | { type: "examples"; examples: { id: string; label: string }[] }
  | { type: "rendered"; title: string }
  | { type: "invalid"; issues: ValidationIssue[] }
  | { type: "error"; message: string };
