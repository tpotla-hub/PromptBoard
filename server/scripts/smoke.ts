// Smoke test with REAL LLM calls (costs money), through the full retry loop.
// Run with: npm run smoke                     (prompts 1–3)
//           npm run smoke -- --layout         (also prompt 4: explicit layout choices)
//           npm run smoke -- --forced-retry   (only: attempt 1 is a canned broken reply,
//                                              attempt 2 is real; checks the model fixes it)
//
// Asks for confirmation with a cost estimate first, refuses to start if the
// ceiling would exceed the remaining budget, logs every call to the spend
// ledger, and saves each output to server/.smoke/ (gitignored).

import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { DashboardSchema, SPAN_TWELFTHS, type CardSpan } from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import { MAX_ATTEMPTS, MODEL } from "../src/config";
import { generateDashboard, type GenerateResult } from "../src/generate";
import { callModel, type CallModel } from "../src/llm/client";
import { toModelShape } from "../src/llm/modelShape";
import { BUDGET_USD, recordSpend, totalSpend, usd } from "./spend";

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

const PROMPTS = [
  "Dark analytics dashboard for an e-commerce store with revenue, orders, and a top-products table",
  "Light dashboard for a yoga studio: class bookings, membership churn, instructor ratings",
  "SaaS metrics in teal: MRR, churn, trial conversion, revenue by plan as a donut with 6 plans, signups per month for a year, largest accounts table, recent activity",
];
const LAYOUT_PROMPT =
  "Dark dashboard: signups per month as a full-width bar chart at the top, then 3 KPIs, then revenue by plan as a pie chart next to a recent activity list";
const FORCED_RETRY_PROMPT = "Dark SaaS analytics dashboard: MRR, churn, revenue trend, recent activity and a largest-accounts table";

/** Per-call cost ceiling used for the budget check (real calls have cost $0.012–0.027). */
const CEILING_PER_CALL = 0.05;

const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);
const env = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY };
if (!env.ANTHROPIC_API_KEY) {
  console.log("ANTHROPIC_API_KEY is not set. Put it in server/.dev.vars (see .dev.vars.example).");
  process.exit(1);
}

const forced = process.argv.includes("--forced-retry");
const prompts = forced ? [FORCED_RETRY_PROMPT] : process.argv.includes("--layout") ? [...PROMPTS, LAYOUT_PROMPT] : PROMPTS;
// Forced retry: attempt 1 is free (canned), so at most MAX_ATTEMPTS − 1 real calls.
const realCallsMax = prompts.length * (forced ? MAX_ATTEMPTS - 1 : MAX_ATTEMPTS);
const spent = totalSpend();
const ceiling = realCallsMax * CEILING_PER_CALL;

console.log(`\nSmoke test${forced ? " (forced retry)" : ""}: ${prompts.length} prompt(s) to ${MODEL}, up to ${MAX_ATTEMPTS} attempts each`);
prompts.forEach((p, i) => console.log(dim(`  ${i + 1}. ${p}`)));
console.log(`\n  Ceiling ${usd(ceiling)} (${realCallsMax} calls max) · spent so far ${usd(spent)} of ${usd(BUDGET_USD)}`);
if (spent + ceiling > BUDGET_USD) {
  console.log(red(`\n✗ Not starting: the ceiling would exceed the ${usd(BUDGET_USD)} budget.`));
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = (await rl.question("\n  Spend this? Type y to run: ")).trim().toLowerCase();
rl.close();
if (answer !== "y") {
  console.log("  Cancelled, nothing spent.\n");
  process.exit(0);
}

const outDir = new URL("../.smoke/", import.meta.url);
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
let firstAttempt = 0;
let passed = 0;
let runCost = 0;

for (const [i, prompt] of prompts.entries()) {
  console.log(`\n${i + 1}. ${prompt}`);
  const broken = forced ? brokenReply() : undefined;
  if (broken) console.log(dim(`   attempt 1 (canned, free): title ${broken.title.length} chars; row 2 spans ${broken.spans}`));

  const model = broken ? cannedFirst(broken.text, callModel) : callModel;
  const result = await generateDashboard(prompt, env, model);
  const realUsage = result.usage.filter((u) => u.model !== "canned");
  const firstReal = broken ? 2 : 1;
  realUsage.forEach((u, n) => {
    recordSpend("smoke", prompt, u, firstReal + n);
    runCost += u.costUsd ?? 0;
    console.log(
      dim(
        `   attempt ${firstReal + n}: ${(u.ms / 1000).toFixed(1)} s · in ${u.inputTokens} + cache write ${u.cacheWriteTokens} / read ${u.cacheReadTokens} · ` +
          `out ${u.outputTokens} (thinking ${u.thinkingTokens}) · ${usd(u.costUsd ?? 0)}`,
      ),
    );
  });
  for (const f of result.failed) {
    console.log(red(`   ✗ attempt ${f.attempt} failed (${f.kind}):`));
    f.issues.forEach((issue) => console.log(red(`     - ${issue.path || "(root)"}: ${issue.message}`)));
    if (f.feedback) console.log(dim(`     feedback sent:\n${f.feedback.split("\n").map((l) => `       ${l}`).join("\n")}`));
  }

  const file = new URL(`${stamp}-${forced ? "forced" : i + 1}.json`, outDir);
  if (result.ok) {
    passed++;
    if (result.attempts === 1) firstAttempt++;
    writeFileSync(file, JSON.stringify(result.dashboard, null, 2));
    const d = DashboardSchema.parse(result.dashboard);
    console.log(green(`   ✓ valid after ${result.attempts} attempt(s): "${d.title}" (${d.theme}, ${d.accent})`));
    d.rows.forEach((r, n) => console.log(dim(`     row ${n + 1}: ${r.components.map((c) => `${c.type}${c.span ? ` ${c.span}` : ""}`).join(" + ")}`)));
    if (broken) reportForcedFix(result);
  } else {
    writeFileSync(file, JSON.stringify(result, null, 2));
    console.log(red(`   ✗ ${result.error} after ${result.attempts} attempt(s): ${result.message}`));
  }
  console.log(dim(`   saved ${fileURLToRelative(file)}`));
}

const n = prompts.length;
console.log(
  `\n${forced ? "" : `First attempt: ${firstAttempt}/${n} · `}final: ${passed}/${n} valid · this run ${usd(runCost)} · total ${usd(totalSpend())} of ${usd(BUDGET_USD)}\n`,
);

/** The SaaS example in model shape, broken in two ways: a 61-char title and row 2 spans 1/2 + 1/3. */
function brokenReply() {
  const d = toModelShape(examples.find((e) => e.id === "saas-analytics")!.data) as any;
  d.title = "Northwind subscription revenue, churn and account health view"; // 61 chars (max 40)
  d.rows[1].components[0].span = "1/2";
  d.rows[1].components[1].span = "1/3";
  return { text: JSON.stringify(d), title: d.title as string, spans: "1/2 + 1/3" };
}

/** Attempt 1 returns `text` (no cost); later attempts go to the real model. */
function cannedFirst(text: string, real: CallModel): CallModel {
  let calls = 0;
  return async (messages, callEnv) => {
    if (calls++ > 0) return real(messages, callEnv);
    const usage = { model: "canned", inputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0, outputTokens: 0, thinkingTokens: 0, costUsd: 0, ms: 0 };
    return { ok: true, text, assistant: { role: "assistant", content: text }, usage };
  };
}

function reportForcedFix(result: Extract<GenerateResult, { ok: true }>) {
  const d = DashboardSchema.parse(result.dashboard);
  const row2 = d.rows[1]?.components.map((c) => c.span) ?? [];
  const row2Total = row2.reduce((sum, s) => sum + (s ? SPAN_TWELFTHS[s as CardSpan] : 0), 0) / 12;
  const fed = result.failed[0]?.issues.map((i) => i.path) ?? [];
  const both = fed.includes("title") && fed.some((p) => p.startsWith("rows[1]"));
  console.log(`   forced-retry check:`);
  console.log(`     both problems fed back: ${both ? green("yes") : red("no")} (${fed.join(", ")})`);
  console.log(`     title now ${d.title.length} chars ("${d.title}"): ${d.title.length <= 40 ? green("fixed") : red("still too long")}`);
  console.log(`     row 2 spans now ${row2.join(" + ")} = ${row2Total}: ${row2Total === 1 ? green("fixed") : red("still wrong")}`);
}

function fileURLToRelative(url: URL): string {
  return url.pathname.replace(/^.*\/server\//, "server/");
}
