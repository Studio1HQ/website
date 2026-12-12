#!/usr/bin/env node
// check-cover.mjs: a blog cover is the sunrise gradient, never flat orange.
//
//   node /workspace/skills/studio1-blog-cover-and-diagram/scripts/check-cover.mjs <cover.png> [--size 1600x900]
//
// Reads the top-left and top-right pixels (the red-orange glow, about 255,59,0) and a pixel just above the
// bottom edge (the peach horizon). Flat print orange is 249,115,22 in all of them. Prints one JSON line.
// Exit: 0 gradient and size right · 1 flat orange or wrong size · 2 bad arguments or no render toolchain.
import { createRequire } from "node:module";
import path from "node:path";

const WORKSPACE = process.env.DESIGN_AGENT_WORKSPACE || "/workspace";

const RENDER_DIR = process.env.DESIGN_AGENT_RENDER_DIR || "/opt/design-agent/render";
const args = process.argv.slice(2);
const sizeAt = args.indexOf("--size");
const size = sizeAt >= 0 ? args.splice(sizeAt, 2)[1] : "1600x900";
const file = args[0];
if (!file || !/^\d+x\d+$/.test(size)) {
  console.error("usage: check-cover.mjs <cover.png> [--size 1600x900]");
  process.exit(2);
}
try {
  const sharp = createRequire(path.join(RENDER_DIR, "package.json"))("sharp");
  const [width, height] = size.split("x").map(Number);
  const { data, info } = await sharp(path.resolve(WORKSPACE, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => [0, 1, 2].map((c) => data[(y * info.width + x) * info.channels + c]);
  const corners = { topLeft: at(2, 2), topRight: at(info.width - 3, 2), bottom: at(Math.floor(info.width / 2), info.height - 3) };
  const flat = ([r, g, b]) => Math.abs(r - 249) < 4 && Math.abs(g - 115) < 8 && Math.abs(b - 22) < 8;
  const problems = [];
  if (info.width !== width || info.height !== height) problems.push(`size is ${info.width}x${info.height}, expected ${size}`);
  if (flat(corners.topLeft) && flat(corners.topRight)) problems.push("flat print orange: use the sunrise panel (brand/sunrise-panel.css)");
  if (corners.topLeft[1] > 110) problems.push("top-left is not the red-orange glow");
  console.log(JSON.stringify({ ok: problems.length === 0, corners, problems }));
  process.exit(problems.length ? 1 : 0);
} catch (error) {
  console.error(`check-cover: ${error.message}`);
  process.exit(2);
}
