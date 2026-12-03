// Server settings in one place. Runtime switches come from environment
// variables (Cloudflare Workers bindings / .dev.vars locally).

/** The LLM used for generation. One constant, so it's easy to switch (4.8 compares it with Haiku 5.5). */
export const MODEL = "claude-sonnet-5-5";

/** Total LLM attempts per request (first try + retries with Zod feedback). */
export const MAX_ATTEMPTS = 3;

/**
 * No new attempt starts this long after the request began (the plugin gives up
 * at 90 s; one attempt usually takes 6–9 s but can wait up to 60 s).
 */
export const RETRY_DEADLINE_MS = 45_000;

/**
 * Total time for one /api/generate request, kept under the plugin's 90 s timeout
 * so it always gets an answer. Each model call gets min(CALL_TIMEOUT_MS, time left).
 */
export const TOTAL_BUDGET_MS = 80_000;

/** Longest single model call (the SDK's one retry included). */
export const CALL_TIMEOUT_MS = 60_000;

/** Most validation issues listed in one retry message (the rest are counted). */
export const MAX_FEEDBACK_ISSUES = 20;

/** Largest request body accepted, in bytes. A 500-char prompt plus options is far below this. */
export const MAX_BODY_BYTES = 8 * 1024;

/** Cloudflare's Rate Limiting binding (the part we use). Limits live in wrangler.jsonc. */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** Environment the server reads: string vars/secrets, all optional, plus Workers bindings. */
export interface Env {
  /** Anthropic API key. Server-side only; never sent to clients. A Workers secret in production. */
  ANTHROPIC_API_KEY?: string;
  /**
   * "false" switches generation off (returns 503 generation_disabled), e.g. on the demo server.
   * In production it's a Workers secret (npm run demo:off / demo:on), so deploys never reset it.
   */
  GENERATION_ENABLED?: string;
  /** Comma-separated CORS origins, or "*" (default). The Figma plugin's iframe sends Origin "null". */
  ALLOWED_ORIGINS?: string;
  /**
   * Per-IP limit on POST /api/generate (binding in wrangler.jsonc). Absent on the Node
   * dev server and in tests without one: then nothing is limited.
   */
  GENERATE_LIMITER?: RateLimiter;
}

export function generationEnabled(env: Env): boolean {
  return env.GENERATION_ENABLED?.trim().toLowerCase() !== "false";
}

/** "*" or a list of allowed origins, from ALLOWED_ORIGINS. */
export function allowedOrigins(env: Env): "*" | string[] {
  const raw = env.ALLOWED_ORIGINS?.trim();
  if (!raw || raw === "*") return "*";
  return raw.split(",").map((o) => o.trim()).filter(Boolean);
}
