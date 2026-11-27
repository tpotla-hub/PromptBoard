// Readable validation issues, shared by the plugin (shown to the user) and the
// server (fed back to the AI on retry), so both report problems the same way.

import type * as z from "zod";

export interface ValidationIssue {
  /** Where the problem is, e.g. "rows[0].components". Empty for the root. */
  path: string;
  message: string;
}

/** Zod error → [{ path: "rows[0].components", message: "must have at most 4 items" }] */
export function formatIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({ path: formatPath(issue.path), message: issue.message }));
}

/** ["rows", 0, "components"] → "rows[0].components" */
export function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((key, i) => (typeof key === "number" ? `[${key}]` : `${i === 0 ? "" : "."}${String(key)}`))
    .join("");
}
