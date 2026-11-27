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
// A retry's conversation is [prompt, reply, feedback, …], so attempt n has 2n − 1 messages.
const loggedCallModel: CallModel = async (messages, callEnv) => {
  const prompt = typeof messages[0]?.content === "string" ? messages[0].content : "";
  const attempt = (messages.length + 1) / 2;
  const result = await callModel(messages, callEnv);
  if (result.usage) {
    recordSpend("dev-server", prompt, result.usage, attempt);
    console.log(
      `  LLM call (attempt ${attempt}): ${usd(result.usage.costUsd ?? 0)} (${(result.usage.ms / 1000).toFixed(1)} s) · total ${usd(totalSpend())} of ${usd(BUDGET_USD)}`,
    );
  }
  if (attempt > 1) {
    const feedback = messages[messages.length - 1]?.content;
    if (typeof feedback === "string") console.log(`    retried with:\n${feedback.split("\n").map((l) => `      ${l}`).join("\n")}`);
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
