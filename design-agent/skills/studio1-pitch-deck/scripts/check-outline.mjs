#!/usr/bin/env node
// Check a proposal outline against references/proposal-outline.schema.json before delivery.
// The PowerPoint is built from it outside the sandbox, so a field that does not fit is caught here.
// Usage: node check-outline.mjs deck/outline.json
// Exit 0: fits. Exit 1: one line per problem, naming the field. Exit 2: the check could not run.
// It reads the schema itself, so the two never drift (schema-check.mjs says which keywords count).

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { check } from "./schema-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, "..", "references", "proposal-outline.schema.json");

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
