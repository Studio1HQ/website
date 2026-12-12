import { getPostBySlug, type BlogPost } from "@/lib/blog";
import { buildPostMarkdown } from "@/lib/blog-markdown";
import { caseStudyMarkdown } from "@/lib/case-study-markdown";
import { getAllCaseStudies, getCaseStudyBySlug } from "@/lib/case-studies";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { buildLlmsTxt, getGuideSlugs } from "@/lib/llms";
import { baseUrl } from "@/lib/site";

// llms.txt plus the full text of every case study and on-topic guide.
export const dynamic = "force-static";

export async function GET() {
  const llmsTxt = buildLlmsTxt().trim();

  const studies = getAllCaseStudies(DEFAULT_LOCALE).flatMap((meta) => {
    const study = getCaseStudyBySlug(meta.slug, DEFAULT_LOCALE);
    if (!study) return [];
    const url = `${baseUrl}/case-studies/${study.slug}`;
    return [
      [
        `## ${study.title}`,
        "",
        `URL: ${url}`,
        `Client: ${study.client}`,
        "",
        `> ${study.description}`,
        "",
        caseStudyMarkdown(study.content),
      ].join("\n"),
    ];
  });

  const posts = getGuideSlugs()
    .map((slug) => getPostBySlug(slug))
    .filter((post): post is BlogPost => Boolean(post))
    .map((post) => buildPostMarkdown(post).trim());

  const body = [
    llmsTxt,
    "",
    "# Case studies (full text)",
    "",
    studies.join("\n\n---\n\n"),
    "",
    "# Guides (full text)",
    "",
    posts.join("\n\n"),
    "",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
