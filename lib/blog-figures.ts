/**
 * Interactive figures a post can show, each on a line of its own reading
 * `::figure[name]`. Posts stay Markdown: components/blog/mdx.tsx turns that
 * line into the blog's own BlogFigure component, and only the names listed
 * here render. Plain data, safe for client components and the Markdown export.
 */
export const BLOG_FIGURES = {
  "nano-banana-cost": "an interactive calculator of what a Nano Banana 3 launch kit costs",
} as const;

export type BlogFigureName = keyof typeof BLOG_FIGURES;

export function isBlogFigure(value: unknown): value is BlogFigureName {
  return typeof value === "string" && Object.hasOwn(BLOG_FIGURES, value);
}

/** A `::figure[name]` line: group 1 is the indent, group 2 the name. */
export const FIGURE_LINE = /^(\s*)::figure\[([a-z0-9-]+)\]\s*$/gm;
