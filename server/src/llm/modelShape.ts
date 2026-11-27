// The model's output shape vs DashboardSchema.
//
// The schema the LLM is shown makes every optional string and boolean REQUIRED
// (see requireScalars in jsonSchema.ts): "" stands for "none", and spans are
// always given. An explicit value for every field is easier for the model to get
// right and for Zod to check than fields it may or may not leave out. These helpers translate
// between that shape and DashboardSchema, driven by DashboardSchema's own JSON
// Schema, so they can't drift from it:
//
//   normalizeModelOutput()  model → DashboardSchema input: "" on an optional
//                           field becomes a missing field; unknown keys are
//                           dropped. Never repairs: "" on a REQUIRED field stays
//                           and Zod rejects it.
//   toModelShape()          DashboardSchema input → model shape (for the prompt's
//                           example, and tests). Expects a valid dashboard.

import { SPAN_TWELFTHS, type CardSpan } from "@promptboard/shared";
import { allowsEmpty, zodJsonSchema } from "./jsonSchema";

type Node = Record<string, unknown>;

const ZOD_SCHEMA = zodJsonSchema();

const isObject = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);
const variantsOf = (schema: Node) => (schema.anyOf ?? schema.oneOf) as Node[] | undefined;

/** Does the value fit this union variant? (type, plus any const like `type: "kpi"`) */
function fits(value: unknown, schema: Node): boolean {
  switch (schema.type) {
    case "string":
      return typeof value === "string";
    case "number":
    case "integer":
      return typeof value === "number";
    case "boolean":
      return typeof value === "boolean";
    case "array":
      return Array.isArray(value);
    case "object":
      return (
        isObject(value) &&
        Object.entries((schema.properties as Record<string, Node>) ?? {}).every(
          ([key, prop]) => prop.const === undefined || value[key] === prop.const,
        )
      );
    default:
      return true;
  }
}

/** Model output → DashboardSchema input. Anything that doesn't fit is left for Zod to reject. */
export function normalizeModelOutput(value: unknown, schema: Node = ZOD_SCHEMA): unknown {
  const variants = variantsOf(schema);
  if (variants) {
    const match = variants.find((v) => fits(value, v));
    return match ? normalizeModelOutput(value, match) : value;
  }
  if (schema.type === "array" && Array.isArray(value)) {
    return value.map((item) => normalizeModelOutput(item, schema.items as Node));
  }
  if (schema.type === "object" && isObject(value)) {
    const props = (schema.properties as Record<string, Node>) ?? {};
    const required = new Set((schema.required as string[] | undefined) ?? []);
    const out: Node = {};
    for (const [key, child] of Object.entries(value)) {
      const prop = props[key];
      if (!prop) continue; // not in DashboardSchema
      if (child === "" && !required.has(key) && allowsEmpty(prop)) continue; // "" = none
      out[key] = normalizeModelOutput(child, prop);
    }
    return out;
  }
  return value;
}

/** DashboardSchema input → the model's shape: every field given, equal spans where none. */
export function toModelShape(dashboard: unknown): Node {
  const shaped = fill(dashboard, ZOD_SCHEMA) as { rows: { components: { span?: CardSpan }[] }[] };
  for (const row of shaped.rows) {
    const equal = equalSpan(row.components.length);
    for (const component of row.components) component.span ??= equal;
  }
  return shaped as unknown as Node;
}

function fill(value: unknown, schema: Node): unknown {
  const variants = variantsOf(schema);
  if (variants) {
    const match = variants.find((v) => fits(value, v));
    return match ? fill(value, match) : value;
  }
  if (schema.type === "array" && Array.isArray(value)) return value.map((item) => fill(item, schema.items as Node));
  if (schema.type === "object" && isObject(value)) {
    const out: Node = {};
    for (const [key, prop] of Object.entries((schema.properties as Record<string, Node>) ?? {})) {
      if (key in value) out[key] = fill(value[key], prop);
      else if (allowsEmpty(prop)) out[key] = "";
      else if (prop.type === "boolean") out[key] = prop.default ?? false;
      // optional objects stay out; span is filled per row by toModelShape
    }
    return out;
  }
  return value;
}

function equalSpan(count: number): CardSpan {
  const span = (Object.keys(SPAN_TWELFTHS) as CardSpan[]).find((s) => SPAN_TWELFTHS[s] * count === 12);
  if (!span) throw new Error(`no equal span for ${count} components`);
  return span;
}
