/**
 * need-review: these case study pages are drafts (`draft: true` in
 * content/case-studies/<locale>/<slug>.mdx) and 404, so nothing on the site
 * may link to them. To publish one, remove `draft` from its MDX files and its
 * slug from this list.
 */
export const HIDDEN_CASE_STUDIES: ReadonlySet<string> = new Set([
  "nebius",
  "brightdata",
  // need-review
  "velt",
  // need-review: waiting on Geniffy's approval and translations
  "geniffy",
  // need-review: waiting on Taku's approval, a quote and translations
  "taku",
]);

/** True when `/case-studies/<slug>` is a live page that can be linked. */
export function isCaseStudyPublic(slugOrHref: string) {
  const slug = slugOrHref.split("/").filter(Boolean).pop() ?? "";
  return !HIDDEN_CASE_STUDIES.has(slug);
}

/**
 * Drops hidden case studies on the server, so their names and numbers never
 * reach the page source (client components get their props serialized into it).
 */
export function publicCaseStudies<T extends { href: string }>(studies: readonly T[]): T[] {
  return studies.filter((study) => isCaseStudyPublic(study.href));
}
