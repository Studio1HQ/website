import fs from "fs";
import path from "path";
import matter from "gray-matter";
import { blogCoverUrl, blogOgUrl, uploadedBanner } from "@/lib/blog-cover";

/** Shown when a post names no author; the dashboard editor starts from it too. */
export const DEFAULT_AUTHOR = "Amitesh Anand";
const DEFAULT_POST_IMAGE = "/opengraph-image.png";
const postsDirectory = path.join(process.cwd(), "content/blog");

const WORDS_PER_MINUTE = 350;

/** Words of rendered prose, excluding markdown structure. */
export function countBlogWords(content: string): number {
  return stripBlogMarkdown(content)
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

/** Reading-time estimate from rendered prose, excluding markdown structure. */
export function estimateReadingMinutes(content: string): number {
  return Math.max(1, Math.ceil(countBlogWords(content) / WORDS_PER_MINUTE));
}

export type BlogPostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  updatedDate: string;
  draft: boolean;
  /** Live at its URL, but kept off /blog, the feed and article suggestions. */
  unlisted: boolean;
  author: string;
  authors: string[];
  tags: string[];
  image: string;
  imageAlt: string;
  bannerImage?: string;
  bannerImageAlt: string;
  /** The cover illustration the writer picked (lib/blog-cover-art.ts); unset picks from the title. */
  coverArt?: string;
  socialImage: string;
  /** 1200x630 share card (og:image), the cover's art at Open Graph size. */
  ogImage: string;
  readingTimeMinutes: number;
  tldrSummary: string;
};

type Frontmatter = {
  slug?: string;
  title?: string;
  /** Shorter title for search results and social cards; the page H1 keeps `title`. */
  seoTitle?: string;
  description?: string;
  date?: Date | string;
  updatedDate?: Date | string;
  draft?: boolean;
  unlisted?: boolean;
  author?: string;
  authors?: string[];
  tags?: string[];
  image?: string;
  imageAlt?: string;
  bannerImage?: string;
  bannerImageAlt?: string;
  coverArt?: string;
  tldrSummary?: string;
  tldrBullets?: string[];
};

export type BlogPostNavigation = {
  previous: BlogPostMeta | null;
  next: BlogPostMeta | null;
};

export type BlogFaq = {
  question: string;
  answer: string;
};

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stripBlogMarkdown(content: string): string {
  return content
    .replace(/^---[\s\S]*?---/m, "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\|.*\|$/gm, " ")
    .replace(/^[-*]\s+/gm, "")
    .split("\n")
    .map(stripInlineMarkdown)
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractKeyTakeaways(
  content: string,
  description: string,
  configuredTakeaways?: string[],
): string[] {
  const configured = normalizeStringList(configuredTakeaways);
  if (configured.length) return configured.slice(0, 4);

  const lines = content.split("\n");
  const tldrIndex = lines.findIndex((line) =>
    /^#{2,3}\s+tl;?dr\s*$/i.test(line.trim()),
  );

  if (tldrIndex >= 0) {
    const takeaways: string[] = [];
    for (const line of lines.slice(tldrIndex + 1)) {
      const trimmed = line.trim();
      if (/^#{2,3}\s+/.test(trimmed)) break;
      const match = trimmed.match(/^[-*]\s+(.+)/);
      if (match?.[1]) takeaways.push(stripInlineMarkdown(match[1]));
    }
    if (takeaways.length) return takeaways.slice(0, 4);
  }

  const plainText = stripBlogMarkdown(content);
  const sentences = plainText
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return [description, ...sentences].filter(Boolean).slice(0, 3);
}

export function removeTldrSection(content: string): string {
  const lines = content.split("\n");
  const tldrIndex = lines.findIndex((line) =>
    /^#{2,3}\s+tl;?dr\s*$/i.test(line.trim()),
  );

  if (tldrIndex < 0) return content;

  let sectionEnd = lines.length;
  for (let index = tldrIndex + 1; index < lines.length; index += 1) {
    if (/^#{2,3}\s+/.test(lines[index].trim())) {
      sectionEnd = index;
      break;
    }
  }

  return [...lines.slice(0, tldrIndex), ...lines.slice(sectionEnd)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeHeadingText(value: string): string {
  return stripInlineMarkdown(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function removeLeadingDuplicateTitle(
  content: string,
  title: string,
): string {
  const lines = content.split("\n");
  const firstContentIndex = lines.findIndex((line) => line.trim());
  if (firstContentIndex < 0) return content;

  const match = lines[firstContentIndex].trim().match(/^#\s+(.+)$/);
  if (!match?.[1]) return content;

  if (normalizeHeadingText(match[1]) !== normalizeHeadingText(title)) {
    return content;
  }

  return [...lines.slice(0, firstContentIndex), ...lines.slice(firstContentIndex + 1)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function visibleReadingContent(
  content: string,
  description: string,
  takeaways = extractKeyTakeaways(content, description),
  tldrSummary = description,
) {
  return [tldrSummary || description, ...takeaways, removeTldrSection(content)]
    .filter(Boolean)
    .join("\n");
}

export function extractFaqs(content: string): BlogFaq[] {
  const lines = content.split("\n");
  // Same chapter names the FAQ accordion in components/blog/mdx.tsx accepts.
  const faqIndex = lines.findIndex((line) =>
    /^#{2,3}\s+(faqs?|frequently asked questions)\s*$/i.test(line.trim()),
  );

  if (faqIndex < 0) return [];

  const faqs: BlogFaq[] = [];
  // "### Question" items with the answer below, as the accordion renders them.
  let question = "";
  let answer: string[] = [];
  const flush = () => {
    const text = stripInlineMarkdown(answer.join(" "));
    if (question && text) faqs.push({ question, answer: text });
    question = "";
    answer = [];
  };

  for (const line of lines.slice(faqIndex + 1)) {
    const trimmed = line.trim();
    const heading = trimmed.match(/^###\s+(.+)$/);
    if (heading) {
      flush();
      question = stripInlineMarkdown(heading[1]);
      continue;
    }
    if (/^#{1,2}\s+/.test(trimmed)) break;
    if (question) {
      answer.push(trimmed);
      continue;
    }

    // Or a two-column "| Question | Answer |" table.
    if (!trimmed.startsWith("|") || /^ *\|? *---/.test(trimmed)) continue;

    const cells = trimmed
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map(stripInlineMarkdown);

    if (
      cells.length >= 2 &&
      cells[0].toLowerCase() !== "question" &&
      cells[1].toLowerCase() !== "answer"
    ) {
      faqs.push({ question: cells[0], answer: cells[1] });
    }
  }
  flush();

  return faqs;
}

function postMetaFromFile(fileName: string): BlogPostMeta {
  const fileSlug = fileName.replace(/\.mdx$/, "");
  const fullPath = path.join(postsDirectory, fileName);
  const fileContents = fs.readFileSync(fullPath, "utf8");
  const { data, content } = matter(fileContents);
  const d = data as Frontmatter;
  const slug = normalizeSlug(d.slug) ?? fileSlug;
  const title = d.title ?? "Untitled";
  const date = normalizeDate(d.date, new Date().toISOString().split("T")[0]);
  const authors = normalizeAuthors(d.authors, d.author);
  const image = d.image ?? DEFAULT_POST_IMAGE;
  const bannerImage = d.bannerImage?.trim() || undefined;
  const draft = isDraft(d);
  const description = d.description ?? "";
  const bodySource = removeLeadingDuplicateTitle(content, title);
  const tldrSummary = d.tldrSummary?.trim() || description;
  const keyTakeaways = extractKeyTakeaways(
    bodySource,
    description,
    d.tldrBullets,
  );

  return {
    slug,
    title,
    description,
    date,
    updatedDate: normalizeDate(d.updatedDate, date),
    draft,
    unlisted: d.unlisted === true,
    author: authors.join(", "),
    authors,
    tags: normalizeTags(d.tags),
    image,
    imageAlt: d.imageAlt ?? title,
    bannerImage,
    bannerImageAlt: d.bannerImageAlt ?? d.imageAlt ?? title,
    coverArt: d.coverArt?.trim() || undefined,
    socialImage: blogCoverUrl(slug, normalizeDate(d.updatedDate, date)),
    ogImage: blogOgUrl(
      slug,
      normalizeDate(d.updatedDate, date),
      uploadedBanner(bannerImage),
    ),
    tldrSummary,
    readingTimeMinutes: estimateReadingMinutes(
      visibleReadingContent(bodySource, description, keyTakeaways, tldrSummary),
    ),
  };
}

/**
 * Tags as kebab-case slugs ("Open Source" -> "open-source"). The CMS tag list
 * takes one tag per item, but a comma-separated line is an easy slip, so split
 * those too rather than show one long tag.
 */
function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const tags = value
    .filter((item): item is string => typeof item === "string")
    .flatMap((item) => item.split(","))
    .map((tag) =>
      tag
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, "-")
        .replace(/[^a-z0-9.-]/g, "")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, ""),
    )
    .filter(Boolean);
  return [...new Set(tags)];
}

function normalizeStringList(value?: string[]): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === "string")
        .map((item) => stripInlineMarkdown(item))
        .filter(Boolean)
    : [];
}

function normalizeAuthors(authors?: string[], author?: string): string[] {
  const source = Array.isArray(authors) && authors.length ? authors : [author];
  const cleaned = source
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  return cleaned.length ? cleaned : [DEFAULT_AUTHOR];
}

function normalizeSlug(slug?: string): string | undefined {
  const trimmed = slug?.trim();
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmed ?? "")
    ? trimmed
    : undefined;
}

function normalizeDate(value: Date | string | undefined, fallback: string) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().split("T")[0];
  }

  if (typeof value === "string" && value.trim()) {
    return value.trim().split("T")[0];
  }

  return fallback;
}

function isDraft(data: Frontmatter): boolean {
  return data.draft === true;
}

export function getAllPosts(): BlogPostMeta[] {
  if (!fs.existsSync(postsDirectory)) return [];
  const fileNames = fs
    .readdirSync(postsDirectory)
    .filter((f) => f.endsWith(".mdx"));
  const posts = fileNames.map(postMetaFromFile).filter((post) => !post.draft);
  return posts.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );
}

/** Published posts readers can browse to: getAllPosts minus unlisted ones. */
export function getListedPosts(): BlogPostMeta[] {
  return getAllPosts().filter((post) => !post.unlisted);
}

/**
 * Published posts kept out of the /blog grid (model reviews, AI explainers).
 * They stay indexed and are linked from their own list on /blog.
 */
export function getUnlistedPosts(): BlogPostMeta[] {
  return getAllPosts().filter((post) => post.unlisted);
}

export type BlogPost = {
  slug: string;
  content: string;
  title: string;
  /** Title for search results and social cards: `seoTitle` if set, else `title`. */
  seoTitle: string;
  description: string;
  date: string;
  updatedDate: string;
  draft: boolean;
  unlisted: boolean;
  author: string;
  authors: string[];
  tags: string[];
  image: string;
  imageAlt: string;
  bannerImage?: string;
  bannerImageAlt: string;
  socialImage: string;
  /** 1200x630 share card (og:image), the cover's art at Open Graph size. */
  ogImage: string;
  readingTimeMinutes: number;
  tldrSummary: string;
  keyTakeaways: string[];
  faqs: BlogFaq[];
  latestPosts: BlogPostMeta[];
  navigation: BlogPostNavigation;
  plainText: string;
};

export function getPostBySlug(slug: string): BlogPost | null {
  const fileName = getAllPostFileNames().find((name) => {
    const fileSlug = name.replace(/\.mdx$/, "");
    if (fileSlug === slug) return true;

    const fullPath = path.join(postsDirectory, name);
    const { data } = matter(fs.readFileSync(fullPath, "utf8"));
    return normalizeSlug((data as Frontmatter).slug) === slug;
  });

  if (!fileName) return null;

  const fullPath = path.join(postsDirectory, fileName);
  if (!fs.existsSync(fullPath)) return null;
  const fileContents = fs.readFileSync(fullPath, "utf8");
  const { data, content } = matter(fileContents);
  const d = data as Frontmatter;
  if (isDraft(d)) return null;

  const title = d.title ?? "Untitled";
  const date = normalizeDate(d.date, "");
  const tags = normalizeTags(d.tags);
  const description = d.description ?? "";
  const authors = normalizeAuthors(d.authors, d.author);
  const image = d.image ?? DEFAULT_POST_IMAGE;
  const bannerImage = d.bannerImage?.trim() || undefined;
  const bodySource = removeLeadingDuplicateTitle(content, title);
  const tldrSummary = d.tldrSummary?.trim() || description;
  const keyTakeaways = extractKeyTakeaways(
    bodySource,
    description,
    d.tldrBullets,
  );
  const bodyContent = removeTldrSection(bodySource);
  return {
    slug,
    content: bodyContent,
    title,
    seoTitle: d.seoTitle?.trim() || title,
    description,
    date,
    updatedDate: normalizeDate(d.updatedDate, date),
    draft: false,
    unlisted: d.unlisted === true,
    author: authors.join(", "),
    authors,
    tags,
    image,
    imageAlt: d.imageAlt ?? title,
    bannerImage,
    bannerImageAlt: d.bannerImageAlt ?? d.imageAlt ?? title,
    socialImage: blogCoverUrl(slug, normalizeDate(d.updatedDate, date)),
    ogImage: blogOgUrl(
      slug,
      normalizeDate(d.updatedDate, date),
      uploadedBanner(bannerImage),
    ),
    tldrSummary,
    readingTimeMinutes: estimateReadingMinutes(
      visibleReadingContent(content, description, keyTakeaways, tldrSummary),
    ),
    keyTakeaways,
    faqs: extractFaqs(content),
    latestPosts: getLatestPosts(slug),
    navigation: getPostNavigation(slug),
    plainText: stripBlogMarkdown(bodyContent),
  };
}

export function getPostSlugs(): string[] {
  return getAllPosts().map((p) => p.slug);
}

function getAllPostFileNames(): string[] {
  if (!fs.existsSync(postsDirectory)) return [];
  return fs
    .readdirSync(postsDirectory)
    .filter((fileName) => fileName.endsWith(".mdx"));
}

export function getRelatedPosts(
  slug: string,
  tags: string[],
  limit = 3,
): BlogPostMeta[] {
  const tagSet = new Set(tags);
  return getListedPosts()
    .filter((post) => post.slug !== slug)
    .map((post) => ({
      post,
      score: post.tags.filter((tag) => tagSet.has(tag)).length,
    }))
    .sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date))
    .slice(0, limit)
    .map(({ post }) => post);
}

export function getLatestPosts(slug?: string, limit = 5): BlogPostMeta[] {
  return getListedPosts()
    .filter((post) => post.slug !== slug)
    .slice(0, limit);
}

export function getPostNavigation(slug: string): BlogPostNavigation {
  const posts = getListedPosts();
  const index = posts.findIndex((post) => post.slug === slug);

  if (index < 0) {
    return { previous: null, next: null };
  }

  return {
    previous: posts[index - 1] ?? null,
    next: posts[index + 1] ?? null,
  };
}
