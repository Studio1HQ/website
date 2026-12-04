#!/usr/bin/env node
// Check research/brief.md once it is written, so the brief writer runs one command instead of
// writing its own checks every time.
// Usage: node check-brief.mjs research/brief.md
// Exit 0: nothing to fix (notes may follow). Exit 1: one line per problem. Exit 2: could not run.
// What it checks:
//   - the numbered sections are all there (3, "Who we are meeting", only when a person is named);
//   - the pitch in section 10 is a JSON block whose fields fit the proposal deck, read from
//     studio1-pitch-deck's proposal-outline.schema.json so the limits never drift;
//   - every [n] in the text is in Sources, each source has its own number and a full https link,
//     and no link is listed twice.
// Notes do not fail the check: sources nobody cites, links in the text that Sources lacks, and
// the word count.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { check } from "../../studio1-pitch-deck/scripts/schema-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(
  here, "..", "..", "studio1-pitch-deck", "references", "proposal-outline.schema.json",
);
const SECTIONS = {
  1: "At a glance",
  2: "What they asked for",
  4: "The company",
  5: "The market",
  6: "Competitors",
  7: "What everyone publishes",
  8: "Where everyone publishes",
  9: "What the company is not doing",
  10: "Where we can help",
  11: "What we still do not know",
  12: "Sources",
  13: "Budget",
};
const PITCH_PARTS = ["actions", "make", "benefits", "pilot"];
const WORDS_ASKED = 1500;

const file = process.argv[2];
if (!file) {
  console.error("usage: node check-brief.mjs research/brief.md");
  process.exit(2);
}
let schema;
let text;
try {
  schema = JSON.parse(readFileSync(schemaPath, "utf8"));
} catch (error) {
  console.error(`cannot read the schema at ${schemaPath}: ${error.message}`);
  process.exit(2);
}
try {
  text = readFileSync(file, "utf8");
} catch (error) {
  console.error(`cannot read ${file}: ${error.message}`);
  process.exit(2);
}

const problems = [];
const notes = [];

// Sections: "## 4. The company" starts section 4 and runs to the next "## ".
const sections = new Map();
const headings = [...text.matchAll(/^## +(\d+)\. .*$/gm)];
headings.forEach((heading, i) => {
  const next = text.indexOf("\n## ", heading.index + 1);
  sections.set(Number(heading[1]), text.slice(heading.index, next === -1 ? text.length : next));
});
for (const [number, name] of Object.entries(SECTIONS)) {
  if (!sections.has(Number(number))) problems.push(`section ${number} (${name}): missing, or its heading is not "## ${number}. ..."`);
}

// The pitch: one JSON block in section 10.
const pitchSection = sections.get(10) || "";
const block = pitchSection.match(/^```json\s*\n([\s\S]*?)\n```/m);
if (sections.has(10) && !block) {
  problems.push("section 10: no ```json block with the pitch (actions, make, benefits, pilot)");
} else if (block) {
  let pitch;
  try {
    pitch = JSON.parse(block[1]);
  } catch (error) {
    problems.push(`section 10: the pitch block is not valid JSON (${error.message})`);
  }
  if (pitch !== undefined && (pitch === null || typeof pitch !== "object" || Array.isArray(pitch))) {
    problems.push("section 10: the pitch block should be one JSON object");
  } else if (pitch !== undefined) {
    for (const part of PITCH_PARTS) {
      if (!(part in pitch)) problems.push(`pitch.${part}: missing`);
    }
    for (const [key, value] of Object.entries(pitch)) {
      if (key in schema.properties) check(value, schema.properties[key], `pitch.${key}`, problems);
      else notes.push(`pitch.${key}: not a field the deck has, so the deck step will not copy it`);
    }
  }
}

// Sources: "12. <what it supports>, <year>, https://..." lines, cited as [12] in the text.
const sourcesSection = sections.get(12) || "";
const body = sourcesSection ? text.replace(sourcesSection, "") : text;
const cleanUrl = (url) => url.replace(/[.,;:)\]>*_`'"]+$/u, "");
const listed = new Map();
const linkOwners = new Map();
for (const line of sourcesSection.matchAll(/^ {0,3}(\d+)\. +(.*)$/gm)) {
  const number = Number(line[1]);
  if (listed.has(number)) problems.push(`source ${number}: the number is used twice`);
  const links = [...line[2].matchAll(/https:\/\/\S+/g)].map((m) => cleanUrl(m[0]));
  listed.set(number, links);
  if (!links.length) problems.push(`source ${number}: no full https link`);
  for (const link of links) {
    if (linkOwners.has(link)) problems.push(`source ${number}: same link as source ${linkOwners.get(link)} (${link})`);
    else linkOwners.set(link, number);
  }
}
const cited = new Set([...body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])));
const unlisted = [...cited].filter((n) => !listed.has(n)).sort((a, b) => a - b);
if (sections.has(12) && unlisted.length) {
  problems.push(`cited but not in Sources: ${unlisted.map((n) => `[${n}]`).join(" ")}`);
}
const uncited = [...listed.keys()].filter((n) => !cited.has(n)).sort((a, b) => a - b);
if (uncited.length) notes.push(`in Sources but never cited: ${uncited.join(", ")}`);
const loose = [...new Set([...body.matchAll(/https?:\/\/\S+/g)].map((m) => cleanUrl(m[0])))]
  .filter((link) => !linkOwners.has(link));
if (loose.length) {
  const shown = loose.slice(0, 3).join(", ");
  notes.push(`${loose.length} link(s) in the text are not in Sources: ${shown}${loose.length > 3 ? ", ..." : ""}`);
}

const words = (text.match(/\S+/g) || []).length;
if (words > WORDS_ASKED * 1.5) notes.push(`${words} words; the brief is asked to be about ${WORDS_ASKED}`);

for (const line of problems) console.log(line);
for (const line of notes) console.log(`note: ${line}`);
if (problems.length) {
  console.log(`${file}: ${problems.length} problem(s) to fix`);
  process.exit(1);
}
console.log(`${file}: sections, pitch fields and sources check out (${words} words, ${listed.size} sources)`);
