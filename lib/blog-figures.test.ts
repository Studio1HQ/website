import { describe, expect, it } from "vitest";
import { compileMDX } from "next-mdx-remote/rsc";
import { renderToStaticMarkup } from "react-dom/server";
import { blogMdxComponents, transformBlogMdxContent } from "@/components/blog/mdx";
import { remarkSafeMdx } from "@/lib/internal/blog/safe-mdx";
import { isBlogFigure } from "@/lib/blog-figures";

async function render(markdown: string) {
  const { content } = await compileMDX({
    source: transformBlogMdxContent(markdown),
    components: blogMdxComponents,
    options: { mdxOptions: { remarkPlugins: [[remarkSafeMdx, { generated: true }]] } },
  });
  return renderToStaticMarkup(content);
}

describe("::figure lines", () => {
  it("knows only the listed figures", () => {
    expect(isBlogFigure("nano-banana-cost")).toBe(true);
    expect(isBlogFigure("script")).toBe(false);
    expect(isBlogFigure("constructor")).toBe(false);
  });

  it("turn a listed figure into the blog's own component", () => {
    expect(transformBlogMdxContent("Before\n\n::figure[nano-banana-cost]\n\nAfter")).toContain(
      '<BlogFigure name="nano-banana-cost" />',
    );
  });

  it("drop names that aren't listed", () => {
    const out = transformBlogMdxContent("::figure[not-a-figure]");
    expect(out).not.toContain("BlogFigure");
    expect(out).not.toContain("not-a-figure");
  });

  it("render the calculator, and drop a figure tag with an unlisted name", async () => {
    const html = await render("Text\n\n::figure[nano-banana-cost]\n\n<BlogFigure name=\"nano-banana-cost\" />");
    expect(html.match(/What a launch kit costs/g)?.length).toBe(2);
    const typed = await render('<BlogFigure name="script" />');
    expect(typed).toBe("");
  });
});
