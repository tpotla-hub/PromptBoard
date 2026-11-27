// Local dev server on Node: http://localhost:8787
// Run with: npm run dev:server   (restarts on save)
//
// Reads server/.dev.vars (gitignored) if it exists; copy .dev.vars.example to start.
// Generate makes REAL LLM calls (costs money); each one is logged to the spend ledger.

import { serve } from "@hono/node-server";
import { existsSync } from "node:fs";
import { createApp } from "../src/app";
import type { Env } from "../src/config";
import { callModel, type CallModel } from "../src/llm/client";
import { recordSpend, totalSpend, usd, BUDGET_USD } from "./spend";

const PORT = 8787;
const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);

const env: Env = {
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  GENERATION_ENABLED: process.env.GENERATION_ENABLED,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
};

// Every real LLM call from the plugin is logged to the spend ledger (npm run spend).
const loggedCallModel: CallModel = async (prompt, callEnv) => {
  const result = await callModel(prompt, callEnv);
  if (result.usage) {
    recordSpend("dev-server", prompt, result.usage);
    console.log(`  LLM call: ${usd(result.usage.costUsd ?? 0)} (${(result.usage.ms / 1000).toFixed(1)} s) · total ${usd(totalSpend())} of ${usd(BUDGET_USD)}`);
  }
  return result;
};
const app = createApp({ callModel: loggedCallModel });

serve({ fetch: (request) => app.fetch(request, env), port: PORT }, () => {
  console.log(`PromptBoard server on http://localhost:${PORT}`);
  console.log(`  API key: ${env.ANTHROPIC_API_KEY ? "set" : "NOT SET (Generate will fail; see .dev.vars.example)"}`);
  console.log(`  Spent so far: ${usd(totalSpend())} of ${usd(BUDGET_USD)} (npm run spend)`);
  console.log(`  Generation: ${env.GENERATION_ENABLED?.toLowerCase() === "false" ? "OFF (demo mode)" : "on"}`);
});
