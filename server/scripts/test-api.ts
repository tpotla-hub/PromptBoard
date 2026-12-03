// API tests, in-process (no server, no network, no LLM calls, no cost).
// Every app here gets a FAKE model; the real callModel is never used.
// Run with: npm run test:api

import { DashboardSchema, DEFAULT_PRIMARY, formatIssues, MAX_PROMPT_CHARS, type ApiError, type GenerateResponse } from "@promptboard/shared";
import { examples } from "@promptboard/shared/examples";
import { createApp } from "../src/app";
import type { Env, RateLimiter } from "../src/config";
import type { CallModel, CallUsage, ModelResult } from "../src/llm/client";

const fixture = examples.find((e) => e.id === "saas-analytics")!.data;
const usage: CallUsage = { model: "fake", inputTokens: 0, cacheWriteTokens: 0, cacheReadTokens: 0, outputTokens: 0, thinkingTokens: 0, costUsd: 0, ms: 0 };
const fakeModel = (result: ModelResult): CallModel => async () => result;
/** A successful fake reply; the assistant turn is the text, as the real client would replay it. */
const reply = (text: string): ModelResult => ({ ok: true, text, assistant: { role: "assistant", content: text }, usage });
const validModel = fakeModel(reply(JSON.stringify(fixture)));
const app = createApp({ callModel: validModel });

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

let failures = 0;
async function check(name: string, fn: () => Promise<string | void>) {
  try {
    const note = await fn();
    console.log(`  ${green("✓")} ${name}${note ? dim(`  ${note}`) : ""}`);
  } catch (error) {
    failures++;
    console.log(`  ${red("✗")} ${name}\n    ${red(error instanceof Error ? error.message : String(error))}`);
  }
}
function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const post = (body: string, env: Env = {}, headers: Record<string, string> = {}, target = app) =>
  target.request("/api/generate", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body }, env);

async function expectError(res: Response, status: number, code: ApiError["error"]) {
  const json = (await res.json()) as ApiError;
  expect(res.status === status, `status ${res.status}, expected ${status}`);
  expect(json.error === code, `error "${json.error}", expected "${code}"`);
  expect(typeof json.message === "string" && json.message.length > 0, "missing message");
  return json;
}

console.log("\nAPI (in-process)\n");

await check("GET /api/health → 200 { ok: true }", async () => {
  const res = await app.request("/api/health");
  expect(res.status === 200, `status ${res.status}`);
  expect(((await res.json()) as { ok: boolean }).ok === true, "ok is not true");
});

await check("POST /api/generate → 200 with a valid dashboard", async () => {
  const res = await post(JSON.stringify({ prompt: "Dark analytics dashboard for a SaaS" }));
  expect(res.status === 200, `status ${res.status}`);
  const json = (await res.json()) as GenerateResponse;
  expect(DashboardSchema.safeParse(json.dashboard).success, "dashboard fails DashboardSchema");
  expect(json.attempts === 1, `attempts ${json.attempts}, expected 1`);
  return `"${json.dashboard.title}"`;
});

await check("theme + accent override the dashboard's own (accent → style.primary)", async () => {
  const res = await post(JSON.stringify({ prompt: "x", theme: "light", accent: "#0F766E" }));
  const { dashboard } = (await res.json()) as GenerateResponse;
  expect(dashboard.theme === "light", `theme ${dashboard.theme}`);
  expect(dashboard.style.primary === "#0F766E", `primary ${dashboard.style.primary}`);
  expect(dashboard.style.mood === "minimal", `mood ${dashboard.style.mood} (the rest of style is kept)`);
});

await check("prompt is trimmed; whitespace-only → 400 bad_request with issues", async () => {
  const json = await expectError(await post(JSON.stringify({ prompt: "   " })), 400, "bad_request");
  expect(json.issues?.[0]?.path === "prompt", `issues ${JSON.stringify(json.issues)}`);
  return json.issues![0].message;
});

await check(`prompt over ${MAX_PROMPT_CHARS} chars → 400`, async () => {
  const json = await expectError(await post(JSON.stringify({ prompt: "a".repeat(MAX_PROMPT_CHARS + 1) })), 400, "bad_request");
  return json.issues![0].message;
});

await check("missing prompt → 400", async () => {
  await expectError(await post(JSON.stringify({ theme: "dark" })), 400, "bad_request");
});

await check("bad theme / accent → 400 with both issues", async () => {
  const json = await expectError(await post(JSON.stringify({ prompt: "x", theme: "blue", accent: "red" })), 400, "bad_request");
  const paths = json.issues!.map((i) => i.path).sort().join(",");
  expect(paths === "accent,theme", `paths ${paths}`);
});

await check("body that isn't JSON → 400", async () => {
  await expectError(await post("not json"), 400, "bad_request");
});

await check("body over 8 KB → 413 payload_too_large", async () => {
  await expectError(await post(JSON.stringify({ prompt: "x", pad: "a".repeat(9000) })), 413, "payload_too_large");
});

await check("GENERATION_ENABLED=false → 503 generation_disabled", async () => {
  await expectError(await post(JSON.stringify({ prompt: "x" }), { GENERATION_ENABLED: "false" }), 503, "generation_disabled");
});

await check("unknown route → 404 not_found (JSON)", async () => {
  await expectError(await app.request("/api/nope"), 404, "not_found");
});

await check("GET /api/generate → 404 (POST only)", async () => {
  await expectError(await app.request("/api/generate"), 404, "not_found");
});

await check('CORS: Origin "null" (Figma plugin) is allowed by default', async () => {
  const res = await post(JSON.stringify({ prompt: "x" }), {}, { Origin: "null" });
  expect(res.headers.get("access-control-allow-origin") === "*", `ACAO ${res.headers.get("access-control-allow-origin")}`);
});

await check("CORS preflight → 204 with POST allowed", async () => {
  const res = await app.request("/api/generate", {
    method: "OPTIONS",
    headers: { Origin: "null", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "Content-Type" },
  });
  expect(res.status === 204, `status ${res.status}`);
  expect(res.headers.get("access-control-allow-methods")?.includes("POST"), "POST not allowed");
});

await check("CORS with an ALLOWED_ORIGINS list: listed origin echoed, others not", async () => {
  const env = { ALLOWED_ORIGINS: "null, https://promptboard.example" };
  const ok = await post(JSON.stringify({ prompt: "x" }), env, { Origin: "https://promptboard.example" });
  expect(ok.headers.get("access-control-allow-origin") === "https://promptboard.example", "listed origin not echoed");
  const other = await post(JSON.stringify({ prompt: "x" }), env, { Origin: "https://evil.example" });
  expect(!other.headers.get("access-control-allow-origin"), "unlisted origin was allowed");
});

console.log("\nModel outcomes (fake model)\n");

const withModel = (result: ModelResult) => createApp({ callModel: fakeModel(result) });

await check("output always fails the schema → 422 invalid_output after 3 attempts, with issues", async () => {
  const broken = { ...(structuredClone(fixture) as object), title: "x".repeat(60) };
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, withModel(reply(JSON.stringify(broken))));
  const json = await expectError(res, 422, "invalid_output");
  expect(json.attempts === 3, `attempts ${json.attempts}`);
  expect(json.issues?.some((i) => i.path === "title"), `issues ${JSON.stringify(json.issues)}`);
  return json.issues!.map((i) => `${i.path}: ${i.message}`).join("; ");
});

await check("output that's never JSON → 422 invalid_output after 3 attempts", async () => {
  const json = await expectError(await post(JSON.stringify({ prompt: "x" }), {}, {}, withModel(reply("{oops"))), 422, "invalid_output");
  expect(json.attempts === 3, `attempts ${json.attempts}`);
});

await check("output cut off (max_tokens) → 422 invalid_output", async () => {
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, withModel({ ok: false, reason: "max_tokens", message: "cut off", usage }));
  await expectError(res, 422, "invalid_output");
});

await check("refusal → 502 refused", async () => {
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, withModel({ ok: false, reason: "refused", message: "declined", usage }));
  await expectError(res, 502, "refused");
});

await check("API error → 502 model_error, message passed through", async () => {
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, withModel({ ok: false, reason: "api_error", message: "Couldn't reach the LLM." }));
  const json = await expectError(res, 502, "model_error");
  return json.message;
});

await check("real callModel without an API key → 502 model_error, no network call", async () => {
  const { callModel } = await import("../src/llm/client");
  const json = await expectError(await post(JSON.stringify({ prompt: "x" }), {}, {}, createApp({ callModel })), 502, "model_error");
  return json.message;
});

await check("caller's theme/accent still override the model's output", async () => {
  const res = await post(JSON.stringify({ prompt: "x", theme: "light", accent: "#0F766E" }));
  const { dashboard } = (await res.json()) as GenerateResponse;
  expect(dashboard.theme === "light" && dashboard.style.primary === "#0F766E", `${dashboard.theme} ${dashboard.style.primary}`);
});

console.log("\nRate limit (fake GENERATE_LIMITER binding)\n");

/** A fake Cloudflare rate limiter: `limit` calls per key, then refuses. Records each key. */
function fakeLimiter(limit: number) {
  const keys: string[] = [];
  const counts = new Map<string, number>();
  const limiter: RateLimiter = {
    async limit({ key }) {
      keys.push(key);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return { success: counts.get(key)! <= limit };
    },
  };
  return { limiter, keys };
}
const ip = (address: string) => ({ "CF-Connecting-IP": address });

await check("4 quick POSTs from one IP with limit 3 → 200, 200, 200, 429 rate_limited", async () => {
  const { limiter, keys } = fakeLimiter(3);
  const env: Env = { GENERATE_LIMITER: limiter };
  const statuses: number[] = [];
  for (let n = 0; n < 3; n++) statuses.push((await post(JSON.stringify({ prompt: "x" }), env, ip("203.0.113.7"))).status);
  const fourth = await post(JSON.stringify({ prompt: "x" }), env, ip("203.0.113.7"));
  statuses.push(fourth.status);
  await expectError(fourth, 429, "rate_limited");
  expect(statuses.join() === "200,200,200,429", `statuses ${statuses}`);
  expect(keys.every((k) => k === "203.0.113.7"), `keys ${keys}`);
  return statuses.join(", ");
});

await check("the limit is per IP: another IP still gets through", async () => {
  const { limiter } = fakeLimiter(1);
  const env: Env = { GENERATE_LIMITER: limiter };
  await post(JSON.stringify({ prompt: "x" }), env, ip("203.0.113.7"));
  await expectError(await post(JSON.stringify({ prompt: "x" }), env, ip("203.0.113.7")), 429, "rate_limited");
  const other = await post(JSON.stringify({ prompt: "x" }), env, ip("198.51.100.2"));
  expect(other.status === 200, `other IP: status ${other.status}`);
});

await check("429 still has CORS headers (the plugin can read the error)", async () => {
  const { limiter } = fakeLimiter(0);
  const res = await post(JSON.stringify({ prompt: "x" }), { GENERATE_LIMITER: limiter }, { ...ip("203.0.113.7"), Origin: "null" });
  await expectError(res, 429, "rate_limited");
  expect(res.headers.get("Access-Control-Allow-Origin") === "*", `ACAO ${res.headers.get("Access-Control-Allow-Origin")}`);
});

await check("rate limit runs first: counts bad requests and demo-mode requests too", async () => {
  const { limiter, keys } = fakeLimiter(0);
  await expectError(await post("not json", { GENERATE_LIMITER: limiter }, ip("203.0.113.7")), 429, "rate_limited");
  await expectError(await post(JSON.stringify({ prompt: "x" }), { GENERATE_LIMITER: limiter, GENERATION_ENABLED: "false" }, ip("203.0.113.7")), 429, "rate_limited");
  expect(keys.length === 2, `limiter called ${keys.length} times`);
});

await check("not limited: GET /api/health, OPTIONS preflight, and no binding (Node dev server)", async () => {
  const { limiter, keys } = fakeLimiter(0);
  const env: Env = { GENERATE_LIMITER: limiter };
  const health = await app.request("/api/health", {}, env);
  const preflight = await app.request("/api/generate", { method: "OPTIONS", headers: { Origin: "null", "Access-Control-Request-Method": "POST" } }, env);
  expect(health.status === 200, `health ${health.status}`);
  expect(preflight.status === 204, `preflight ${preflight.status}`);
  expect(keys.length === 0, `limiter called ${keys.length} times`);
  const unbound = await post(JSON.stringify({ prompt: "x" }), {}, ip("203.0.113.7"));
  expect(unbound.status === 200, `no binding: status ${unbound.status}`);
});

await check('no CF-Connecting-IP header → key "unknown"', async () => {
  const { limiter, keys } = fakeLimiter(5);
  await post(JSON.stringify({ prompt: "x" }), { GENERATE_LIMITER: limiter });
  expect(keys[0] === "unknown", `key ${keys[0]}`);
});

console.log("\nRetry loop (scripted fake model)\n");

const { generateDashboard } = await import("../src/generate");
const { CALL_TIMEOUT_MS, MAX_FEEDBACK_ISSUES, RETRY_DEADLINE_MS, TOTAL_BUDGET_MS } = await import("../src/config");
type Msg = { role: string; content: unknown };
/** A fake model that returns `script` in order (the last one repeats) and records each conversation it got. */
function scripted(...script: ModelResult[]) {
  const calls: Msg[][] = [];
  const model: CallModel = async (messages) => {
    calls.push(structuredClone(messages) as Msg[]);
    return script[Math.min(calls.length - 1, script.length - 1)];
  };
  return { model, calls };
}
const validText = JSON.stringify(fixture);
const tooLongTitle = JSON.stringify({ ...(structuredClone(fixture) as object), title: "x".repeat(60) });

await check("valid on attempt 1 → 1 call, attempts 1", async () => {
  const { model, calls } = scripted(reply(validText));
  const r = await generateDashboard("p", {}, model);
  expect(r.ok && r.attempts === 1 && calls.length === 1 && r.failed.length === 0, JSON.stringify({ ok: r.ok, attempts: r.attempts, calls: calls.length }));
});

await check("invalid then valid → attempts 2; retry continues the conversation with the issues", async () => {
  const { model, calls } = scripted(reply(tooLongTitle), reply(validText));
  const r = await generateDashboard("my prompt", {}, model);
  expect(r.ok && r.attempts === 2 && calls.length === 2, `ok ${r.ok}, attempts ${r.attempts}, calls ${calls.length}`);
  const second = calls[1];
  expect(second.length === 3, `${second.length} messages`);
  expect(second[0].role === "user" && second[0].content === "my prompt", "first turn isn't the prompt");
  expect(second[1].role === "assistant" && second[1].content === tooLongTitle, "assistant turn isn't the exact first reply");
  const feedback = String(second[2].content);
  expect(second[2].role === "user" && feedback.includes("- title: must be at most 40 characters"), feedback);
  expect(r.failed[0].kind === "schema" && r.failed[0].feedback === feedback, "failed attempt not recorded");
  return feedback.split("\n")[1];
});

await check("not JSON then valid → attempts 2, parse feedback", async () => {
  const { model, calls } = scripted(reply("Sure! Here it is: {"), reply(validText));
  const r = await generateDashboard("p", {}, model);
  expect(r.ok && r.attempts === 2, `ok ${r.ok}, attempts ${r.attempts}`);
  expect(String(calls[1][2].content).startsWith("Your reply was not a single JSON object."), String(calls[1][2].content));
  expect(r.failed[0].kind === "parse", r.failed[0].kind);
});

await check("invalid 3 times → 422 with the last attempt's issues, exactly 3 calls, usage for each", async () => {
  const lastBroken = JSON.stringify({ ...(structuredClone(fixture) as object), dateRange: "y".repeat(30) });
  const { model, calls } = scripted(reply(tooLongTitle), reply(tooLongTitle), reply(lastBroken));
  const r = await generateDashboard("p", {}, model);
  expect(!r.ok && r.error === "invalid_output" && r.attempts === 3 && calls.length === 3, `attempts ${r.attempts}, calls ${calls.length}`);
  expect(r.issues?.length === 1 && r.issues[0].path === "dateRange", JSON.stringify(r.issues));
  expect(r.usage.length === 3 && r.failed.length === 3 && r.failed[2].feedback === undefined, `usage ${r.usage.length}, failed ${r.failed.length}`);
  expect(calls[2].length === 5, `attempt 3 got ${calls[2].length} messages`);
});

await check("refused on attempt 2 → 502 refused, no 3rd call", async () => {
  const { model, calls } = scripted(reply(tooLongTitle), { ok: false, reason: "refused", message: "declined", usage });
  const r = await generateDashboard("p", {}, model);
  expect(!r.ok && r.error === "refused" && r.attempts === 2 && calls.length === 2, `error ${!r.ok && r.error}, calls ${calls.length}`);
});

for (const reason of ["api_error", "max_tokens"] as const) {
  await check(`${reason} → no retry`, async () => {
    const { model, calls } = scripted({ ok: false, reason, message: reason, usage }, reply(validText));
    const r = await generateDashboard("p", {}, model);
    expect(!r.ok && calls.length === 1, `calls ${calls.length}`);
  });
}

await check(`no new attempt after ${RETRY_DEADLINE_MS / 1000} s (injected clock)`, async () => {
  let t = 0;
  const { model, calls } = scripted(reply(tooLongTitle), reply(validText));
  const slow: CallModel = async (m, e) => {
    t += RETRY_DEADLINE_MS; // this attempt took the whole budget
    return model(m, e);
  };
  const r = await generateDashboard("p", {}, slow, { now: () => t });
  expect(!r.ok && r.error === "invalid_output" && calls.length === 1, `ok ${r.ok}, calls ${calls.length}`);
  expect(!r.ok && r.message.includes("No time left"), !r.ok ? r.message : "");
});

await check(`each call's timeout is min(${CALL_TIMEOUT_MS / 1000} s, time left of ${TOTAL_BUDGET_MS / 1000} s)`, async () => {
  let t = 0;
  const timeouts: (number | undefined)[] = [];
  const { model } = scripted(reply(tooLongTitle), reply(tooLongTitle), reply(validText));
  const timed: CallModel = async (m, e, o) => {
    timeouts.push(o?.timeoutMs);
    t += 20_000; // each attempt takes 20 s: starts at 0, 20 and 40 s (all before the 45 s deadline)
    return model(m, e, o);
  };
  const r = await generateDashboard("p", {}, timed, { now: () => t });
  const expected = [0, 20_000, 40_000].map((start) => Math.min(CALL_TIMEOUT_MS, TOTAL_BUDGET_MS - start));
  expect(r.ok && r.attempts === 3, `ok ${r.ok}, attempts ${r.attempts}`);
  expect(JSON.stringify(timeouts) === JSON.stringify(expected), `timeouts ${timeouts}, expected ${expected}`);
  return timeouts.map((ms) => `${ms! / 1000} s`).join(", ");
});

await check('"" on a required field reaches the feedback as "must not be empty"', async () => {
  const shaped = (await import("../src/llm/modelShape")).toModelShape(fixture) as Record<string, unknown>;
  shaped.title = "";
  const { model, calls } = scripted(reply(JSON.stringify(shaped)), reply(validText));
  await generateDashboard("p", {}, model);
  expect(String(calls[1][2].content).includes("- title: must not be empty"), String(calls[1][2].content));
});

await check(`feedback lists at most ${MAX_FEEDBACK_ISSUES} issues, then "…and N more"`, async () => {
  const { validationFeedback } = await import("../src/llm/feedback");
  const issues = Array.from({ length: MAX_FEEDBACK_ISSUES + 5 }, (_, i) => ({ path: `p${i}`, message: "bad" }));
  const text = validationFeedback(issues);
  expect(text.split("\n").filter((l) => l.startsWith("- p")).length === MAX_FEEDBACK_ISSUES, "wrong count");
  expect(text.includes("- …and 5 more"), text);
});

await check("POST /api/generate: invalid then valid → 200 with attempts 2", async () => {
  const { model } = scripted(reply(tooLongTitle), reply(validText));
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, createApp({ callModel: model }));
  expect(res.status === 200, `status ${res.status}`);
  const json = (await res.json()) as GenerateResponse;
  expect(json.attempts === 2, `attempts ${json.attempts}`);
});

await check("dev --fake=retry: EVERY request starts with the canned broken attempt (3 requests in a row)", async () => {
  const { brokenReply, cannedFirst } = await import("./fakes");
  const { model: real, calls } = scripted(reply(validText)); // stands in for the real LLM
  const fakeApp = createApp({ callModel: cannedFirst(brokenReply().text, real) }); // created once, like dev.ts
  for (const n of [1, 2, 3]) {
    const res = await post(JSON.stringify({ prompt: `request ${n}` }), {}, {}, fakeApp);
    const json = (await res.json()) as GenerateResponse;
    expect(res.status === 200 && json.attempts === 2, `request ${n}: status ${res.status}, attempts ${json.attempts}`);
    const last = calls[calls.length - 1];
    expect(calls.length === n && last.length === 3 && last[0].content === `request ${n}`, `request ${n}: real model got ${calls.length} call(s), ${last.length} messages`);
    expect(String(last[2].content).includes("- title: must be at most 40 characters"), `request ${n}: no retry feedback`);
  }
  return "attempts 2, 2, 2";
});

console.log("\nModel output shape (normalize before Zod)\n");

const { dashboardJsonSchema, schemaDescription } = await import("../src/llm/jsonSchema");
const { SYSTEM_PROMPT } = await import("../src/llm/prompt");
const { stripJsonFence } = await import("../src/generate");
const { normalizeModelOutput, toModelShape } = await import("../src/llm/modelShape");
const modelSchema = dashboardJsonSchema();
// Every valid dashboard the picker offers: single examples and each variant of a
// multi-dashboard preview (review boards like the palette have no dashboard).
const validExamples = examples
  .filter((e) => !e.invalid)
  .flatMap((e) =>
    e.variants ? e.variants.map((data, i) => ({ id: `${e.id} [${i + 1}]`, data })) : e.data !== undefined ? [{ id: e.id, data: e.data }] : [],
  );
type Obj = Record<string, any>;
const clone = <T>(v: T): T => structuredClone(v);
const sorted = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)])) : v;
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const withoutSpans = (d: Obj) => ({ ...d, rows: d.rows.map((r: Obj) => ({ components: r.components.map(({ span, ...c }: Obj) => c) })) });
/** Drops booleans equal to what a missing one means (false; upIsGood defaults to true). */
const withoutImpliedBooleans = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(withoutImpliedBooleans) : v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== false && !(k === "upIsGood" && x === true)).map(([k, x]) => [k, withoutImpliedBooleans(x)]))
    : v;
const emptyStrings = (v: unknown, path = ""): string[] =>
  v === "" ? [path] : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => emptyStrings(x, `${path}.${k}`)) : [];

/** Problems with a value against the model's JSON Schema: missing required, extra keys, wrong types. */
function conforms(value: unknown, schema: Obj, path = "#"): string[] {
  if (schema.anyOf) {
    const results = (schema.anyOf as Obj[]).map((v) => conforms(value, v, path));
    return results.find((r) => r.length === 0) ?? results.reduce((a, b) => (a.length <= b.length ? a : b));
  }
  if (schema.const !== undefined) return value === schema.const ? [] : [`${path}: expected ${JSON.stringify(schema.const)}`];
  const t = schema.type;
  if (t === "string" || t === "boolean") return typeof value === t ? [] : [`${path}: expected ${t}`];
  if (t === "number" || t === "integer") return typeof value === "number" ? [] : [`${path}: expected number`];
  if (t === "array") return Array.isArray(value) ? value.flatMap((x, i) => conforms(x, schema.items, `${path}[${i}]`)) : [`${path}: expected array`];
  if (t === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return [`${path}: expected object`];
    const v = value as Obj;
    return [
      ...(schema.required as string[]).filter((k) => !(k in v)).map((k) => `${path}.${k}: missing`),
      ...Object.keys(v).filter((k) => !(k in schema.properties)).map((k) => `${path}.${k}: not in schema`),
      ...Object.entries(v).flatMap(([k, x]) => (schema.properties[k] ? conforms(x, schema.properties[k], `${path}.${k}`) : [])),
    ];
  }
  return [];
}

await check("system prompt contains the schema description and the example in model shape", async () => {
  expect(SYSTEM_PROMPT.includes(schemaDescription()), "schema description missing");
  expect(SYSTEM_PROMPT.includes(JSON.stringify(toModelShape(fixture))), "model-shaped example missing");
  return `${SYSTEM_PROMPT.length.toLocaleString()} chars`;
});

for (const ex of validExamples) {
  await check(`${ex.id}: model shape fits the model schema; normalized, it's the same dashboard`, async () => {
    const shaped = toModelShape(ex.data);
    const problems = conforms(shaped, modelSchema);
    expect(problems.length === 0, problems.slice(0, 3).join("; "));
    const back = normalizeModelOutput(shaped) as Obj;
    expect(DashboardSchema.safeParse(back).success, "normalized output fails DashboardSchema");
    const essence = (d: Obj) => withoutImpliedBooleans(withoutSpans(d));
    expect(same(essence(back), essence(ex.data as Obj)), "differs from the original (besides spans and implied booleans)");
    expect(emptyStrings(back).length === 0, `"" left at ${emptyStrings(back).join(", ")}`);
  });
}

const shapedFixture = () => toModelShape(fixture) as Obj;

await check('"" on optional fields becomes a missing field (style.primary "" → default "blue")', async () => {
  const d = shapedFixture();
  d.subtitle = "";
  d.style.primary = "";
  d.style.secondary = "";
  d.sidebar.navItems[0].icon = "";
  const kpi = d.rows[0].components[0];
  kpi.trend.comparison = "";
  const out = normalizeModelOutput(d) as Obj;
  expect(!("subtitle" in out) && !("primary" in out.style) && !("secondary" in out.style), `subtitle/primary/secondary still present`);
  expect(!("icon" in out.sidebar.navItems[0]), "icon still present");
  expect(!("comparison" in out.rows[0].components[0].trend), "comparison still present");
  const parsed = DashboardSchema.parse(out);
  expect(parsed.style.primary === DEFAULT_PRIMARY, `primary ${parsed.style.primary}`);
});

await check('"" on a required field is kept, and Zod rejects it (no repair)', async () => {
  const d = shapedFixture();
  d.title = "";
  d.rows[0].components[0].label = "";
  const out = normalizeModelOutput(d) as Obj;
  expect(out.title === "" && out.rows[0].components[0].label === "", "required \"\" was removed");
  const result = DashboardSchema.safeParse(out);
  expect(!result.success, "passed validation");
  const paths = formatIssues(result.error).map((i) => i.path);
  expect(paths.includes("title") && paths.includes("rows[0].components[0].label"), `issues at ${paths.join(", ")}`);
  return paths.join(", ");
});

await check("table cells: status objects and strings survive; \"\" in a cell is rejected", async () => {
  const d = toModelShape(examples.find((e) => e.id === "test-cases")!.data) as Obj;
  const table = d.rows.flatMap((r: Obj) => r.components).find((c: Obj) => c.type === "dataTable" && c.rows.length > 0 && c.columns.some((col: Obj) => col.type === "status"));
  expect(table, "no table with a status column in test-cases");
  const out = normalizeModelOutput(clone(d)) as Obj;
  expect(same(out, normalizeModelOutput(d)) && DashboardSchema.safeParse(out).success, "valid table changed or failed");
  table.rows[0].cells[0] = "";
  expect(!DashboardSchema.safeParse(normalizeModelOutput(d)).success, "empty cell passed validation");
});

await check("false booleans are kept (active, viewAll, upIsGood)", async () => {
  const out = normalizeModelOutput(shapedFixture()) as Obj;
  expect(out.sidebar.navItems.some((n: Obj) => n.active === false), "no active: false left");
  const kpis = out.rows[0].components as Obj[];
  expect(kpis.some((k) => k.trend?.upIsGood === false), "upIsGood: false lost");
});

await check("keys DashboardSchema doesn't know are dropped (root and nested)", async () => {
  const d = shapedFixture();
  d.extra = 1;
  d.rows[0].components[0].note = "x";
  d.rows[0].components[0].trend.color = "red";
  const out = normalizeModelOutput(d) as Obj;
  const kpi = out.rows[0].components[0];
  expect(!("extra" in out) && !("note" in kpi) && !("color" in kpi.trend), JSON.stringify(Object.keys(kpi)));
});

await check("POST /api/generate with model-shaped output → 200, plain DashboardSchema (no \"\")", async () => {
  const d = shapedFixture();
  d.dateRange = "";
  const shapedApp = createApp({ callModel: fakeModel(reply(JSON.stringify(d))) });
  const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, shapedApp);
  expect(res.status === 200, `status ${res.status}`);
  const { dashboard } = (await res.json()) as GenerateResponse;
  expect(emptyStrings(dashboard).length === 0, `"" at ${emptyStrings(dashboard).join(", ")}`);
  expect(!("dateRange" in dashboard), "dateRange still present");
});

console.log("\nParsing the model's text (no API-enforced format)\n");

const fixtureText = JSON.stringify(toModelShape(fixture));
const appFor = (text: string) => createApp({ callModel: fakeModel(reply(text)) });

for (const [name, text] of [
  ["```json fence", "```json\n" + fixtureText + "\n```"],
  ["``` fence (no language)", "```\n" + fixtureText + "\n```"],
  ["surrounding whitespace", "\n  " + fixtureText + "  \n"],
] as const) {
  await check(`${name} → parsed, 200`, async () => {
    const res = await post(JSON.stringify({ prompt: "x" }), {}, {}, appFor(text));
    expect(res.status === 200, `status ${res.status}`);
  });
}

for (const [name, text] of [
  ["prose before the JSON", "Here is your dashboard:\n" + fixtureText],
  ["prose after a fence", "```json\n" + fixtureText + "\n```\nHope this helps!"],
  ["two JSON objects", fixtureText + "\n" + fixtureText],
  ["truncated JSON", fixtureText.slice(0, -20)],
] as const) {
  await check(`${name} → 422 invalid_output (not repaired)`, async () => {
    await expectError(await post(JSON.stringify({ prompt: "x" }), {}, {}, appFor(text)), 422, "invalid_output");
  });
}

await check("stripJsonFence only removes a fence wrapping the whole text", async () => {
  expect(stripJsonFence("```json\n{}\n```") === "{}", "fence not removed");
  expect(stripJsonFence('{"a":"```"}') === '{"a":"```"}', "changed text without a fence");
});

console.log();
if (failures > 0) {
  console.log(red(`${failures} test(s) failed.`));
  process.exit(1);
}
console.log(green("All API tests passed."));
