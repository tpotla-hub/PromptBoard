// Prompt → validated dashboard. Independent of HTTP, so routes, scripts and
// tests all use the same logic.
//
// Up to MAX_ATTEMPTS model calls. A reply that isn't a single JSON object or
// fails DashboardSchema is retried by continuing the conversation: the model's
// own reply goes back unchanged, followed by the problems (feedback.ts). Never
// repaired. Refusals, API errors and cut-off output (max_tokens) aren't retried,
// no new attempt starts after RETRY_DEADLINE_MS, and each call's timeout is the
// time left of TOTAL_BUDGET_MS (so the plugin always gets an answer in time).

import { DashboardSchema, formatIssues, type ApiErrorCode, type DashboardInput, type ValidationIssue } from "@promptboard/shared";
import { CALL_TIMEOUT_MS, MAX_ATTEMPTS, RETRY_DEADLINE_MS, TOTAL_BUDGET_MS, type Env } from "./config";
import type { CallModel, CallUsage, ModelMessage } from "./llm/client";
import { PARSE_FEEDBACK, validationFeedback } from "./llm/feedback";
import { normalizeModelOutput } from "./llm/modelShape";

/** A failed attempt: what was wrong and what was sent back (for smoke/eval output and logs). */
export interface FailedAttempt {
  attempt: number;
  kind: "parse" | "schema";
  issues: ValidationIssue[];
  /** The retry message sent after it (absent for the last attempt). */
  feedback?: string;
}

interface Meta {
  attempts: number;
  /** One entry per model call that returned usage. */
  usage: CallUsage[];
  failed: FailedAttempt[];
}

export type GenerateResult =
  | ({ ok: true; dashboard: DashboardInput } & Meta)
  | ({ ok: false; error: ApiErrorCode; message: string; issues?: ValidationIssue[] } & Meta);

export interface GenerateOptions {
  /** Clock, injectable so tests can check the deadline without waiting. */
  now?: () => number;
}

export async function generateDashboard(prompt: string, env: Env, callModel: CallModel, options: GenerateOptions = {}): Promise<GenerateResult> {
  const now = options.now ?? Date.now;
  const started = now();
  const meta: Meta = { attempts: 0, usage: [], failed: [] };
  const messages: ModelMessage[] = [{ role: "user", content: prompt }];

  for (;;) {
    meta.attempts++;
    const timeoutMs = Math.min(CALL_TIMEOUT_MS, TOTAL_BUDGET_MS - (now() - started));
    const result = await callModel([...messages], env, { timeoutMs });
    if (result.usage) meta.usage.push(result.usage);

    if (!result.ok) {
      switch (result.reason) {
        case "refused":
          return { ok: false, error: "refused", message: result.message, ...meta };
        case "max_tokens": // a runaway reply (normal ones are ~1–2k tokens): not worth paying to retry
          return { ok: false, error: "invalid_output", message: result.message, issues: [{ path: "", message: result.message }], ...meta };
        default:
          return { ok: false, error: "model_error", message: result.message, ...meta };
      }
    }

    const check = checkReply(result.text);
    if (check.ok) return { ok: true, dashboard: check.dashboard, ...meta };

    const failed: FailedAttempt = { attempt: meta.attempts, kind: check.kind, issues: check.issues };
    meta.failed.push(failed);
    const outOfAttempts = meta.attempts >= MAX_ATTEMPTS;
    const outOfTime = now() - started >= RETRY_DEADLINE_MS;
    if (outOfAttempts || outOfTime) {
      const message = outOfAttempts ? check.message : `${check.message} No time left for another attempt.`;
      return { ok: false, error: "invalid_output", message, issues: check.issues, ...meta };
    }

    failed.feedback = check.kind === "parse" ? PARSE_FEEDBACK : validationFeedback(check.issues);
    messages.push(result.assistant, { role: "user", content: failed.feedback });
  }
}

type ReplyCheck =
  | { ok: true; dashboard: DashboardInput }
  | { ok: false; kind: "parse" | "schema"; message: string; issues: ValidationIssue[] };

/** One reply → a valid dashboard, or why not. */
function checkReply(text: string): ReplyCheck {
  // No API-enforced format: the reply must be one JSON object. A ```json fence
  // around it is removed (parsing, not repair); anything else is rejected.
  let json: unknown;
  try {
    json = JSON.parse(stripJsonFence(text));
  } catch {
    const message = "The output was not a single JSON object (no prose or comments around it).";
    return { ok: false, kind: "parse", message, issues: [{ path: "", message }] };
  }

  // The model's shape always gives every field ("" = none); map it back to
  // DashboardSchema's. Never trim or repair.
  const dashboard = normalizeModelOutput(json);
  const check = DashboardSchema.safeParse(dashboard);
  if (!check.success) {
    return { ok: false, kind: "schema", message: "The generated dashboard failed validation.", issues: formatIssues(check.error) };
  }
  return { ok: true, dashboard: dashboard as DashboardInput };
}

/** Removes one Markdown code fence (``` or ```json) wrapping the whole text; otherwise returns it trimmed. */
export function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?[ \t]*\n([\s\S]*?)\n?```$/i.exec(trimmed);
  return fenced ? fenced[1] : trimmed;
}
