import { KATEX_CSS } from "@/lib/blog-math";
import { mathHtml } from "@/lib/blog-math-html";

/**
 * One formula in a post, written by remarkBlogMath (lib/blog-math.ts).
 * React moves the stylesheet to <head> and loads it once, so only posts with
 * a formula pay for it. A formula wider than the screen scrolls by itself.
 */
export function BlogMath({ tex = "", display }: { tex?: string; display?: string }) {
  const own = display === "true";
  const html = { __html: mathHtml(tex, own) };
  return (
    <>
      <link rel="stylesheet" href={KATEX_CSS} precedence="default" />
      {own ? (
        <div
          className="not-prose my-8 overflow-x-auto overflow-y-hidden py-1 text-[#141414] [&_.katex-display]:m-0"
          dangerouslySetInnerHTML={html}
        />
      ) : (
        <span dangerouslySetInnerHTML={html} />
      )}
    </>
  );
}
