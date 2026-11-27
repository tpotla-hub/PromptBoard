// DashboardSchema → the schema the LLM is shown in its system prompt.
//
// The model gets NO API-enforced output format: structured outputs rejected our
// schema ("compiled grammar is too large"; see CLAUDE.md, Phase 4 decisions).
// Instead, the system prompt describes the schema in compact TypeScript-like
// notation (schemaDescription()), and Zod checks shape and limits afterwards.
//
// Pipeline: Zod → JSON Schema (zodJsonSchema) → sanitize (length, count, range
// and pattern keywords become description text) → requireScalars (the "every
// field present" model shape) → schemaDescription.
//
// The result may only contain RENDERED_KEYWORDS; dashboardJsonSchema() throws
// otherwise, so a schema change can't silently drop a rule from the description.

import { DashboardSchema } from "@promptboard/shared";
import * as z from "zod";

type Node = Record<string, unknown>;

/** Keywords schemaDescription() knows how to render. */
export const RENDERED_KEYWORDS = new Set(["type", "properties", "required", "items", "enum", "const", "anyOf", "description"]);

/** DashboardSchema's own JSON Schema (input side: defaults make fields optional). */
export function zodJsonSchema(): Node {
  return z.toJSONSchema(DashboardSchema, { io: "input" }) as Node;
}

/** The model's output shape as JSON Schema: sanitized, every scalar required. */
export function dashboardJsonSchema(): Node {
  const schema = requireScalars(sanitize(zodJsonSchema()));
  const unsupported = findUnsupported(schema);
  if (unsupported.length > 0) {
    throw new Error(`JSON Schema has keywords the prompt description can't render: ${unsupported.join(", ")}`);
  }
  return schema;
}

/** Recursively converts one schema node to the rendered subset; limits become description text. */
export function sanitize(node: Node): Node {
  const out: Node = {};
  const notes: string[] = [];

  for (const [key, value] of Object.entries(node)) {
    switch (key) {
      case "$schema":
      case "additionalProperties":
        break; // meta / not part of the description
      case "oneOf":
      case "anyOf":
        out.anyOf = (value as Node[]).map(sanitize); // same meaning here: exactly one variant matches by `type`
        break;
      case "items":
        out.items = sanitize(value as Node);
        break;
      case "properties":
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

  if (notes.length > 0) {
    const base = typeof out.description === "string" ? out.description.replace(/\.?$/, ". ") : "";
    out.description = `${base}${capitalise(notes.join(", "))}.`;
  }
  return out;
}

/**
 * An optional property the model must always give: strings (incl. enums like
 * span) and booleans. Optional objects (trend, user) stay optional.
 * normalizeModelOutput() undoes this before Zod validates.
 */
export function isRequiredForModel(prop: Node): boolean {
  return prop.type === "string" || prop.type === "boolean";
}

/** A required-for-model string where "" stands for "none" (not an enum). */
export function allowsEmpty(prop: Node): boolean {
  return prop.type === "string" && !Array.isArray(prop.enum);
}

/** Makes optional scalars required; free-text ones accept "" for "none". */
export function requireScalars(node: Node): Node {
  const out: Node = { ...node };
  if (Array.isArray(node.anyOf)) out.anyOf = (node.anyOf as Node[]).map(requireScalars);
  if (node.items) out.items = requireScalars(node.items as Node);
  if (node.properties) {
    const required = new Set((node.required as string[] | undefined) ?? []);
    const props: Node = {};
    for (const [name, prop] of Object.entries(node.properties as Record<string, Node>)) {
      let child = requireScalars(prop);
      if (!required.has(name) && isRequiredForModel(prop)) {
        required.add(name);
        if (allowsEmpty(prop)) {
          const base = typeof child.description === "string" ? `${child.description} ` : "";
          child = { ...child, description: `${base}Use "" to leave it out.` };
        }
      }
      props[name] = child;
    }
    out.properties = props;
    out.required = Object.keys(props).filter((name) => required.has(name)); // keep property order
  }
  return out;
}

/**
 * The model schema as compact TypeScript-like notation for the system prompt.
 * `key?:` marks the only optional fields; rules are `//` comments.
 */
export function schemaDescription(schema: Node = dashboardJsonSchema()): string {
  return `type Dashboard = ${renderType(schema, "")}`;
}

function renderType(node: Node, indent: string): string {
  if (node.const !== undefined) return JSON.stringify(node.const);
  if (Array.isArray(node.enum)) return (node.enum as unknown[]).map((v) => JSON.stringify(v)).join(" | ");
  if (Array.isArray(node.anyOf)) {
    const variants = node.anyOf as Node[];
    if (variants.every((v) => v.type !== "object")) return variants.map((v) => renderType(v, indent)).join(" | ");
    const variant = (v: Node) => {
      const note = v.type !== "object" && typeof v.description === "string" ? ` /* ${v.description} */` : "";
      return `${indent}  | ${renderType(v, `${indent}  `)}${note}`;
    };
    return `(\n${variants.map(variant).join("\n")}\n${indent})`;
  }
  switch (node.type) {
    case "string":
    case "number":
    case "boolean":
      return node.type;
    case "integer":
      return "number";
    case "array": {
      const item = renderType(node.items as Node, indent);
      return /^[\w"]+$/.test(item) ? `${item}[]` : `Array<${item}>`;
    }
    case "object": {
      const required = new Set((node.required as string[] | undefined) ?? []);
      const lines = Object.entries((node.properties as Record<string, Node>) ?? {}).map(([name, prop]) => {
        const comment = typeof prop.description === "string" ? ` // ${prop.description}` : "";
        return `${indent}  ${name}${required.has(name) ? "" : "?"}: ${renderType(prop, `${indent}  `)};${comment}`;
      });
      return `{\n${lines.join("\n")}\n${indent}}`;
    }
    default:
      throw new Error(`can't render schema node: ${JSON.stringify(node).slice(0, 80)}`);
  }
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

/** Every keyword in the tree that isn't in RENDERED_KEYWORDS, as "path: keyword". */
export function findUnsupported(node: unknown, path = "#"): string[] {
  if (Array.isArray(node)) return node.flatMap((n, i) => findUnsupported(n, `${path}/${i}`));
  if (!node || typeof node !== "object") return [];
  const found: string[] = [];
  for (const [key, value] of Object.entries(node as Node)) {
    if (!RENDERED_KEYWORDS.has(key)) found.push(`${path}: ${key}`);
    if (key === "properties") {
      for (const [name, child] of Object.entries(value as Node)) found.push(...findUnsupported(child, `${path}/${key}/${name}`));
    } else if (key === "items" || key === "anyOf") {
      found.push(...findUnsupported(value, `${path}/${key}`));
    }
  }
  return found;
}
