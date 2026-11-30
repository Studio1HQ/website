#!/usr/bin/env node
// check-safe-zones.mjs: the parts of a banner or preview that must stay empty are empty.
//
//   node /workspace/skills/studio1-social-card/scripts/check-safe-zones.mjs <image> [<image> ...]
//
// Zones come from the brand pack's graphic language, chosen by the image's size:
//   1500x500  X header: the bottom-left 400x170 (the profile photo sits there)
//   1128x191  LinkedIn cover: the left 200px of the bottom half
//   1200x630  link preview: everything outside the centre 1000x500
// Any pixel darker than the paper (ink or orange) inside a zone is a finding. Other sizes have no
// zone and pass. Prints one JSON line per image.
// Exit: 0 clean · 1 something sits in a zone · 2 bad arguments or no render toolchain.
import { createRequire } from "node:module";
import path from "node:path";

const WORKSPACE = process.env.DESIGN_AGENT_WORKSPACE || "/workspace";
const RENDER_DIR = process.env.DESIGN_AGENT_RENDER_DIR || "/opt/design-agent/render";
const files = process.argv.slice(2);
if (!files.length) {
  console.error("usage: check-safe-zones.mjs <image> [<image> ...]");
  process.exit(2);
}

/** Rectangles [left, top, width, height] that must stay empty, by image size. */
const ZONES = {
  "1500x500": [[0, 330, 400, 170]],
  "1128x191": [[0, 96, 200, 95]],
  "1200x630": [[0, 0, 1200, 65], [0, 565, 1200, 65], [0, 0, 100, 630], [1100, 0, 100, 630]],
};
const DARK = 170; // paper with grain and grid stays above this luminance; ink and orange fall below it

try {
  const sharp = createRequire(path.join(RENDER_DIR, "package.json"))("sharp");
  let failed = false;
  for (const file of files) {
    const { data, info } = await sharp(path.resolve(WORKSPACE, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const zones = ZONES[`${info.width}x${info.height}`] ?? [];
    const hits = [];
    for (const [left, top, width, height] of zones) {
      let dark = 0;
      for (let y = top; y < top + height; y++) {
        for (let x = left; x < left + width; x++) {
          const i = (y * info.width + x) * info.channels;
          if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < DARK) dark++;
        }
      }
      if (dark) hits.push({ zone: [left, top, width, height], pixels: dark });
    }
    if (hits.length) failed = true;
    console.log(JSON.stringify({ file, size: `${info.width}x${info.height}`, zones: zones.length, ok: hits.length === 0, hits }));
  }
  process.exit(failed ? 1 : 0);
} catch (error) {
  console.error(`check-safe-zones: ${error.message}`);
  process.exit(2);
}
