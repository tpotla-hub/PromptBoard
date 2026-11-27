// DashboardSchema → the JSON Schema sent to the LLM as its structured-output
// format (output_config.format).
//
// Claude's structured outputs guarantee the SHAPE of the JSON (types, required
// fields, enums, the component union), but don't accept length, count, range
// or pattern keywords. Those are stripped here and written into the field's
// description instead, so the model still sees them as guidance. Zod enforces
// them for real after generation (and on retry, its messages go back to the AI).
//
// The result must contain only SUPPORTED_KEYWORDS; dashboardJsonSchema() throws
// otherwise, so a schema change can't silently send something the API rejects.

import { DashboardSchema } from "@promptboard/shared";
import * as z from "zod";

type Node = Record<string, unknown>;

/** Keywords Claude's structured outputs accept (plus `format`, unused by our schema). */
export const SUPPORTED_KEYWORDS = new Set([
  "type",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "enum",
  "const",
  "anyOf",
  "allOf",
  "$ref",
  "$defs",
  "description",
]);

/** The sanitized JSON Schema for one dashboard (the AI's output format). */
export function dashboardJsonSchema(): Node {
  // io: "input": the AI writes input (optional fields may be left out; defaults
  // are applied when Zod parses it).
  const raw = z.toJSONSchema(DashboardSchema, { io: "input" }) as Node;
  const schema = sanitize(raw);
  const unsupported = findUnsupported(schema);
  if (unsupported.length > 0) {
    throw new Error(`JSON Schema has unsupported keywords: ${unsupported.join(", ")}`);
  }
  return schema;
}

/** Recursively converts one schema node to the supported subset. */
export function sanitize(node: Node): Node {
  const out: Node = {};
  const notes: string[] = [];

  for (const [key, value] of Object.entries(node)) {
    switch (key) {
      case "$schema":
        break; // meta, not part of the shape
      case "oneOf":
        out.anyOf = (value as Node[]).map(sanitize); // same meaning here: exactly one variant matches by `type`
        break;
      case "anyOf":
      case "allOf":
        out[key] = (value as Node[]).map(sanitize);
        break;
      case "items":
        out.items = sanitize(value as Node);
        break;
      case "properties":
      case "$defs":
        out[key] = Object.fromEntries(Object.entries(value as Node).map(([k, v]) => [k, sanitize(v as Node)]));
        break;
      case "minLength":
        if ((value as number) > 1) notes.push(`at least ${value} characters`);
        break; // minLength 1 ("not empty") is implied
      case "maxLength":
        notes.push(`max ${value} characters`);
        break;
      case "minItems":
      case "maxItems":
        break; // combined into one note below
      case "minimum":
        notes.push(`at least ${value}`);
        break;
      case "maximum":
        notes.push(`at most ${value}`);
        break;
      case "pattern":
        notes.push(`must match ${value}`);
        break;
      case "default":
        notes.push(`default ${JSON.stringify(value)}`);
        break;
      default:
        out[key] = value;
    }
  }

  const itemsNote = countNote(node.minItems as number | undefined, node.maxItems as number | undefined);
  if (itemsNote) notes.push(itemsNote);

  if (out.type === "object") out.additionalProperties = false; // required on every object
  if (notes.length > 0) {
    const base = typeof out.description === "string" ? out.description.replace(/\.?$/, ". ") : "";
    out.description = `${base}${capitalise(notes.join(", "))}.`;
  }
  return out;
}

function countNote(min?: number, max?: number): string | undefined {
  if (min !== undefined && max !== undefined) return min === max ? `exactly ${min} items` : `${min}–${max} items`;
  if (max !== undefined) return `at most ${max} items`;
  if (min !== undefined && min > 0) return `at least ${min} items`;
  return undefined;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Every keyword in the tree that isn't in SUPPORTED_KEYWORDS, as "path: keyword". */
export function findUnsupported(node: unknown, path = "#"): string[] {
  if (Array.isArray(node)) return node.flatMap((n, i) => findUnsupported(n, `${path}/${i}`));
  if (!node || typeof node !== "object") return [];
  const found: string[] = [];
  for (const [key, value] of Object.entries(node as Node)) {
    if (!SUPPORTED_KEYWORDS.has(key)) found.push(`${path}: ${key}`);
    if (key === "properties" || key === "$defs") {
      for (const [name, child] of Object.entries(value as Node)) found.push(...findUnsupported(child, `${path}/${key}/${name}`));
    } else if (key === "items" || key === "anyOf" || key === "allOf") {
      found.push(...findUnsupported(value, `${path}/${key}`));
    }
  }
  return found;
}
