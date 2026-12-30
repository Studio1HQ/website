// Copies KaTeX's stylesheet and fonts into public/assets, where the blog and
// the dashboard's editor load them from. Run after updating katex:
//   node scripts/katex-assets.mjs
// then point KATEX_CSS in lib/blog-math.ts at the new folder.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules", "katex");
const { version } = JSON.parse(readFileSync(join(from, "package.json"), "utf8"));
const to = join(root, "public", "assets", `katex-${version}`);

mkdirSync(join(to, "fonts"), { recursive: true });
// Every browser we support reads WOFF2, so the two older formats stay out.
const css = readFileSync(join(from, "dist", "katex.min.css"), "utf8").replace(
  /,\s*url\(fonts\/[^)]+\.(?:woff|ttf)\)\s*format\("[a-z]+"\)/g,
  "",
);
writeFileSync(join(to, "katex.css"), css);
const fonts = readdirSync(join(from, "dist", "fonts")).filter((name) => name.endsWith(".woff2"));
for (const font of fonts) copyFileSync(join(from, "dist", "fonts", font), join(to, "fonts", font));
console.log(`public/assets/katex-${version}: katex.css and ${fonts.length} fonts`);
