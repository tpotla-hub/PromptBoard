// Prints the schema description the LLM sees in its system prompt, and checks it.
// Run with: npm run schema:json            (description + checks)
//           npm run schema:json -- --json  (also prints the model's JSON Schema)
//
// Fails (exit 1) if the schema contains a keyword the description can't render
// (so a rule would silently go missing from the prompt), or if a component type
// is missing from the description.

import { componentSchemas } from "@promptboard/shared";
import { dashboardJsonSchema, schemaDescription } from "../src/llm/jsonSchema";

const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;
const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;

let schema: Record<string, unknown>;
let description: string;
try {
  schema = dashboardJsonSchema();
  description = schemaDescription(schema);
} catch (error) {
  console.log(red(`✗ ${error instanceof Error ? error.message : String(error)}`));
  process.exit(1);
}

console.log(`\n${description}\n`);
if (process.argv.includes("--json")) console.log(`${JSON.stringify(schema, null, 2)}\n`);

const types = componentSchemas.map((s) => s.shape.type.value);
const missing = types.filter((t) => !description.includes(`type: "${t}"`));
console.log(dim(`Schema description: ${description.length.toLocaleString()} chars (~${Math.round(description.length / 4).toLocaleString()} tokens)`));
console.log(dim(`Component types: ${types.join(", ")}`));
console.log();
if (missing.length > 0) {
  console.log(red(`✗ Component types missing from the description: ${missing.join(", ")}`));
  process.exit(1);
}
console.log(green("✓ Every keyword is rendered; every component type is described."));
