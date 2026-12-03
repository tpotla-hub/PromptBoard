// The HTTP contract of the backend's /api/generate endpoint, shared by the
// server and any client (the Figma plugin now, maybe a website later).
// Nothing here is plugin-specific.

import * as z from "zod";
import { hexColor } from "./schema/primitives";
import type { DashboardInput } from "./schema/dashboard";
import type { ValidationIssue } from "./schema/issues";

/** Longest prompt the server accepts (characters, after trimming). */
export const MAX_PROMPT_CHARS = 500;

export const GenerateRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, "must not be empty")
    .max(MAX_PROMPT_CHARS, `must be at most ${MAX_PROMPT_CHARS} characters`),
  /** If given, overrides whatever theme the AI picked. */
  theme: z.enum(["light", "dark"]).optional(),
  /** If given, overrides the AI's main colour (the dashboard's style.primary). */
  accent: hexColor.optional(),
});

export type GenerateRequest = z.input<typeof GenerateRequestSchema>;

/** 200 */
export interface GenerateResponse {
  dashboard: DashboardInput;
  /** LLM attempts used (0 when the server returned a fixture without calling the LLM). */
  attempts: number;
}

export type ApiErrorCode =
  | "bad_request" // 400: invalid JSON or request fields
  | "not_found" // 404
  | "payload_too_large" // 413
  | "invalid_output" // 422: the AI's dashboard still failed validation after all attempts
  | "rate_limited" // 429
  | "internal" // 500
  | "model_error" // 502: the LLM call failed
  | "refused" // 502: the LLM declined the request
  | "generation_disabled"; // 503: generation switched off on this server

/** Every non-200 response. */
export interface ApiError {
  error: ApiErrorCode;
  message: string;
  /** Field problems (400) or the AI output's validation issues (422). */
  issues?: ValidationIssue[];
  /** 422 only: attempts used before giving up. */
  attempts?: number;
}
