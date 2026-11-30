import { describe, expect, it } from "vitest";
import { getAllCaseStudies } from "@/lib/case-studies";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { buildLlmsTxt, getGuideSlugs } from "@/lib/llms";

const text = buildLlmsTxt();

/** The "### " group a post sits under, or null when it is not listed. */
function groupOf(slug: string): string | null {
  const lines = text.split("\n");
  const at = lines.findIndex((line) => line.includes(`/blog/${slug})`));
  if (at < 0) return null;
  for (let i = at; i >= 0; i--) {
    if (lines[i].startsWith("### ")) return lines[i].slice(4);
  }
  return null;
}

function count(needle: string): number {
  return text.split(needle).length - 1;
}

describe("llms.txt", () => {
  it("says DevTools in the header", () => {
    expect(text).toContain(
      "> DevRel and developer marketing agency for DevTools: ",
    );
    expect(text).not.toContain("devtool, AI, and open-source teams");
  });

  it("lists every published case study once, and no drafts", () => {
    for (const study of getAllCaseStudies(DEFAULT_LOCALE)) {
      expect(count(`/case-studies/${study.slug})`)).toBe(1);
    }
    expect(count("/case-studies/insforge)")).toBe(1);
    expect(count("/case-studies/copilotkit)")).toBe(1);
    expect(text).not.toContain("/case-studies/nebius)");
    expect(text).not.toContain("/case-studies/brightdata)");
  });

  it.each([
    [
      "answer-engine-optimization-guide",
      "AI search (AEO and GEO) for devtools",
    ],
    [
      "generative-engine-optimization-guide",
      "AI search (AEO and GEO) for devtools",
    ],
    ["viral-launch-on-x", "Launches"],
    ["why-viral-launches-dont-convert", "Launches"],
    ["product-launch-video", "Launches"],
    ["developer-tutorial", "Technical content marketing"],
  ])("lists %s once under %s", (slug, group) => {
    expect(count(`/blog/${slug})`)).toBe(1);
    expect(groupOf(slug)).toBe(group);
  });

  it("puts the two AEO hubs first in their group", () => {
    const aeo = getGuideSlugs().filter(
      (slug) => groupOf(slug) === "AI search (AEO and GEO) for devtools",
    );
    expect(aeo.slice(0, 2)).toEqual([
      "answer-engine-optimization-guide",
      "generative-engine-optimization-guide",
    ]);
  });

  it("never repeats a guide", () => {
    const slugs = getGuideSlugs();
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("leaves off-topic posts out", () => {
    expect(text).not.toContain(
      "/blog/arpanet-coding-agent-software-evolution)",
    );
    expect(text).not.toContain("/blog/gemini-neon-4)");
  });
});
