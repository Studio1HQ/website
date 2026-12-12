#!/usr/bin/env node
// Check a proposal outline against references/proposal-outline.schema.json before delivery.
// The PowerPoint is built from it outside the sandbox, so a field that does not fit is caught here.
// Usage: node check-outline.mjs deck/outline.json
// Exit 0: fits. Exit 1: one line per problem, naming the field. Exit 2: the check could not run.
// It reads the schema itself, so the two never drift; it understands the subset the schema uses
// (type, required, properties, additionalProperties, items, min/maxItems, min/maxLength, enum,
// pattern, minimum, maximum).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, "..", "references", "proposal-outline.schema.json");

function typeOf(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (Number.isInteger(value)) return "integer";
  return typeof value;
}

function matchesType(value, type) {
  const types = Array.isArray(type) ? type : [type];
  const actual = typeOf(value);
  return types.some((t) => t === actual || (t === "number" && actual === "integer"));
}

function check(value, schema, path, problems) {
  if (schema.type !== undefined && !matchesType(value, schema.type)) {
    const want = Array.isArray(schema.type) ? schema.type.join(" or ") : schema.type;
    problems.push(`${path}: should be ${want}, is ${typeOf(value)}`);
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    problems.push(`${path}: should be one of ${schema.enum.map((v) => JSON.stringify(v)).join(", ")}`);
  }
  if (typeof value === "string") {
    const length = [...value].length;
    if (schema.maxLength !== undefined && length > schema.maxLength) {
      problems.push(`${path}: ${length} characters, the limit is ${schema.maxLength}`);
    }
    if (schema.minLength !== undefined && length < schema.minLength) {
      problems.push(`${path}: ${length} characters, needs at least ${schema.minLength}`);
    }
    if (schema.pattern && !new RegExp(schema.pattern, "u").test(value)) {
      problems.push(`${path}: does not match ${schema.pattern}`);
    }
  }
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) problems.push(`${path}: below ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) problems.push(`${path}: above ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      problems.push(`${path}: ${value.length} items, the limit is ${schema.maxItems}`);
    }
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      problems.push(`${path}: ${value.length} items, needs at least ${schema.minItems}`);
    }
    if (schema.items) value.forEach((item, i) => check(item, schema.items, `${path}[${i}]`, problems));
  }
  if (typeOf(value) === "object") {
    const properties = schema.properties || {};
    for (const key of schema.required || []) {
      if (!(key in value)) problems.push(`${path}.${key}: missing`);
    }
    for (const [key, item] of Object.entries(value)) {
      if (key in properties) check(item, properties[key], `${path}.${key}`, problems);
      else if (schema.additionalProperties === false) problems.push(`${path}.${key}: not a field the deck has`);
      else if (typeof schema.additionalProperties === "object") check(item, schema.additionalProperties, `${path}.${key}`, problems);
    }
  }
}

const file = process.argv[2];
if (!file) {
  console.error("usage: node check-outline.mjs deck/outline.json");
  process.exit(2);
}
let schema;
let outline;
try {
  schema = JSON.parse(readFileSync(schemaPath, "utf8"));
} catch (error) {
  console.error(`cannot read the schema at ${schemaPath}: ${error.message}`);
  process.exit(2);
}
try {
  outline = JSON.parse(readFileSync(file, "utf8"));
} catch (error) {
  console.log(`${file}: not valid JSON (${error.message})`);
  process.exit(1);
}
const problems = [];
check(outline, schema, "outline", problems);
if (problems.length) {
  for (const line of problems) console.log(line);
  process.exit(1);
}
console.log(`${file}: fits the proposal deck`);
