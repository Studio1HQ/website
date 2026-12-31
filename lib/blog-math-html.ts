import katex from "katex";

/** Never links, images or styles from a formula, and nothing that could grow without end. */
const OPTIONS = { trust: false, strict: "ignore", maxSize: 40, maxExpand: 500 } as const;

/** The formula as HTML (with MathML inside, for screen readers). A mistake in it shows in red, never throws. */
export function mathHtml(tex: string, display: boolean) {
  return katex.renderToString(tex, { ...OPTIONS, displayMode: display, throwOnError: false });
}

/** What KaTeX can't read in a formula, or null when it's fine. */
export function mathProblem(tex: string): string | null {
  try {
    katex.renderToString(tex, { ...OPTIONS, throwOnError: true });
    return null;
  } catch (error) {
    return String(error instanceof Error ? error.message : error).replace(/^KaTeX parse error:\s*/, "");
  }
}
