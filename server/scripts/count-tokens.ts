// Measures the input size of a generation request with the FREE token-counting
// endpoint (no generation, no cost), using the exact request body callModel sends.
// Run with: npm run count-tokens

import Anthropic from "@anthropic-ai/sdk";
import { existsSync } from "node:fs";
import { requestBody } from "../src/llm/client";
import { SYSTEM_PROMPT } from "../src/llm/prompt";
import { schemaDescription } from "../src/llm/jsonSchema";

const varsFile = new URL("../.dev.vars", import.meta.url);
if (existsSync(varsFile)) process.loadEnvFile(varsFile);
if (!process.env.ANTHROPIC_API_KEY) {
  console.log("ANTHROPIC_API_KEY is not set. Put it in server/.dev.vars (see .dev.vars.example).");
  process.exit(1);
}

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const prompt = "Dark analytics dashboard for an e-commerce store with revenue, orders, and a top-products table";
const body = requestBody([{ role: "user", content: prompt }]);

const { input_tokens } = await client.messages.countTokens({
  model: body.model,
  system: body.system,
  messages: body.messages,
  output_config: body.output_config,
});

console.log(`\nInput tokens for one generation request (${body.model}, free count): ${input_tokens.toLocaleString()}`);
console.log(`  system prompt: ${SYSTEM_PROMPT.length.toLocaleString()} chars; of which schema description ${schemaDescription().length.toLocaleString()} chars; user prompt: ${prompt.length} chars\n`);
