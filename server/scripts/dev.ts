// Local dev server on Node: http://localhost:8787
// Run with: npm run dev:server                    (restarts on save; REAL LLM calls)
//           npm run dev:server -- --fake=retry    (attempt 1 canned broken, attempt 2 real)
//           npm run dev:server -- --fake=invalid  (every attempt canned broken: free 422)
//
// Reads server/.dev.vars (gitignored) if it exists; copy .dev.vars.example to start.
// Real LLM calls cost money; each one is logged to the spend ledger, and each
// reply is saved to server/.smoke/dev/ (gitignored) so a result can be inspected
// later. The --fake modes exist only here (dev), never in the Worker.

import { serve } from "@hono/node-server";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createApp } from "../src/app";
import type { Env } from "../src/config";
import { callModel, type CallModel } from "../src/llm/client";
import { alwaysCanned, brokenReply, cannedFirst } from "./fakes";
import { recordSpend, totalSpend, usd, BUDGET_USD } from "./spend";

const PORT = Number(process.env.PORT ?? 8787);
const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);

const env: Env = {
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
  GENERATION_ENABLED: process.env.GENERATION_ENABLED,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
};

// Every real LLM call from the plugin is logged to the spend ledger (npm run spend).
// A retry's conversation is [prompt, reply, feedback, …], so attempt n has 2n − 1 messages.
const loggedCallModel: CallModel = async (messages, callEnv, options) => {
  const prompt = typeof messages[0]?.content === "string" ? messages[0].content : "";
  const attempt = (messages.length + 1) / 2;
  const result = await callModel(messages, callEnv, options);
  if (result.ok) saveReply(prompt, attempt, result.text);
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
/** Saves a real model reply as-is (before any parsing) to server/.smoke/dev/ (gitignored). */
const savedDir = new URL("../.smoke/dev/", import.meta.url);
function saveReply(prompt: string, attempt: number, text: string) {
  try {
    mkdirSync(savedDir, { recursive: true });
    const file = new URL(`${new Date().toISOString().replace(/[:.]/g, "-")}-attempt${attempt}.json`, savedDir);
    writeFileSync(file, JSON.stringify({ prompt, attempt, reply: text }, null, 2));
    console.log(`    saved reply: server/.smoke/dev/${file.pathname.split("/").pop()}`);
  } catch (error) {
    console.warn(`    couldn't save the reply: ${error instanceof Error ? error.message : error}`);
  }
}

// Dev-only fake modes, to see the plugin's retry and 422 states. Canned attempts
// wait a moment so the UI's timer is visible.
const fake = process.argv.find((a) => a.startsWith("--fake="))?.slice("--fake=".length);
const FAKE_DELAY_MS = 1500;
const fakeModels: Record<string, () => CallModel> = {
  retry: () => cannedFirst(brokenReply().text, loggedCallModel, FAKE_DELAY_MS),
  invalid: () => alwaysCanned(brokenReply().text, FAKE_DELAY_MS),
};
if (fake !== undefined && !(fake in fakeModels)) {
  console.error(`Unknown --fake=${fake}. Use --fake=retry or --fake=invalid.`);
  process.exit(1);
}
const app = createApp({ callModel: fake ? fakeModels[fake]() : loggedCallModel });

serve({ fetch: (request) => app.fetch(request, env), port: PORT }, () => {
  console.log(`PromptBoard server on http://localhost:${PORT}`);
  console.log(`  API key: ${env.ANTHROPIC_API_KEY ? "set" : "NOT SET (Generate will fail; see .dev.vars.example)"}`);
  console.log(`  Spent so far: ${usd(totalSpend())} of ${usd(BUDGET_USD)} (npm run spend)`);
  console.log(`  Generation: ${env.GENERATION_ENABLED?.toLowerCase() === "false" ? "OFF (demo mode)" : "on"}`);
  if (fake === "retry") console.log("  Model: FAKE retry (attempt 1 canned broken, free; attempt 2 is a REAL call)");
  if (fake === "invalid") console.log("  Model: FAKE invalid (every attempt canned broken; no LLM calls, free)");
});
