// The Hono app. Runtime-agnostic: worker.ts serves it on Cloudflare Workers,
// scripts/dev.ts on Node for local development.
//
// Routes:
//   GET  /api/health    → { ok: true }
//   POST /api/generate  → GenerateResponse | ApiError   (contract in @promptboard/shared/api)

import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import * as z from "zod";
import { allowedOrigins, MAX_BODY_BYTES, type Env } from "./config";
import { sendError } from "./errors";
import { callModel as realCallModel, type CallModel } from "./llm/client";
import { rateLimitGenerate } from "./rateLimit";
import { generateRoute } from "./routes/generate";

// Workers blocks runtime code generation (eval), which Zod uses to speed up.
z.config({ jitless: true });

export interface AppDeps {
  /** The LLM call; tests pass a fake so they cost nothing. */
  callModel: CallModel;
}

export function createApp({ callModel }: AppDeps) {
  const app = new Hono<{ Bindings: Env }>();

  // CORS from one list (ALLOWED_ORIGINS), so a website origin can be added later
  // without touching routes. Default "*": the Figma plugin iframe sends Origin "null",
  // and there are no cookies or credentials to protect.
  app.use("/api/*", (c, next) => {
    const origins = allowedOrigins(c.env ?? {});
    return cors({
      origin: origins === "*" ? "*" : (origin) => (origins.includes(origin) ? origin : null),
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      maxAge: 86400,
    })(c, next);
  });

  app.use(
    "/api/*",
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => sendError(c, "payload_too_large", `Request body must be at most ${MAX_BODY_BYTES} bytes.`),
    }),
  );

  app.get("/api/health", (c) => c.json({ ok: true }));
  app.use("/api/generate", rateLimitGenerate); // per IP; only when the binding exists (Workers)
  app.route("/api/generate", generateRoute(callModel));

  app.notFound((c) => sendError(c, "not_found", `No route for ${c.req.method} ${c.req.path}.`));

  app.onError((err, c) => {
    console.error(err);
    // Don't leak internals (stack traces, keys in messages) to clients.
    return sendError(c, "internal", "Something went wrong on the server.");
  });

  return app;
}

/** The app with the real LLM (Workers entry and local dev). */
export const app = createApp({ callModel: realCallModel });
