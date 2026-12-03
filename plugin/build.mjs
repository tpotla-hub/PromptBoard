// Bundles the plugin into the single files Figma loads (see manifest.json).
// Usage: node build.mjs [--watch]
//        PROMPTBOARD_API_URL=https://… node build.mjs --prod   (npm run build:prod)
//
// Every non-watch build fails if dist/ contains "sk-ant" (an Anthropic key prefix).
// --prod requires PROMPTBOARD_API_URL: an https URL whose host is in manifest.json
// networkAccess.allowedDomains (any non-localhost URL is checked the same way).
import * as esbuild from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { watch } from "node:fs";
import { assertNoSecrets } from "../scripts/check-no-secrets.mjs";

const isWatch = process.argv.includes("--watch");
const isProd = process.argv.includes("--prod");

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

// Backend the UI calls. Chosen at build time so no URL is hard-coded in source.
// Its host must be listed in manifest.json networkAccess (devAllowedDomains for localhost).
if (isProd && !process.env.PROMPTBOARD_API_URL?.trim()) {
  fail(
    "build:prod needs the deployed server's URL:\n" +
      "  PROMPTBOARD_API_URL=https://promptboard-api.<subdomain>.workers.dev npm run build:prod\n" +
      "(Not deployed yet? Use npm run build for the local dev server.)",
  );
}
const apiUrl = (process.env.PROMPTBOARD_API_URL?.trim() || "http://localhost:8787").replace(/\/$/, "");
await checkApiUrl(apiUrl);

/** A non-local API URL must be https and allowed by manifest.json, or Figma blocks every request. */
async function checkApiUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    fail(`PROMPTBOARD_API_URL isn't a valid URL: "${url}"`);
  }
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (isProd && local) fail(`build:prod can't use a local URL (${url}). Use npm run build for local dev.`);
  if (local) return;
  if (parsed.protocol !== "https:") fail(`PROMPTBOARD_API_URL must use https: "${url}"`);

  const manifest = JSON.parse(await readFile("manifest.json", "utf8"));
  const allowed = manifest.networkAccess?.allowedDomains ?? [];
  const matches = (entry) => {
    const bare = entry.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (bare.startsWith("*.")) return parsed.hostname.endsWith(bare.slice(1));
    return entry.replace(/\/$/, "") === parsed.origin || bare === parsed.host;
  };
  if (!allowed.some(matches)) {
    fail(
      `${parsed.origin} isn't in plugin/manifest.json networkAccess.allowedDomains ` +
        `(now ${JSON.stringify(allowed)}), so Figma would block every request.\n` +
        `Add "${parsed.origin}" there (replacing "none"); keep localhost in devAllowedDomains.`,
    );
  }
}

await mkdir("dist", { recursive: true });

const copyUi = async () => {
  const html = await readFile("src/ui.html", "utf8");
  if (!html.includes("__API_URL__")) throw new Error("src/ui.html is missing the __API_URL__ placeholder");
  await writeFile("dist/ui.html", html.replaceAll("__API_URL__", apiUrl));
  console.log(`[ui] src/ui.html -> dist/ui.html (API: ${apiUrl})`);
};

const options = {
  entryPoints: ["src/code.ts"],
  outfile: "dist/code.js",
  bundle: true, // pulls in imports (e.g. @promptboard/shared) so Figma gets one file
  target: "es2017", // conservative target for Figma's plugin sandbox
  format: "iife",
  logLevel: "info",
};

if (isWatch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  await copyUi();
  watch("src/ui.html", () => copyUi().catch(console.error));
  console.log("Watching for changes...");
} else {
  await esbuild.build(options);
  await copyUi();
  try {
    const scanned = await assertNoSecrets("dist");
    console.log(`[secrets] no "sk-ant-…" key in ${scanned} file(s) under plugin/dist`);
  } catch (error) {
    fail(error.message);
  }
  if (isProd) console.log(`[prod] built for ${apiUrl}`);
}
