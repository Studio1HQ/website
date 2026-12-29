import { createHash } from "crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { coverCanvas, loadFonts } from "@/app/blog-cover/cover";
import { BLOG_COVER_SIZE } from "@/lib/blog-cover";
import { COVER_ARTS } from "@/lib/blog-cover-art";
import { OG_SIZE } from "@/lib/og";

/** Titles' words (coverWords) that reach every variant of an illustration. */
const WORDS = ["", "Bun vs Deno", "devrel", "buildathon"];

/*
 * Image URLs carry these fingerprints (lib/blog-cover.ts). This fails when a
 * drawing changed and the file wasn't updated: readers would keep the old
 * picture from the cache for weeks. The command in the message updates it, and
 * only the posts with that drawing get a new image URL.
 */
it("has the current fingerprint of every illustration", async () => {
  const fonts = (await loadFonts()).map((font) => font.data);
  const drawings = COVER_ARTS.map(({ key }) => {
    const hash = createHash("sha256");
    for (const font of fonts) hash.update(font);
    for (const size of [BLOG_COVER_SIZE, OG_SIZE])
      for (const words of WORDS)
        hash.update(renderToStaticMarkup(coverCanvas(key, words, size)));
    return [key, hash.digest("hex").slice(0, 8)];
  });
  await expect(
    `${JSON.stringify(Object.fromEntries(drawings), null, 2)}\n`,
    "A cover drawing changed. Run `pnpm exec vitest run app/blog-cover -u` and commit lib/blog-cover-drawings.json.",
  ).toMatchFileSnapshot("../../lib/blog-cover-drawings.json");
});
