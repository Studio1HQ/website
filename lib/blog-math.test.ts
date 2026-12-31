import { existsSync, readFileSync, readdirSync } from "fs";
import path from "path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compileMDX } from "next-mdx-remote/rsc";
import { blogMdxComponents, blogRemarkPlugins, transformBlogMdxContent } from "@/components/blog/mdx";
import { stripBlogMarkdown } from "@/lib/blog";
import { KATEX_CSS, mathFromLatex, withoutMath } from "@/lib/blog-math";
import { mathHtml, mathProblem } from "@/lib/blog-math-html";
import { bodyProblem, findUnsafeMdx } from "@/lib/internal/blog/safe-mdx";
import { roughHtml } from "@/lib/internal/blog/shared";

/** A post's text as the HTML the live page serves. */
async function render(body: string) {
  const { content } = await compileMDX({
    source: transformBlogMdxContent(body),
    components: blogMdxComponents,
    options: { mdxOptions: { remarkPlugins: blogRemarkPlugins } },
  });
  return renderToStaticMarkup(content);
}

describe("formulas in a post", () => {
  it("shows one on its own line, as a block or alone in a paragraph", async () => {
    const block = await render("Before.\n\n$$\n\\frac{a}{b}\n$$\n\nAfter.");
    expect(block).toContain("katex-display");
    expect(block).toContain('<annotation encoding="application/x-tex">\\frac{a}{b}</annotation>');
    expect(await render("Before.\n\n$$\\frac{a}{b}$$\n\nAfter.")).toContain("katex-display");
  });

  it("shows one inside a sentence", async () => {
    const html = await render("The cost is $$c = n \\times p$$ per run.");
    expect(html).toContain("The cost is <");
    expect(html).toContain("</span> per run.");
    expect(html).not.toContain("katex-display");
  });

  it("leaves prices and single dollar signs alone", async () => {
    const html = await render("From $5 to $10, or $x^2$, or US$1,000.");
    // Numbers get a span of their own for even digits.
    expect(html.replace(/<[^>]*>/g, "")).toContain("From $5 to $10, or $x^2$, or US$1,000.");
    expect(html).not.toContain("katex");
  });

  it("leaves a formula in a code block as code", async () => {
    expect(await render("```latex\n$$\n\\frac{a}{b}\n$$\n```")).not.toContain("katex");
  });

  it("loads the styles only on a post that has one", async () => {
    expect(await render("$$x$$")).toContain(KATEX_CSS);
    expect(await render("No formula, $5.")).not.toContain(KATEX_CSS);
  });

  it("shows a mistake in red instead of breaking the page", () => {
    expect(mathHtml("\\frac{a}{", true)).toContain("katex-error");
    expect(mathProblem("\\frac{a}{")).toMatch(/expected|end of input/i);
    expect(mathProblem("\\frac{a}{b}")).toBeNull();
  });

  it("never lets a formula make a link or an image", () => {
    expect(mathHtml("\\href{javascript:alert(1)}{x}", false)).not.toMatch(/<a |href=/);
    expect(mathHtml("\\includegraphics{https://evil.example/x.png}", false)).not.toContain("<img");
  });
});

describe("the checks", () => {
  it("don't take a formula's braces or < for code or HTML", async () => {
    const body = "If $$a <b> c$$ then\n\n$$\n\\sum_{i<n} x_{i}\n$$\n";
    expect(await findUnsafeMdx(body)).toEqual({ parsed: true, found: [], formulas: ["a <b> c", "\\sum_{i<n} x_{i}"] });
    expect(await bodyProblem(body)).toBeNull();
    expect(roughHtml(body)).toEqual([]);
  });

  it("still find HTML next to a formula", async () => {
    expect(await bodyProblem("$$x$$ <script>alert(1)</script>")).toMatch(/<script>/);
  });

  it("a writer can't use the component itself", async () => {
    expect(await render('<BlogMath tex="x" />\n\ntext')).not.toContain("katex");
  });
});

describe("text without formulas", () => {
  it("leaves them out of summaries and word counts", () => {
    expect(withoutMath("a $$x^2$$ b $5 c $10")).toBe("a   b $5 c $10");
    expect(stripBlogMarkdown("The score is $$\\frac{a}{b}$$ today.")).toBe("The score is today.");
  });
});

describe("mathFromLatex", () => {
  it("reads formulas the way ChatGPT and LaTeX files write them", () => {
    expect(mathFromLatex("So \\(a^2\\) and:\n\n\\[\nE = mc^2\n\\]\n\nDone")).toBe("So $$a^2$$ and:\n\n\n\n$$\nE = mc^2\n$$\n\n\n\nDone");
    expect(mathFromLatex("$$\\begin{matrix} a \\\\[4pt] b \\end{matrix}$$")).toBe("$$\\begin{matrix} a \\\\[4pt] b \\end{matrix}$$");
  });
});

describe("KaTeX's files in public/assets", () => {
  // Failing after an update of katex? Run: node scripts/katex-assets.mjs
  it("are the installed version's", () => {
    const root = process.cwd();
    const { version } = JSON.parse(readFileSync(path.join(root, "node_modules/katex/package.json"), "utf8")) as { version: string };
    expect(KATEX_CSS).toBe(`/assets/katex-${version}/katex.css`);
    const css = readFileSync(path.join(root, "public", KATEX_CSS), "utf8");
    const fonts = [...css.matchAll(/url\((fonts\/[^)]+)\)/g)].map((match) => match[1]);
    expect(fonts.length).toBeGreaterThan(10);
    for (const font of fonts) expect(existsSync(path.join(root, "public", path.dirname(KATEX_CSS), font))).toBe(true);
    expect(readdirSync(path.join(root, "public/assets")).filter((name) => name.startsWith("katex-"))).toHaveLength(1);
  });
});
