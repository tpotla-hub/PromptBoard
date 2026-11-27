// API tests, in-process (no server, no network, no LLM calls, no cost).
// Run with: npm run test:api

import { DashboardSchema, MAX_PROMPT_CHARS, type ApiError, type GenerateResponse } from "@promptboard/shared";
import { app } from "../src/app";
import type { Env } from "../src/config";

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

const post = (body: string, env: Env = {}, headers: Record<string, string> = {}) =>
  app.request("/api/generate", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body }, env);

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
  expect(json.attempts === 0, `attempts ${json.attempts}, expected 0 (fixture)`);
  return `"${json.dashboard.title}"`;
});

await check("theme + accent override the dashboard's own", async () => {
  const res = await post(JSON.stringify({ prompt: "x", theme: "light", accent: "#0F766E" }));
  const { dashboard } = (await res.json()) as GenerateResponse;
  expect(dashboard.theme === "light", `theme ${dashboard.theme}`);
  expect(dashboard.accent === "#0F766E", `accent ${dashboard.accent}`);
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

console.log();
if (failures > 0) {
  console.log(red(`${failures} test(s) failed.`));
  process.exit(1);
}
console.log(green("All API tests passed."));
