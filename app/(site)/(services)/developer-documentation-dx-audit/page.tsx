import Link from "next/link";
import Process from "@/components/pages/docs-as-a-service/process";
import React from "react";
import type { Metadata } from "next";
import Hero from "@/components/pages/docs-as-a-service/hero";
import Services from "@/components/pages/docs-as-a-service/services";
import type { FAQItem } from "@/components/landing/faq";
import { Container } from "@/components/home/ui";
import { PaperSection } from "@/components/paper/paper-sections";
import { PaperServiceFaq } from "@/components/pages/shared/paper-service-kit";
import { PAPER_SCOPE } from "@/lib/paper";
import {
  StoryCards,
  StoryAnswer,
  StoryLogos,
  StoryProof,
} from "@/components/pages/shared/service-story";
import { PaperCta } from "@/components/paper/paper-sections";
import { breadcrumbJsonLd, pageMetadata, serviceJsonLd } from "@/lib/seo";
import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { publicCaseStudies } from "@/constants/case-study-visibility";
import { DX_AUDIT } from "@/lib/pricing";
import { PricingTeaser } from "@/components/pricing/pricing-teaser";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({
    locale: DEFAULT_LOCALE,
    namespace: "Metadata.services.docs",
  });

  return pageMetadata({
    title: t("title", { price: DX_AUDIT.price }),
    description: t("description", { price: DX_AUDIT.price }),
    path: "/developer-documentation-dx-audit",
    locale: DEFAULT_LOCALE,
    keywords: [
      "docs as a service",
      "docs audit",
      "developer documentation",
      "DX improvements",
      "API documentation",
      "developer experience audit",
    ],
  });
}

const lowerFirst = (text: string) => text[0].toLowerCase() + text.slice(1);

const docsFaqItems: FAQItem[] = [
  {
    question: "How much does a developer experience audit cost?",
    answer: `A Studio1 DX audit costs ${DX_AUDIT.price}, fixed, and takes ${DX_AUDIT.turnaround} from access to the readout call. Payment is ${DX_AUDIT.payment}. It covers ${DX_AUDIT.scope.map(lowerFirst).join("; ")}. You get ${DX_AUDIT.deliverables.map(lowerFirst).join("; ")}. Not included: ${lowerFirst(DX_AUDIT.excluded)}`,
  },
  {
    question: "What do developer documentation and DX audit services include?",
    answer:
      "Three connected workstreams: a docs audit, documentation work (editing existing pages and writing missing ones from scratch), and developer experience improvements across docs, APIs, SDKs, onboarding, dashboards, and developer-facing product surfaces. You can start with any one or run them together.",
  },
  {
    question: "What does a docs audit deliver?",
    answer:
      "A friction log from walking your main developer path as a new developer, a prioritized findings report, a fix roadmap ranked by impact and effort, and a 45 to 60 minute readout call. The goal is faster time-to-first-success.",
  },
  {
    question: "Can you find the friction in our docs before we commit to a rewrite?",
    answer: `Yes, that's what the DX audit is for. We walk your main developer path as a new developer, from landing page and signup to the first working request, and log every point where people get stuck. You get the findings ranked by impact and effort, so you know what to rewrite first and what to leave alone. It costs ${DX_AUDIT.price} and takes ${DX_AUDIT.turnaround}.`,
  },
  {
    question: "Who writes the documentation?",
    answer:
      "Engineers and technical writers matched to your stack. Every page includes real code examples, goes through technical review, and incorporates your team's feedback before it is considered done.",
  },
  {
    question: "What counts as a DX improvement?",
    answer:
      "Anything that shortens or clarifies the path to first success: clearer onboarding, API key setup, SDK examples, docs navigation, dashboard flows, playground behavior, error states, developer-facing landing-page clarity, and follow-up reviews tied to activation signals.",
  },
  {
    question: "Do you do landing page copywriting?",
    answer:
      "Not as a pure marketing copywriting service. We review landing pages from the developer perspective: whether the product is technically clear, whether docs and SDK paths are easy to find, and whether the path from interest to first request makes sense.",
  },
  {
    question: "Can you work inside our existing docs site?",
    answer:
      "Yes. We write for Mintlify, Docusaurus, GitBook, custom Next.js docs, and similar setups. We match your information architecture and contribution process rather than forcing a new tool.",
  },
  {
    question: "How is this different from technical content marketing?",
    answer:
      "Blog content is for discovery on the open web. Docs are product surfaces: onboarding, reference, and task completion. We treat them as product work with activation and support metrics, not just traffic.",
  },
  {
    question: "How long does an engagement take?",
    answer:
      `The DX audit takes ${DX_AUDIT.turnaround} from access to the readout call. Documentation and DX improvements then ship against the roadmap on a steady cadence, scoped to your product's surface area.`,
  },
  {
    question: "How do you measure success?",
    answer:
      "We look at time-to-first-success, docs usefulness and search, support ticket themes, and activation steps tied to documented flows. Reports stay tied to the friction you asked us to remove.",
  },
];

const docsWorkstreams = [
  {
    title: "Editing existing documentation",
    description:
      "If your docs already exist, we improve structure, clarity, accuracy, examples, and developer flow without forcing a full rewrite.",
    points: [
      "Rewrite confusing pages",
      "Update stale SDK and API examples",
      "Improve navigation and information architecture",
      "Make quickstarts easier to complete",
    ],
  },
  {
    title: "Writing docs from scratch",
    description:
      "For new products or new features, we can build the documentation foundation from a product walkthrough, API surface, SDK, or engineering notes.",
    points: [
      "Getting-started guides",
      "API and SDK references",
      "Concept pages",
      "How-to and integration guides",
    ],
  },
  {
    title: "Docs completeness audit",
    description:
      "We audit whether the docs cover the paths a developer needs: setup, authentication, SDK usage, API behavior, errors, integrations, and next steps.",
    points: [
      "Missing-page inventory",
      "Broken or outdated examples",
      "Reference coverage gaps",
      "Developer journey gaps",
    ],
  },
  {
    title: "Platform DX audit",
    description:
      "We review the developer experience beyond docs: dashboard flows, onboarding, API key setup, playgrounds, landing-page developer clarity, and handoff between product and docs.",
    points: [
      "Dashboard onboarding flow",
      "API key and first request path",
      "Playground and sample app clarity",
      "Developer-facing landing page accuracy",
    ],
  },
  {
    title: "Developer-perspective feedback",
    description:
      "We test the experience like a new developer, then turn friction into a prioritized roadmap your team can ship against.",
    points: [
      "Time-to-first-success review",
      "Support-ticket theme mapping",
      "Actionable findings report",
      "Priority roadmap for fixes",
    ],
  },
  {
    title: "Implementation support",
    description:
      "After the audit, we can write or edit the docs, update examples, restructure sections, and help your team keep the docs accurate as the product changes.",
    points: [
      "Docs editing and new pages",
      "Example and snippet updates",
      "Follow-up review cycles",
      "Contribution workflow guidance",
    ],
  },
];

const litellmProof = {
  company: "LiteLLM",
  category: "Docs & Developer Onboarding",
  href: "/case-studies/litellm",
  heroValue: "SDK + Gateway",
  heroLabel: "onboarding clarified",
  proof:
    "Studio1 revamped LiteLLM's docs across SDK and Gateway paths, added focused quickstarts, improved information architecture, and turned community questions into a DX feedback loop. ChatGPT now links the SDK Quickstart as the official guide for getting started.",
  stats: [
    { value: "ChatGPT", label: "links the SDK Quickstart" },
    { value: "SDK", label: "quickstart path" },
    { value: "Gateway", label: "quickstart path" },
    { value: "CEO", label: "public endorsement" },
  ],
};

const openloreProof = {
  company: "OpenLore",
  category: "DX Audit & Launch",
  href: "/case-studies/openlore",
  heroValue: "12x",
  heroLabel: "GitHub star growth in one month, from ~135 to 1,700+",
  proof:
    "Studio1 audited OpenLore's README, install path and docs, and the founders shipped the recommendations during the engagement. The README now leads with a one-line pitch and a diagram, followed by launch positioning, talks and community distribution.",
  stats: [
    { value: "README", label: "rebuilt from the audit" },
    { value: "1,700+", label: "GitHub stars" },
    { value: "#2", label: "trending in Go on Trendshift" },
  ],
  art: "/case-studies/openlore/openlore-readme-after.webp",
};

export default function Page() {
  const serviceSchema = serviceJsonLd({
    name: "Developer Documentation & DX Audit Services",
    description:
      "Developer documentation and DX audit services for devtool products: onboarding reviews, API clarity, quickstarts, reference docs, and a clearer path to first success.",
    path: "/developer-documentation-dx-audit",
    serviceType: "Developer Documentation, Docs Audit, and DX Improvements",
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
              {
                name: "Developer Documentation & DX Audit Services",
                path: "/developer-documentation-dx-audit",
              },
            ]),
          ),
        }}
      />
      <Hero />
      <StoryAnswer title="Studio1's docs and DX audits, in short">
        Studio1 audits and writes documentation for developer tools. In a DX
        audit we walk your product as a new developer, from landing page and
        signup to the first working request, and hand back a fix list ranked by
        impact and effort. The audit costs {DX_AUDIT.price}, fixed, and takes{" "}
        {DX_AUDIT.turnaround}. After that, we can write or fix the docs with
        you.
      </StoryAnswer>
      <StoryLogos />
      <Services />
      <StoryCards
        index={2}
        name="Documentation and DX scope"
        title="We improve the full developer path, not just the words"
        description="We edit docs, write missing pages, and audit developer journeys across docs, APIs, SDKs, dashboards, and onboarding."
        steps={docsWorkstreams}
        workflow="docs-dx.yml"
      />
      <Process index={3} />
      <PaperSection tone="paper" className="!pt-0 pb-10 md:pb-14">
        <Container>
          <PricingTeaser />
        </Container>
      </PaperSection>
      <StoryProof
        index={4}
        title="DX audits and docs that moved developer adoption"
        description="OpenLore started with a DX audit of its README, install and docs. LiteLLM rebuilt its docs around clear SDK and Gateway quickstarts."
        studies={publicCaseStudies([openloreProof, litellmProof])}
      />
      <PaperSection tone="paper">
        <Container>
          <PaperServiceFaq
            index={5}
            subtitle="Common questions about our developer documentation and DX audit services."
            items={docsFaqItems}
          />
          <p className="mt-8 text-center text-[15px] text-[var(--p-muted)]">
            Want the background? Read{" "}
            <Link
              href="/blog/what-a-dx-audit-covers"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              what a DX audit covers
            </Link>{" "}
            and{" "}
            <Link
              href="/blog/is-technical-writing-dead"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              what AI means for your docs
            </Link>
            .
          </p>
        </Container>
      </PaperSection>
      <PaperCta
        index={6}
        title="Get Developers to First Success Faster"
        description="Documentation audits, DX reviews, and docs improvements that get developers to first success with your product."
      />
    </div>
  );
}
