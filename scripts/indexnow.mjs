/**
 * Sends the pages that changed today or yesterday to IndexNow. Run by
 * .github/workflows/indexnow.yml after a production deploy; `--dry-run`
 * lists the pages without sending anything.
 */
import { INDEXNOW_KEY, SITE_HOST, recentUrls } from "../lib/indexnow.mjs";

const origin = `https://${SITE_HOST}`;
// The query keeps an older cached copy of the sitemap from being used.
const sitemap = await fetch(`${origin}/sitemap.xml?indexnow=${Date.now()}`, {
  signal: AbortSignal.timeout(30_000),
});
if (!sitemap.ok) throw new Error(`sitemap returned ${sitemap.status}`);

const urlList = recentUrls(await sitemap.text());
console.log(`${urlList.length} changed pages\n${urlList.join("\n")}`);

if (urlList.length && !process.argv.includes("--dry-run")) {
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: SITE_HOST,
      key: INDEXNOW_KEY,
      keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
      urlList,
    }),
    signal: AbortSignal.timeout(30_000),
  });
  // 200: accepted. 202: accepted, key check pending.
  if (![200, 202].includes(response.status)) {
    throw new Error(
      `IndexNow returned ${response.status}: ${await response.text()}`,
    );
  }
  console.log(`IndexNow accepted them (${response.status})`);
}
