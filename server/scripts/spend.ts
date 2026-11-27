// Local spend ledger for the Phase 4 budget. Every real LLM call made by the
// dev server or the smoke script is appended to server/.spend-log.jsonl
// (gitignored). Run `npm run spend` to see the total against the budget.

import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CallUsage } from "../src/llm/client";

/** Prepaid credits for all of Phase 4 (auto-reload off). */
export const BUDGET_USD = 5;

const LOG = new URL("../.spend-log.jsonl", import.meta.url);

export interface SpendEntry extends CallUsage {
  time: string;
  /** Where the call came from, e.g. "dev-server" or "smoke". */
  source: string;
  prompt: string;
  /** 1 for the first try, 2+ for retries with Zod feedback. */
  attempt?: number;
}

export function recordSpend(source: string, prompt: string, usage: CallUsage, attempt?: number): void {
  const entry: SpendEntry = { time: new Date().toISOString(), source, prompt: prompt.slice(0, 80), ...(attempt && { attempt }), ...usage };
  appendFileSync(LOG, JSON.stringify(entry) + "\n");
}

export function readSpend(): SpendEntry[] {
  if (!existsSync(LOG)) return [];
  return readFileSync(LOG, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as SpendEntry);
}

export function totalSpend(): number {
  return readSpend().reduce((sum, e) => sum + (e.costUsd ?? 0), 0);
}

export const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 4 : 2)}`;

// `npm run spend`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const entries = readSpend();
  console.log(`\nLLM spend (server/.spend-log.jsonl)\n`);
  for (const e of entries) {
    console.log(
      `  ${e.time.slice(0, 19).replace("T", " ")}  ${e.source.padEnd(10)} ${usd(e.costUsd ?? 0).padStart(8)}  ` +
        `in ${e.inputTokens} + cache w ${e.cacheWriteTokens} / r ${e.cacheReadTokens}, out ${e.outputTokens} (thinking ${e.thinkingTokens})` +
        `${e.attempt && e.attempt > 1 ? ` [retry ${e.attempt}]` : ""}  "${e.prompt}"`,
    );
  }
  const total = totalSpend();
  console.log(`\n  ${entries.length} call(s), total ${usd(total)} of ${usd(BUDGET_USD)} (${((total / BUDGET_USD) * 100).toFixed(1)}%), ${usd(BUDGET_USD - total)} left\n`);
}
