import type { Metadata } from "next";
import Link from "next/link";
import Hero from "@/components/pages/aeo/hero";
import Services from "@/components/pages/aeo/services";
import WaysToWork from "@/components/pages/aeo/ways-to-work";
import type { FAQItem } from "@/components/landing/faq";
import { Container } from "@/components/home/ui";
import { PaperCta, PaperSection } from "@/components/paper/paper-sections";
import { PaperServiceFaq } from "@/components/pages/shared/paper-service-kit";
import {
  StoryCards,
  StoryAnswer,
  StoryLogos,
  StoryProof,
} from "@/components/pages/shared/service-story";
import type { CaseStudyResultData } from "@/components/case-studies/case-study-result";
import { PAPER_SCOPE } from "@/lib/paper";
import { breadcrumbJsonLd, pageMetadata, serviceJsonLd } from "@/lib/seo";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { publicCaseStudies } from "@/constants/case-study-visibility";

const TITLE = "AEO Agency for Developer Tools: Get Cited by AI";
const DESCRIPTION =
  "AEO and SEO for developer tools: answer-ready content, docs and technical fixes so ChatGPT, Perplexity and Google AI cite your product.";

const linkClass =
  "font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/aeo-agency",
    locale: DEFAULT_LOCALE,
    keywords: [
      "SEO agency for developer tools",
      "developer SEO agency",
      "SEO and AEO agency",
      "AEO agency",
      "answer engine optimization agency",
      "AEO for developer tools",
      "AI visibility",
      "get recommended by ChatGPT",
      "generative engine optimization",
    ],
  });
}

const aeoFaqItems: FAQItem[] = [
  {
    question: "What does an SEO and AEO agency do?",
    answer:
      "SEO gets your pages ranking on Google. AEO, or answer engine optimization, gets your product named and cited in AI answers from ChatGPT, Perplexity, Gemini, and Google AI Overviews. The two overlap, because AI tools often build answers from pages that already rank. Studio1 does both mainly through content for devtool teams: answer-ready pages, comparisons, tutorials, and docs, plus llms.txt and structured data, and we check AI tools to see whether your pages show up.",
  },
  {
    question: "Do you do the GEO work, or only report on it?",
    answer:
      "We do the work. If a dashboard already shows you're missing from AI answers, we take the next steps: fix crawler access, llms.txt and structured data, write the pages, comparisons and docs AI tools can quote, then ask the same questions again. If your DevRel team already owns developer education, we work around it rather than replace it.",
  },
  {
    question: "Why does AEO matter for developer tools?",
    answer:
      "Developers now ask AI tools which library, API, or platform to use before they search. In the Stack Overflow 2026 Developer Survey, 69.9% of developers said they ask an AI agent when they need an answer. If those answers name your competitors and not you, you lose the evaluation before it starts.",
  },
  {
    question: "How is AEO different from SEO?",
    answer:
      "SEO earns a ranking; AEO earns a mention inside the answer. They overlap, because AI tools often build answers from pages that already rank well. AEO adds direct answers AI can quote, clear comparison and docs pages, and checking what AI tools actually say, not only where you rank.",
  },
  {
    question: "How do you check AI visibility?",
    answer:
      "We ask ChatGPT, Perplexity, and Google AI the questions your buyers ask, and note whether your pages or posts show up and who is named instead. Those checks decide what we write next. They are spot checks, not a guarantee, because AI answers change from one run to the next.",
  },
  {
    question: "How long does AEO take to show results?",
    answer:
      "It depends on the AI tool. Answers from tools that search the web can change soon after a fixed page is crawled, while answers drawn from a model's training data change slowly. That's why we check again after new pages are live, rather than judging the work on day one.",
  },
  {
    question: "Can you guarantee rankings or that ChatGPT will recommend us?",
    answer:
      "No. We can't promise any engine will quote you. Nobody controls what Google or an AI tool shows, and AI answers vary from one run to the next. We make your product easier to find and easier to quote, and we check whether your pages show up.",
  },
  {
    question: "Do we need llms.txt or schema markup?",
    answer:
      "They help, but they rarely fix visibility on their own. Crawler access, direct answers on your key pages, strong docs, and mentions in third-party sources matter more. We add llms.txt and structured data as part of the work, not as the whole plan.",
  },
  {
    question: "Should we block GPTBot or other AI crawlers?",
    answer:
      "Only if you mean to. Many sites block AI crawlers by accident through a CDN or managed robots.txt setting. Training crawlers and search crawlers are separate: OpenAI's GPTBot is used for training and OAI-SearchBot for search, so you can allow one and block the other. We check what your robots.txt and CDN actually serve.",
  },
  {
    question: "Does AEO work with our existing SEO and content?",
    answer:
      "Yes. Most fixes improve pages you already have: a clearer first paragraph, an FAQ, a comparison page, a better quickstart. If we also write your technical content, the AEO findings decide what we write next.",
  },
];

const aeoWorkflow = [
  {
    title: "Find the questions",
    description:
      "We list the questions developers ask about your category, your problem, and your competitors, and look at which pages answer them today.",
    points: [
      "Category and best-of questions",
      "How-to and problem questions",
      "Comparisons and alternatives",
      "Questions about your product",
    ],
  },
  {
    title: "Make the site readable",
    description:
      "We make sure AI tools can reach your pages and read them easily, so the content you publish can be quoted.",
    points: [
      "llms.txt and sitemaps",
      "AI crawler access in robots.txt",
      "Pages that render without JavaScript",
      "FAQs and structured data",
    ],
  },
  {
    title: "Write the answers",
    description:
      "We write the pages AI tools quote: direct answers up top, comparison pages, tutorials, and docs that answer the how-to.",
    points: [
      "Direct answers on key pages",
      "Comparison and alternatives pages",
      "Tutorials and guides for gaps",
      "Docs and FAQ updates",
    ],
  },
  {
    title: "Check the answers",
    description:
      "We ask ChatGPT, Perplexity, and Google AI the same questions to see whether your pages show up, and plan the next pieces from what we find.",
    points: [
      "Checks across the main AI tools",
      "Which of your pages get cited",
      "Who gets named instead of you",
      "What to write next",
    ],
  },
];

/** Checked in ChatGPT (web search on) and Google, 18 November 2026. */
const aeoCaseStudyProofs: CaseStudyResultData[] = [
  {
    company: "Tensorlake",
    category: "Google AI Overviews",
    href: "/case-studies/tensorlake",
    heroValue: "#1",
    heroLabel: "on Google, and the first source in its AI Overview",
    proof:
      'Google\'s AI Overview for "gemini 3 vs gpt 5.2 coding" cites the Tensorlake comparison we wrote in its opening answer. For "toon vs json", it sends readers to Tensorlake\'s guide.',
    stats: [
      { value: "AI Overview", label: "first source" },
      { value: "2", label: "AI Overviews cite Tensorlake" },
      { value: "#3", label: 'on Google for "toon vs json"' },
    ],
    art: "/case-studies/tensorlake/google-aio-gemini-3-vs-gpt-5-2.webp",
  },
  {
    company: "CopilotKit",
    category: "ChatGPT + AI Overviews",
    href: "/case-studies/copilotkit",
    heroValue: "4",
    heroLabel: "tutorials ranking #1 on Google",
    proof:
      'ChatGPT lists our multi-agent telecom support tutorial among its "useful tutorials and resources", and two tutorials are the first source in Google\'s AI Overview.',
    stats: [
      { value: "ChatGPT", label: "recommends the tutorial" },
      { value: "140", label: "visits from AI assistants" },
    ],
    art: "/case-studies/copilotkit/chatgpt-telecom-tutorial.webp",
  },
  {
    company: "LiteLLM",
    category: "Docs Cited by ChatGPT",
    href: "/case-studies/litellm",
    heroValue: "Official guide",
    heroLabel: "ChatGPT links the SDK Quickstart we built",
    proof:
      "Asked whether to start with LiteLLM's Python SDK or the Proxy, ChatGPT links the SDK Quickstart from the Learn section Studio1 built.",
    stats: [
      { value: "ChatGPT", label: "cites the docs" },
      { value: "Learn", label: "section Studio1 built" },
    ],
    art: "/case-studies/litellm/chatgpt-sdk-quickstart.webp",
  },
  {
    company: "Webcrumbs",
    category: "AI Assistant Traffic",
    href: "/case-studies/webcrumbs",
    heroValue: "750+",
    heroLabel: "visits from ChatGPT, Perplexity and Claude",
    proof:
      "Our v0 comparison on DEV has 74.7K views, 55.6K of them from Google, and AI assistants keep sending readers to it.",
    stats: [
      { value: "74.7K", label: "views on DEV" },
      { value: "55.6K", label: "from Google" },
    ],
    // DEV's traffic sources for the post, with chatgpt.com and perplexity.ai
    art: "/case-studies/webcrumbs/webcrumbs-traffic.webp",
  },
];

export default function Page() {
  const serviceSchema = serviceJsonLd({
    name: "SEO and AEO Agency for Developer Tools",
    description: DESCRIPTION,
    path: "/aeo-agency",
    serviceType: "Search Engine Optimization and Answer Engine Optimization",
  });

  return (
    <div className="overflow-x-clip" style={PAPER_SCOPE}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(serviceSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "SEO and AEO", path: "/aeo-agency" },
            ]),
          ),
        }}
      />
      <Hero />
      <StoryAnswer title="Studio1's AEO service, in short">
        Studio1 is an AEO and SEO agency for developer tools. We find the
        questions developers ask AI tools and Google, write the pages,
        comparisons and docs that answer them, and check whether you get cited.
        Four CopilotKit tutorials we wrote rank #1 on Google, and two are the
        first source in its AI Overviews.
      </StoryAnswer>
      <StoryLogos />
      <Services />
      <WaysToWork index={2} />
      <StoryCards
        index={3}
        name="How we run SEO and AEO"
        title="From the questions developers ask to the pages that rank and get quoted"
        description="Four steps we run for developer tools, from finding the questions that matter to checking whether your pages show up."
        steps={aeoWorkflow}
        workflow="aeo-content.yml"
      />
      <StoryProof
        index={4}
        title="Our content ranks and gets cited"
        description="Rankings and AI answers for content we wrote, checked on Google and in ChatGPT in November 2026. Answers change between runs, so we check again every month."
        studies={publicCaseStudies(aeoCaseStudyProofs)}
      />
      <PaperSection tone="paper">
        <Container>
          <PaperServiceFaq
            index={5}
            subtitle="Common questions about SEO and AEO for developer tools."
            items={aeoFaqItems}
          />
          <p className="mt-8 text-center text-[15px] text-[var(--p-muted)]">
            Want to try it yourself? Start with our{" "}
            <Link
              href="/blog/answer-engine-optimization-guide"
              className={linkClass}
            >
              AEO guide
            </Link>{" "}
            and{" "}
            <Link
              href="/blog/generative-engine-optimization-guide"
              className={linkClass}
            >
              GEO guide
            </Link>
            , then read{" "}
            <Link
              href="/blog/how-to-measure-devtool-visibility-in-ai-answers"
              className={linkClass}
            >
              how to measure your AI visibility
            </Link>{" "}
            and{" "}
            <Link
              href="/blog/how-to-get-your-tool-recommended-by-chatgpt-perplexity-google"
              className={linkClass}
            >
              how to get recommended by ChatGPT
            </Link>
            .
          </p>
        </Container>
      </PaperSection>
      <PaperCta
        index={6}
        title="Get Found on Google and in AI Answers"
        description="Content, docs and technical fixes that help developer tools rank on Google and get cited in AI answers."
      />
    </div>
  );
}
