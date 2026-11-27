// Smoke test with REAL LLM calls (costs money). Single attempt per prompt.
// Run with: npm run smoke                 (prompts 1–3)
//           npm run smoke -- --layout     (also prompt 4: explicit layout choices)
//
// Asks for confirmation with a cost estimate first, refuses to start if the
// ceiling would exceed the remaining budget, logs every call to the spend
// ledger, and saves each output to server/.smoke/ (gitignored).

import { mkdirSync, existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { MODEL } from "../src/config";
import { generateDashboard } from "../src/generate";
import { callModel } from "../src/llm/client";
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

/** Per-call cost ceiling used for the budget check (see the 4.4 estimate). */
const CEILING_PER_CALL = 0.05;

const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);
const env = { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY };
if (!env.ANTHROPIC_API_KEY) {
  console.log("ANTHROPIC_API_KEY is not set. Put it in server/.dev.vars (see .dev.vars.example).");
  process.exit(1);
}

const prompts = process.argv.includes("--layout") ? [...PROMPTS, LAYOUT_PROMPT] : PROMPTS;
const spent = totalSpend();
const ceiling = prompts.length * CEILING_PER_CALL;

console.log(`\nSmoke test: ${prompts.length} real call(s) to ${MODEL}, one attempt each`);
prompts.forEach((p, i) => console.log(dim(`  ${i + 1}. ${p}`)));
console.log(`\n  Ceiling ${usd(ceiling)} · spent so far ${usd(spent)} of ${usd(BUDGET_USD)}`);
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
let passed = 0;
let runCost = 0;

for (const [i, prompt] of prompts.entries()) {
  console.log(`\n${i + 1}. ${prompt}`);
  const result = await generateDashboard(prompt, env, callModel);
  for (const u of result.usage) {
    recordSpend("smoke", prompt, u);
    runCost += u.costUsd ?? 0;
    console.log(
      dim(
        `   ${(u.ms / 1000).toFixed(1)} s · in ${u.inputTokens} + cache write ${u.cacheWriteTokens} / read ${u.cacheReadTokens} · ` +
          `out ${u.outputTokens} (thinking ${u.thinkingTokens}) · ${usd(u.costUsd ?? 0)}`,
      ),
    );
  }
  const file = new URL(`${stamp}-${i + 1}.json`, outDir);
  if (result.ok) {
    passed++;
    writeFileSync(file, JSON.stringify(result.dashboard, null, 2));
    const rows = result.dashboard.rows.map((r) => r.components.map((c) => `${c.type}${c.span ? ` ${c.span}` : ""}`).join(" + "));
    console.log(green(`   ✓ valid: "${result.dashboard.title}" (${result.dashboard.theme}${result.dashboard.accent ? `, ${result.dashboard.accent}` : ""})`));
    rows.forEach((r, n) => console.log(dim(`     row ${n + 1}: ${r}`)));
  } else {
    writeFileSync(file, JSON.stringify(result, null, 2));
    console.log(red(`   ✗ ${result.error}: ${result.message}`));
    (result.issues ?? []).forEach((issue) => console.log(red(`     - ${issue.path || "(root)"}: ${issue.message}`)));
  }
  console.log(dim(`   saved ${fileURLToRelative(file)}`));
}

console.log(`\n${passed}/${prompts.length} valid on the first attempt · this run ${usd(runCost)} · total ${usd(totalSpend())} of ${usd(BUDGET_USD)}\n`);

function fileURLToRelative(url: URL): string {
  return url.pathname.replace(/^.*\/server\//, "server/");
}
