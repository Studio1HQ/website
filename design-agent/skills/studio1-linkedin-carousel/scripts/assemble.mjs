#!/usr/bin/env node
// assemble.mjs: join carousel/slides/NN.html into carousel/carousel.html, the one page the PDF is printed from.
//
//   node /workspace/skills/studio1-linkedin-carousel/scripts/assemble.mjs projects/<slug>/carousel
//
// Each slide file holds one <section class="slide">. The script copies the sections in file order, keeps
// each slide's own <style> block once, renumbers the "NN / MM" count, and links the same tokens.css and
// carousel.css as the slides. Pure Node, nothing to install. Prints one JSON line.
// Exit: 0 written · 1 a slide file has no <section class="slide"> · 2 bad arguments or no slides.
import fs from "node:fs";
import path from "node:path";

const WORKSPACE = process.env.DESIGN_AGENT_WORKSPACE || "/workspace";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: assemble.mjs <carousel folder>");
  process.exit(2);
}
const root = path.resolve(WORKSPACE, dir);
const slidesDir = path.join(root, "slides");
const files = fs.existsSync(slidesDir) ? fs.readdirSync(slidesDir).filter((f) => /^\d+\.html$/.test(f)).sort() : [];
if (!files.length) {
  console.error(`assemble: no slides/NN.html in ${root}`);
  process.exit(2);
}

const sections = [];
const styles = new Set();
const problems = [];
for (const file of files) {
  const html = fs.readFileSync(path.join(slidesDir, file), "utf8");
  const section = html.match(/<section\b[^>]*class="[^"]*\bslide\b[^"]*"[^>]*>[\s\S]*?<\/section>/i);
  if (!section) {
    problems.push(`${file}: no <section class="slide">`);
    continue;
  }
  for (const style of html.matchAll(/<style>([\s\S]*?)<\/style>/gi)) styles.add(style[1].trim());
  sections.push(section[0]);
}
if (problems.length) {
  console.log(JSON.stringify({ ok: false, problems }));
  process.exit(1);
}

const total = String(sections.length).padStart(2, "0");
const numbered = sections.map((s, i) =>
  s.replace(/<span class="count">[\s\S]*?<\/span>/i, `<span class="count"><b>${String(i + 1).padStart(2, "0")}</b> / ${total}</span>`),
);
const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Carousel</title>
    <link rel="stylesheet" href="/workspace/brand/tokens.css" />
    <link rel="stylesheet" href="carousel.css" />
    <style>
${[...styles].join("\n")}
    </style>
  </head>
  <body>
${numbered.join("\n")}
  </body>
</html>
`;
const out = path.join(root, "carousel.html");
fs.writeFileSync(out, page);
console.log(JSON.stringify({ ok: true, slides: sections.length, out }));
