#!/usr/bin/env node
// check-slides.mjs: is every slide short enough to read on a phone, and does it fit its page?
//
//   node /workspace/skills/studio1-linkedin-carousel/scripts/check-slides.mjs projects/<slug>/carousel/carousel.html
//
// Loads the assembled page at 1080x1350 in the sandbox Chrome and reports, per slide: text under the
// 28px floor (the 20px layer tag is exempt), more than 45 words in the visual and headline together,
// a headline line wider than the page, a support line over two lines, text outside the safe margin,
// and a page without exactly one headline. Also reports a slide count outside 5 to 10 and a last slide
// without exactly one pill button. Prints one JSON line.
// Exit: 0 clean · 1 findings · 2 bad arguments or no render toolchain.
import { createRequire } from "node:module";
import path from "node:path";

const WORKSPACE = process.env.DESIGN_AGENT_WORKSPACE || "/workspace";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const RENDER_DIR = process.env.DESIGN_AGENT_RENDER_DIR || "/opt/design-agent/render";
const BROWSER = process.env.DESIGN_AGENT_BROWSER || "/usr/local/bin/chrome-headless-shell";
const file = process.argv[2];
if (!file) {
  console.error("usage: check-slides.mjs <carousel.html>");
  process.exit(2);
}

/** Runs inside the page; sent to Chrome as source text. */
const MEASURE = () => {
  const findings = [];
  const slides = [...document.querySelectorAll(".slide")];
  slides.forEach((slide, i) => {
    const n = String(i + 1).padStart(2, "0");
    const box = slide.getBoundingClientRect();
    const words = (selector) => [...slide.querySelectorAll(selector)].map((e) => e.innerText).join(" ").split(/\s+/).filter(Boolean).length;
    const spoken = words(".visual") + words(".text");
    if (spoken > 45) findings.push(`${n}: ${spoken} words, the limit is 45`);
    const heads = slide.querySelectorAll("h1");
    if (heads.length !== 1) findings.push(`${n}: ${heads.length} headlines, expected 1`);
    heads.forEach((h) => h.querySelectorAll("span").forEach((line) => {
      if (line.scrollWidth > box.width - 128) findings.push(`${n}: headline line too wide: "${line.textContent}"`);
    }));
    const sub = slide.querySelector(".sub");
    if (sub && sub.getBoundingClientRect().height > 100) findings.push(`${n}: support line runs over two lines`);
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      const floor = el.closest(".layer-tag") ? 20 : 28;
      if (size < floor) findings.push(`${n}: "${node.textContent.trim().slice(0, 30)}" is ${size}px, the floor is ${floor}px`);
      const r = el.getBoundingClientRect();
      if (r.left < box.left + 48 || r.right > box.right - 48 || r.bottom > box.bottom - 32 || r.top < box.top + 32) {
        findings.push(`${n}: "${node.textContent.trim().slice(0, 30)}" is outside the safe margin`);
      }
    }
  });
  if (slides.length < 5 || slides.length > 10) findings.push(`${slides.length} slides, the range is 5 to 10`);
  const last = slides[slides.length - 1];
  if (last && last.querySelectorAll(".pill").length !== 1) findings.push("the last slide needs exactly one pill button");
  return { slides: slides.length, findings };
};

try {
  const abs = path.resolve(WORKSPACE, file);
  if (!fs.existsSync(abs)) throw new Error(`no such file: ${abs}`);
  const puppeteer = createRequire(path.join(RENDER_DIR, "package.json"))("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: BROWSER, headless: "shell", args: ["--no-sandbox", "--disable-dev-shm-usage", "--allow-file-access-from-files"] });
  let result;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1350 });
    await page.goto(pathToFileURL(abs).href, { waitUntil: "networkidle0", timeout: 30000 });
    await page.evaluate(() => document.fonts?.ready);
    result = await page.evaluate(`(${MEASURE.toString()})()`);
  } finally {
    await browser.close().catch(() => {});
  }
  console.log(JSON.stringify({ ok: result.findings.length === 0, ...result }));
  process.exit(result.findings.length ? 1 : 0);
} catch (error) {
  console.error(`check-slides: ${error.message}`);
  process.exit(2);
}
