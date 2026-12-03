// Fails if any file under a directory contains an Anthropic API key: "sk-ant-"
// followed by 20+ key characters (real keys are "sk-ant-api03-" + ~95 more).
// Used by plugin/build.mjs (every build) and server deploy:check (the Worker
// bundle). Never prints the match itself, only where it is.
//
// Why not the bare "sk-ant": the Anthropic SDK has a doc comment "Format:
// `sk-ant-req-...`", which reaches the Worker's source map, so a bare check could
// never pass. That text has 3 characters before "...", so it doesn't match.
//
// Usage: node scripts/check-no-secrets.mjs <dir> [<dir> …]
// Or:    import { assertNoSecrets } from "../scripts/check-no-secrets.mjs";

import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const NEEDLE = "sk-ant";
const KEY = /sk-ant-[A-Za-z0-9_-]{20,}/g;

async function* files(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

/** Throws (listing file + byte offset, never the text) if any file under `dir` contains a key-shaped "sk-ant-…". */
export async function assertNoSecrets(dir) {
  const hits = [];
  let scanned = 0;
  for await (const path of files(dir)) {
    scanned++;
    const text = (await readFile(path)).toString("latin1"); // 1 char per byte: index = byte offset
    for (const match of text.matchAll(KEY)) hits.push(`${relative(process.cwd(), path)} at byte ${match.index}`);
  }
  if (hits.length > 0) {
    throw new Error(
      `An Anthropic API key ("${NEEDLE}-…") found in ${dir}. API keys must never ship in a bundle:\n  ` +
        hits.join("\n  "),
    );
  }
  return scanned;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dirs = process.argv.slice(2);
  if (dirs.length === 0) {
    console.error("Usage: node scripts/check-no-secrets.mjs <dir> [<dir> …]");
    process.exit(2);
  }
  try {
    for (const dir of dirs) {
      const scanned = await assertNoSecrets(dir);
      console.log(`[secrets] no "${NEEDLE}-…" key in ${scanned} file(s) under ${relative(process.cwd(), dir) || "."}`);
    }
  } catch (error) {
    console.error(`[secrets] ${error.message}`);
    process.exit(1);
  }
}
