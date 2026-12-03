// The one place the server talks to the LLM.
//
// callModel() returns the model's JSON text or a typed failure; it never throws
// for expected problems, so routes can map each outcome to an ApiError. The API
// key comes only from the server's env and is never logged or returned.

import Anthropic from "@anthropic-ai/sdk";
import { CALL_TIMEOUT_MS, MODEL, type Env } from "../config";
import { SYSTEM_PROMPT } from "./prompt";

/** Upper bound on generated tokens per call (billing is for tokens actually generated). */
const MAX_TOKENS = 16000;
/** The SDK retries 429/5xx/network errors once, within the call's timeout. */
const MAX_RETRIES = 1;

/** Prices per million tokens, for the spend ledger (claude-sonnet-5-5 and claude-haiku-5-5). */
const PRICES: Record<string, { input: number; output: number; cacheWrite: number; cacheRead: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
};

export interface CallUsage {
  model: string;
  inputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  /** Estimated cost in USD from PRICES (undefined for an unknown model). */
  costUsd?: number;
  ms: number;
}

/** One turn of the generation conversation (the SDK's type, so replayed turns keep any thinking blocks). */
export type ModelMessage = Anthropic.MessageParam;

export type ModelResult =
  /** `assistant` is the reply exactly as returned, to send back unchanged on a retry. */
  | { ok: true; text: string; assistant: ModelMessage; usage: CallUsage }
  | { ok: false; reason: "refused" | "max_tokens" | "no_api_key" | "api_error"; message: string; usage?: CallUsage };

/** Signature routes depend on, so tests can pass a fake model (no network, no cost). */
export type CallModel = (messages: ModelMessage[], env: Env, options?: CallOptions) => Promise<ModelResult>;

export interface CallOptions {
  /** Hard limit for this call, retries included (default CALL_TIMEOUT_MS). */
  timeoutMs?: number;
}

/**
 * Request body shared by the real call and the free token count, so they can't differ.
 * No output_config.format: structured outputs rejected our schema ("compiled grammar
 * is too large"), so the schema is described in the system prompt and Zod checks it.
 */
export function requestBody(messages: ModelMessage[]) {
  return {
    model: MODEL,
    system: [{ type: "text" as const, text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" as const } }],
    messages,
    output_config: { effort: "low" as const },
  };
}

export const callModel: CallModel = async (messages, env, options = {}) => {
  if (!env.ANTHROPIC_API_KEY) {
    return { ok: false, reason: "no_api_key", message: "The server has no ANTHROPIC_API_KEY configured." };
  }
  const timeoutMs = options.timeoutMs ?? CALL_TIMEOUT_MS;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: timeoutMs, maxRetries: MAX_RETRIES });
  const started = Date.now();

  let response: Anthropic.Message;
  try {
    response = await client.messages.create(
      { ...requestBody(messages), max_tokens: MAX_TOKENS },
      { signal: AbortSignal.timeout(timeoutMs) }, // the hard limit: also bounds the SDK's retry
    );
  } catch (error) {
    return { ok: false, reason: "api_error", message: describeApiError(error) };
  }

  const usage = toUsage(response, Date.now() - started);
  if (response.stop_reason === "refusal") {
    return { ok: false, reason: "refused", message: "The model declined this request.", usage };
  }
  if (response.stop_reason === "max_tokens") {
    return { ok: false, reason: "max_tokens", message: `The output was cut off at ${MAX_TOKENS} tokens.`, usage };
  }
  const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  return { ok: true, text, assistant: { role: "assistant", content: response.content }, usage };
};

/** Readable, key-free description of an SDK error (most specific first). */
function describeApiError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "The server's API key was rejected.";
  if (error instanceof Anthropic.PermissionDeniedError) return "The server's API key isn't allowed to use this model.";
  if (error instanceof Anthropic.RateLimitError) return "The LLM is rate-limiting requests. Try again in a minute.";
  if (error instanceof Anthropic.BadRequestError) return `The LLM rejected the request: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionTimeoutError || error instanceof Anthropic.APIUserAbortError) return "The LLM didn't answer in time.";
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach the LLM.";
  if (error instanceof Anthropic.APIError) return `LLM error (HTTP ${error.status ?? "?"}).`;
  return "Unexpected error calling the LLM.";
}

function toUsage(response: Anthropic.Message, ms: number): CallUsage {
  const u = response.usage;
  const usage: CallUsage = {
    model: response.model,
    inputTokens: u.input_tokens,
    cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
    cacheReadTokens: u.cache_read_input_tokens ?? 0,
    outputTokens: u.output_tokens,
    thinkingTokens: u.output_tokens_details?.thinking_tokens ?? 0,
    ms,
  };
  const p = PRICES[MODEL];
  if (p) {
    usage.costUsd =
      (usage.inputTokens * p.input + usage.cacheWriteTokens * p.cacheWrite + usage.cacheReadTokens * p.cacheRead + usage.outputTokens * p.output) / 1e6;
  }
  return usage;
}
