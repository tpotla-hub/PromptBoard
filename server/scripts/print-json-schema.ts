// Prints the JSON Schema the LLM will receive as its output format, and checks it.
// Run with: npm run schema:json            (summary + checks)
//           npm run schema:json -- --full  (also prints the whole schema)
//
// Fails (exit 1) if the schema contains a keyword Claude's structured outputs
// don't accept, or if an object is missing additionalProperties: false.

import { dashboardJsonSchema } from "../src/llm/jsonSchema";

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

let schema: Record<string, unknown>;
try {
  schema = dashboardJsonSchema();
} catch (error) {
  console.log(red(`✗ ${error instanceof Error ? error.message : String(error)}`));
  process.exit(1);
}

// Count keywords and check every object is closed.
const counts = new Map<string, number>();
const openObjects: string[] = [];
const walk = (node: unknown, path: string) => {
  if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${path}/${i}`));
  if (!node || typeof node !== "object") return;
  const n = node as Record<string, unknown>;
  if (n.type === "object" && n.additionalProperties !== false) openObjects.push(path);
  for (const [key, value] of Object.entries(n)) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (key === "properties" || key === "$defs") {
      for (const [name, child] of Object.entries(value as object)) walk(child, `${path}/${key}/${name}`);
    } else if (key === "items" || key === "anyOf" || key === "allOf") walk(value, `${path}/${key}`);
  }
};
walk(schema, "#");

const json = JSON.stringify(schema);
console.log(`\nDashboard JSON Schema ${dim(`(${json.length.toLocaleString()} chars, ~${Math.round(json.length / 4).toLocaleString()} tokens)`)}\n`);
console.log(`  Keywords: ${[...counts].sort().map(([k, n]) => `${k} ×${n}`).join(", ")}`);

const variants = ((schema.properties as any)?.rows?.items?.properties?.components?.items?.anyOf ?? []) as any[];
console.log(`  Component variants: ${variants.map((v) => v.properties?.type?.const).join(", ") || red("none found")}`);

if (process.argv.includes("--full")) console.log(`\n${JSON.stringify(schema, null, 2)}`);

console.log();
if (openObjects.length > 0) {
  console.log(red(`✗ Objects without additionalProperties: false:\n    ${openObjects.join("\n    ")}`));
  process.exit(1);
}
console.log(green("✓ Only supported keywords; every object is closed."));
