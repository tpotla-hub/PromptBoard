// Bundles the plugin into the single files Figma loads (see manifest.json).
// Usage: node build.mjs [--watch]
//        PROMPTBOARD_API_URL=https://… node build.mjs   (backend URL; default: local dev server)
import * as esbuild from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { watch } from "node:fs";

const isWatch = process.argv.includes("--watch");

// Backend the UI calls. Chosen at build time so no URL is hard-coded in source.
// Its host must be listed in manifest.json networkAccess (devAllowedDomains for localhost).
const apiUrl = (process.env.PROMPTBOARD_API_URL ?? "http://localhost:8787").replace(/\/$/, "");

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
}
