// POST /api/generate: prompt in, validated dashboard JSON out.

import {
  DashboardSchema,
  formatIssues,
  GenerateRequestSchema,
  type DashboardInput,
  type GenerateResponse,
} from "@promptboard/shared";
import { Hono } from "hono";
import { generationEnabled, type Env } from "../config";
import { sendError } from "../errors";
import { generateDashboard } from "../generate";
import type { CallModel } from "../llm/client";

export function generateRoute(callModel: CallModel) {
  const route = new Hono<{ Bindings: Env }>();

  route.post("/", async (c) => {
    const env = c.env ?? {};
    if (!generationEnabled(env)) {
      return sendError(c, "generation_disabled", "Generation is turned off on this server (demo mode).");
    }

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return sendError(c, "bad_request", "Request body must be JSON.");
    }

    const request = GenerateRequestSchema.safeParse(body);
    if (!request.success) {
      return sendError(c, "bad_request", "Invalid request.", { issues: formatIssues(request.error) });
    }
    const { prompt, theme, accent } = request.data;

    const result = await generateDashboard(prompt, env, callModel);
    if (!result.ok) {
      return sendError(c, result.error, result.message, {
        ...(result.issues && { issues: result.issues }),
        ...(result.error === "invalid_output" && { attempts: result.attempts }),
      });
    }

    // The caller's theme/accent win over the AI's choice (accent = style.primary;
    // the request field keeps its name so the API contract doesn't change).
    const dashboard: DashboardInput = {
      ...result.dashboard,
      ...(theme && { theme }),
      ...(accent && { style: { ...result.dashboard.style, primary: accent } }),
    };
    const check = DashboardSchema.safeParse(dashboard); // overrides are validated too
    if (!check.success) {
      return sendError(c, "internal", "Dashboard failed validation after applying theme/accent.", { issues: formatIssues(check.error) });
    }

    const response: GenerateResponse = { dashboard, attempts: result.attempts };
    return c.json(response);
  });

  return route;
}
