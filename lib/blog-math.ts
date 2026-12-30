/**
 * Formulas in blog posts, written in LaTeX between double dollar signs:
 *
 *   The cost is $$c = n \times p$$ per run.      inside a sentence
 *
 *   $$                                           on its own line
 *   \text{GEO score} = \frac{\text{cited}}{\text{asked}}
 *   $$
 *
 * One dollar sign stays a dollar sign: posts are full of prices. Used by the
 * live post, the preview, the publish check and the dashboard's editor.
 * Turning one into HTML is in blog-math-html.ts, which loads KaTeX.
 */
export const MATH_SYNTAX = { singleDollarTextMath: false } as const;

/**
 * KaTeX's stylesheet and fonts, copied from the package by
 * scripts/katex-assets.mjs. The version is in the path because /assets is
 * cached; blog-math.test.ts fails when it no longer matches the package.
 */
export const KATEX_CSS = "/assets/katex-0.16.47/katex.css";

type Attribute = { type: "mdxJsxAttribute"; name: string; value: string };
type Node = { type: string; name?: string; value?: string; attributes?: Attribute[]; children?: Node[] };

/** A formula that is all there is in its paragraph is shown on its own line, like a $$ block. */
export function liftMath(tree: Node) {
  tree.children = tree.children?.map((child) => {
    const [only, ...others] = child.type === "paragraph" ? (child.children ?? []) : [];
    return only?.type === "inlineMath" && !others.length ? { type: "math", value: only.value ?? "" } : child;
  });
}

/** Remark plugin, after remark-math and remarkSafeMdx: formulas become the blog's <BlogMath>. */
export function remarkBlogMath() {
  const convert = (node: Node) => {
    node.children = node.children?.map((child) => {
      if (child.type !== "math" && child.type !== "inlineMath") {
        convert(child);
        return child;
      }
      const display = child.type === "math";
      // Plain text attributes: next-mdx-remote drops {expressions}.
      const attributes: Attribute[] = [{ type: "mdxJsxAttribute", name: "tex", value: child.value ?? "" }];
      if (display) attributes.push({ type: "mdxJsxAttribute", name: "display", value: "true" });
      return { type: display ? "mdxJsxFlowElement" : "mdxJsxTextElement", name: "BlogMath", attributes, children: [] };
    });
  };
  return (tree: Node) => {
    liftMath(tree);
    convert(tree);
  };
}

/** Post text without its formulas, for counting words, summaries and looking for HTML. */
export const withoutMath = (text: string) => text.replace(/(?<!\\)\$\$[\s\S]*?\$\$/g, " ");

/** Formulas the way ChatGPT and LaTeX write them, \[…\] and \(…\), in the blog's own form. */
export const mathFromLatex = (text: string) =>
  text
    // "\\[4pt]" is a line break inside a formula, not the start of one.
    .replace(/(?<!\\)\\\[\s*([\s\S]+?)\s*\\\]/g, (_, tex: string) => `\n\n$$\n${tex.replace(/\n\s*\n/g, "\n")}\n$$\n\n`)
    .replace(/(?<!\\)\\\(\s*([^\n]+?)\s*\\\)/g, (_, tex: string) => `$$${tex}$$`);
