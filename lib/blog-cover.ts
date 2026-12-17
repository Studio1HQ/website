/** Every blog cover renders at this one size (16:9), so cards and headers line up. */
export const BLOG_COVER_SIZE = { width: 1600, height: 900 };

/**
 * Bump when the cover artwork in app/blog-cover changes. Optimized images and
 * browsers cache covers by URL for weeks, so a new version is what makes
 * readers see the new design.
 */
const COVER_VERSION = 10;

/** `updated` is the post's updated date, so editing a title refreshes its cover too. */
function version(updated?: string) {
  return `?v=${COVER_VERSION}${updated ? `-${updated}` : ""}`;
}

/** Paper-design cover generated for a post by app/blog-cover/[slug]. */
export function blogCoverUrl(slug: string, updated?: string) {
  return `/blog-cover/${slug}${version(updated)}`;
}

/** A banner uploaded for the post: an image file in the site's blog uploads. */
const UPLOADED_BANNER =
  /^\/blog\/uploads\/[a-z0-9-]+\/[a-z0-9._-]+\.(?:webp|png|jpe?g|avif)$/i;

/**
 * The post's own uploaded banner, when it has one. `cover.png` doesn't count:
 * that's the generated cover saved as a file, and its share card is better
 * drawn fresh at 1200x630 than cropped from the 16:9 image.
 */
export function uploadedBanner(
  bannerImage?: string | null,
): string | undefined {
  const banner = bannerImage?.split("?")[0].trim();
  if (!banner || !UPLOADED_BANNER.test(banner)) return undefined;
  return banner.toLowerCase().endsWith("/cover.png") ? undefined : banner;
}

/**
 * The post's 1200x630 share card, from app/og/blog/[slug]: its uploaded
 * banner when it has one, otherwise the generated cover. The banner's file
 * name goes in the URL, so a new banner is a new URL social networks refetch.
 */
export function blogOgUrl(slug: string, updated?: string, banner?: string) {
  const name = banner
    ? banner
        .split("/")
        .pop()
        ?.replace(/\.[^.]+$/, "")
    : undefined;
  return `/og/blog/${slug}${version(updated)}${name ? `&b=${name}` : ""}`;
}
