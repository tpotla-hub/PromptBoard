// Per-IP rate limit for POST /api/generate, using Cloudflare's Rate Limiting
// binding (GENERATE_LIMITER in wrangler.jsonc). Runs before any other check, so
// every POST counts, including bad requests and ones refused in demo mode.
// Without a binding (Node dev server, most tests) it does nothing.

import type { MiddlewareHandler } from "hono";
import type { Env } from "./config";
import { sendError } from "./errors";

/** The caller's IP on Cloudflare; one shared bucket if it's somehow missing. */
export function clientKey(headers: { get(name: string): string | null }): string {
  return headers.get("CF-Connecting-IP") ?? "unknown";
}

export const rateLimitGenerate: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const limiter = c.env?.GENERATE_LIMITER;
  if (c.req.method !== "POST" || !limiter) return next();
  const { success } = await limiter.limit({ key: clientKey(c.req.raw.headers) });
  if (!success) return sendError(c, "rate_limited", "Too many requests. Wait a minute and try again.");
  return next();
};
