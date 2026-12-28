/**
 * IndexNow tells Bing and the engines that share its feed which pages
 * changed, so new posts don't wait for the next crawl. ChatGPT search and
 * Copilot lean on Bing's index. Google does not take part.
 *
 * The key is public by design: it proves we control the host because the
 * same value is served at /<key>.txt (public/).
 */
export const INDEXNOW_KEY = "e686026487827e2415adfdfe7564a921";
export const SITE_HOST = "www.studio1hq.com";

/** Pages whose sitemap lastmod is within `days` of `now`, never in the future. */
export function recentUrls(sitemapXml, now = new Date(), days = 1) {
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - days * 864e5)
    .toISOString()
    .slice(0, 10);
  return [...sitemapXml.matchAll(/<url>([\s\S]*?)<\/url>/g)].flatMap(
    ([, entry]) => {
      const loc = entry
        .match(/<loc>(.*?)<\/loc>/)?.[1]
        ?.replaceAll("&amp;", "&");
      const lastmod = entry
        .match(/<lastmod>(.*?)<\/lastmod>/)?.[1]
        ?.slice(0, 10);
      return loc && lastmod && lastmod >= since && lastmod <= today
        ? [loc]
        : [];
    },
  );
}
