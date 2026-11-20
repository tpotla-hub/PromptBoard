// Bundles the plugin into the single files Figma loads (see manifest.json).
// Usage: node build.mjs [--watch]
import * as esbuild from "esbuild";
import { copyFile, mkdir } from "node:fs/promises";
import { watch } from "node:fs";

const isWatch = process.argv.includes("--watch");

await mkdir("dist", { recursive: true });

const copyUi = async () => {
  await copyFile("src/ui.html", "dist/ui.html");
  console.log("[ui] copied src/ui.html -> dist/ui.html");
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
