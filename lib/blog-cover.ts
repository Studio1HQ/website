import { createHash } from "crypto";
import { coverArtFor, coverWords, type CoverPost } from "./blog-cover-art";
import drawings from "./blog-cover-drawings.json";

/** Every blog cover renders at this one size (16:9), so cards and headers line up. */
export const BLOG_COVER_SIZE = { width: 1600, height: 900 };

const shortHash = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 8);

/**
 * The ?v= of a generated cover: a hash of what it draws. It changes only when
 * the picture does, so caches and social networks refetch a new picture, and
 * Google doesn't find a new image URL each time a post is edited. Never put a
 * date or a site-wide number in it.
 *
 * blog-cover-drawings.json has each illustration's fingerprint. Nobody edits
 * it by hand: after adding or changing a drawing, run
 * `pnpm exec vitest run app/blog-cover -u`. The tests fail until then.
 */
function coverVersion(post: CoverPost) {
  const art = coverArtFor(post);
  return shortHash(`${drawings[art]}:${coverWords(art, post.title)}`);
}

/** Paper-design cover generated for a post by app/blog-cover/[slug]. */
export function blogCoverUrl(slug: string, post: CoverPost) {
  return `/blog-cover/${slug}?v=${coverVersion(post)}`;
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
 * banner when it has one, otherwise the generated cover. An uploaded banner
 * is versioned by its file name (the dashboard puts a unique code in it), so
 * a new banner is a new URL social networks refetch.
 */
export function blogOgUrl(
  slug: string,
  post: CoverPost & { bannerImage?: string | null },
) {
  const banner = uploadedBanner(post.bannerImage);
  return `/og/blog/${slug}?v=${banner ? shortHash(banner) : coverVersion(post)}`;
}
