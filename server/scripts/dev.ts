// Local dev server on Node: http://localhost:8787
// Run with: npm run dev:server   (restarts on save)
//
// Reads server/.dev.vars (gitignored) if it exists; copy .dev.vars.example to start.

import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { app } from "../src/app";
import type { Env } from "../src/config";

const PORT = 8787;
const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);

const env: Env = {
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  GENERATION_ENABLED: process.env.GENERATION_ENABLED,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
};

serve({ fetch: (request) => app.fetch(request, env), port: PORT }, () => {
  console.log(`PromptBoard server on http://localhost:${PORT}`);
  console.log(`  API key: ${env.ANTHROPIC_API_KEY ? "set" : "not set (not needed until step 4.4)"}`);
  console.log(`  Generation: ${env.GENERATION_ENABLED?.toLowerCase() === "false" ? "OFF (demo mode)" : "on"}`);
});
