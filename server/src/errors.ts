// One way to send errors, so every non-200 response has the same JSON shape
// (ApiError in @promptboard/shared).

import type { ApiError, ApiErrorCode } from "@promptboard/shared";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

const STATUS: Record<ApiErrorCode, ContentfulStatusCode> = {
  bad_request: 400,
  not_found: 404,
  payload_too_large: 413,
  invalid_output: 422,
  rate_limited: 429,
  internal: 500,
  model_error: 502,
  refused: 502,
  generation_disabled: 503,
};

export function sendError(c: Context, error: ApiErrorCode, message: string, extra: Omit<ApiError, "error" | "message"> = {}) {
  const body: ApiError = { error, message, ...extra };
  return c.json(body, STATUS[error]);
}
