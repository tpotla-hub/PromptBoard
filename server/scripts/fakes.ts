// Canned model replies for scripts (Node only, never in the Worker): the smoke
// test's --forced-retry and the dev server's --fake=retry / --fake=invalid.

import { examples } from "@promptboard/shared/examples";
import type { CallModel, CallUsage, ModelResult } from "../src/llm/client";
import { toModelShape } from "../src/llm/modelShape";

/** The SaaS example in model shape, broken in two ways: a 61-char title and row 2 spans 1/2 + 1/3. */
export function brokenReply() {
  const d = toModelShape(examples.find((e) => e.id === "saas-analytics")!.data) as any;
  d.title = "Northwind subscription revenue, churn and account health view"; // 61 chars (max 40)
  d.rows[1].components[0].span = "1/2";
  d.rows[1].components[1].span = "1/3";
  return { text: JSON.stringify(d), title: d.title as string, spans: "1/2 + 1/3" };
}

/** Marks canned calls, so they're never logged as spend. */
export const CANNED_MODEL = "canned";

function canned(text: string): ModelResult {
  const usage: CallUsage = { model: CANNED_MODEL, inputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0, outputTokens: 0, thinkingTokens: 0, costUsd: 0, ms: 0 };
  return { ok: true, text, assistant: { role: "assistant", content: text }, usage };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Attempt 1 of EVERY request returns `text` (free, after `delayMs`); retries go to
 * the real model. Stateless: attempt 1 is the call whose conversation is just the
 * prompt. (A call counter here was shared by all requests of the dev server, so
 * only its first request got the canned attempt.)
 */
export function cannedFirst(text: string, real: CallModel, delayMs = 0): CallModel {
  return async (messages, env, options) => {
    if (messages.length > 1) return real(messages, env, options);
    await pause(delayMs);
    return canned(text);
  };
}

/** Every attempt returns `text` (free, after `delayMs`). */
export function alwaysCanned(text: string, delayMs = 0): CallModel {
  return async () => {
    await pause(delayMs);
    return canned(text);
  };
}
