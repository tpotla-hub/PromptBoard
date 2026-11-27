// Prompt → validated dashboard. Independent of HTTP, so routes, scripts and
// tests all use the same logic.
//
// Step 4.4: a single attempt. Step 4.5 adds retries with the Zod issues fed
// back to the model (up to MAX_ATTEMPTS).

import { DashboardSchema, formatIssues, type ApiErrorCode, type DashboardInput, type ValidationIssue } from "@promptboard/shared";
import type { Env } from "./config";
import type { CallModel, CallUsage } from "./llm/client";
import { normalizeModelOutput } from "./llm/modelShape";

export type GenerateResult =
  | { ok: true; dashboard: DashboardInput; attempts: number; usage: CallUsage[] }
  | { ok: false; error: ApiErrorCode; message: string; issues?: ValidationIssue[]; attempts: number; usage: CallUsage[] };

export async function generateDashboard(prompt: string, env: Env, callModel: CallModel): Promise<GenerateResult> {
  const usage: CallUsage[] = [];
  const attempts = 1;

  const result = await callModel(prompt, env);
  if (result.usage) usage.push(result.usage);

  if (!result.ok) {
    switch (result.reason) {
      case "refused":
        return { ok: false, error: "refused", message: result.message, attempts, usage };
      case "max_tokens":
        return { ok: false, error: "invalid_output", message: result.message, issues: [{ path: "", message: result.message }], attempts, usage };
      default:
        return { ok: false, error: "model_error", message: result.message, attempts, usage };
    }
  }

  // No API-enforced format: the output must be one JSON object. A ```json fence
  // around it is removed (parsing, not repair); anything else is rejected.
  let json: unknown;
  try {
    json = JSON.parse(stripJsonFence(result.text));
  } catch {
    const message = "The output was not a single JSON object (no prose or comments around it).";
    return { ok: false, error: "invalid_output", message, issues: [{ path: "", message }], attempts, usage };
  }

  // The model's shape always gives every field ("" = none); map it back to
  // DashboardSchema's. Never trim or repair: invalid output is rejected with
  // readable issues.
  const dashboard = normalizeModelOutput(json);
  const check = DashboardSchema.safeParse(dashboard);
  if (!check.success) {
    return {
      ok: false,
      error: "invalid_output",
      message: "The generated dashboard failed validation.",
      issues: formatIssues(check.error),
      attempts,
      usage,
    };
  }
  return { ok: true, dashboard: dashboard as DashboardInput, attempts, usage };
}

/** Removes one Markdown code fence (``` or ```json) wrapping the whole text; otherwise returns it trimmed. */
export function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?[ \t]*\n([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenced ? fenced[1] : trimmed;
}
