// POST /api/generate: prompt in, validated dashboard JSON out.
//
// Step 4.2: returns a fixture example instead of calling the LLM, so the whole
// pipeline (request checks, CORS, plugin wiring) can be tested for free.

import {
  DashboardSchema,
  formatIssues,
  GenerateRequestSchema,
  type DashboardInput,
  type GenerateResponse,
} from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import { Hono } from "hono";
import { generationEnabled, type Env } from "../config";
import { sendError } from "../errors";

export const generate = new Hono<{ Bindings: Env }>();

generate.post("/", async (c) => {
  if (!generationEnabled(c.env ?? {})) {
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
  const { theme, accent } = request.data;

  // Fixture for now (step 4.4 replaces this with the LLM + retry loop).
  const fixture = structuredClone(examples.find((e) => e.id === "saas-analytics")!.data) as DashboardInput;

  // The caller's theme/accent win over the AI's choice.
  const dashboard: DashboardInput = { ...fixture, ...(theme && { theme }), ...(accent && { accent }) };

  // Same check the LLM output will get: never return a dashboard that fails the schema.
  const check = DashboardSchema.safeParse(dashboard);
  if (!check.success) {
    return sendError(c, "internal", "Fixture failed validation.", { issues: formatIssues(check.error) });
  }

  const response: GenerateResponse = { dashboard, attempts: 0 };
  return c.json(response);
});
