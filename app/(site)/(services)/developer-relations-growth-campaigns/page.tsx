import Process from "@/components/pages/devrel-as-a-service/process";
import React from "react";
import Impact from "@/components/sections/devrel-as-service/impact";
import Services from "@/components/sections/devrel-as-service/services";
import Team from "@/components/sections/devrel-as-service/team";
import DevRelPricing from "@/components/sections/devrel-as-service/pricing";
import type { Metadata } from "next";
import Hero from "@/components/pages/devrel-as-a-service/hero";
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
import Link from "next/link";
import { publicCaseStudies } from "@/constants/case-study-visibility";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({
    locale: DEFAULT_LOCALE,
    namespace: "Metadata.services.devrel",
  });

  return pageMetadata({
    title: t("title"),
    description: t("description"),
    path: "/developer-relations-growth-campaigns",
    locale: DEFAULT_LOCALE,
  });
}

const devrelFaqItems: FAQItem[] = [
  {
    question: "Can a startup get developer adoption without a DevRel team?",
    answer:
      "Yes. Most of the work a first DevRel hire does can be split up: engineers fix the first run and docs, founders answer in the communities where users already talk, and an outsourced DevRel team handles the content, demos, launches, and events. Studio1 runs that outsourced part for devtool teams. For Memori it took an open-source project from launch to 12,000+ GitHub stars.",
  },
  {
    question:
      "Should we hire an outsourced DevRel agency or an in-house advocate?",
    answer:
      "Hire in-house when you need one person to own the community for years and sit close to the product. Use an agency when you need writers, engineers, and community work running in weeks without hiring, onboarding, and managing each role, or for launches and defined pushes. Many teams combine both: an internal owner sets priorities and Studio1 ships the content, demos, and events.",
  },
  {
    question: "What does a DevRel and growth campaign service include?",
    answer:
      "Our developer relations and growth service covers community building, developer education, advocacy, project tutorials, product launches, organic distribution, creator collaborations, integrations, and event support. We operate as an embedded extension of your team.",
  },
  {
    question: "Do you offer managed community management for developer tools?",
    answer:
      "Yes. We set up, grow and support communities on Discord, Slack, GitHub Discussions and forums. That covers onboarding, replying to developers, AMAs and events, and passing what developers tell us back to your product team.",
  },
  {
    question: "What kind of community building do you do?",
    answer:
      "We help set up, grow, and support developer communities on Discord, Slack, GitHub Discussions, forums, Reddit, X, LinkedIn, and event channels. This includes onboarding flows, engagement programs, developer replies, feedback loops, AMAs, hackathons, and community partnerships.",
  },
  {
    question: "Can you run hackathons and developer events for us?",
    answer:
      "Yes. We run hackathons end to end: the challenge, promotion, mentors, judging and the report. Buildathon 2026, our own event, passed 500 registrations and 100 project submissions. We also help with meetups, student communities and event partnerships, especially across India.",
  },
  {
    question: "How do you measure DevRel success?",
    answer:
      "We look at community growth and engagement, content reach, developer adoption signals, event feedback, GitHub activity, and product feedback surfaced from community conversations.",
  },
  {
    question: "Can you work alongside our existing DevRel team?",
    answer:
      "Yes. Most of our engagements complement existing DevRel or marketing teams. Your team handles product positioning while we handle execution: community programs, campaign coordination, launch support, creator management, and distribution at scale.",
  },
  {
    question: "What is the onboarding process like?",
    answer:
      "We start with a discovery phase: we audit your existing developer programs, look at community engagement, and find the growth opportunities. Within the first two weeks, you get a written assessment and a DevRel roadmap built around your goals.",
  },
  {
    question: "Do you run growth campaigns and influencer programs?",
    answer:
      "Yes. We run multi-channel organic campaigns across X, LinkedIn, Reddit, YouTube, newsletters, and developer communities. For influencer management, we handle creator discovery, outreach, pricing, briefs, coordination, and reporting across X, LinkedIn, YouTube, and other relevant channels.",
  },
];

const devrelScope = [
  {
    title: "Embedded DevRel execution",
    description:
      "We can operate as a hands-on DevRel partner for product teams that need execution across content, community, open source, tutorials, and developer support.",
    points: [
      "Developer docs and technical content",
      "Project tutorials and walkthroughs",
      "Open-source maintenance support",
      "Community replies and feedback loops",
    ],
  },
  {
    title: "Integrations and partnerships",
    description:
      "We help identify integration opportunities, reach out to partner companies, coordinate collaboration, and turn ecosystem work into developer-facing tutorials.",
    points: [
      "Potential integration partner research",
      "Partner outreach and coordination",
      "Integration demos and examples",
      "Integration content and release support",
    ],
  },
  {
    title: "Community and hackathon partnerships",
    description:
      "We can support tech event, hackathon, student community, and developer community partnerships, especially across India where we have strong community access.",
    points: [
      "Hackathon collaboration support",
      "Student developer communities in India",
      "Meetup and event partnership outreach",
      "Community activation and follow-up",
    ],
  },
  {
    title: "Influencer management",
    description:
      "We manage developer creator campaigns end to end, from shortlisting creators to pricing, briefs, deliverables, and reporting.",
    points: [
      "X, LinkedIn, YouTube, and newsletter creators",
      "Creator discovery and vetting",
      "Pricing and negotiation support",
      "Campaign management and reporting",
    ],
  },
  {
    title: "One-month growth campaigns",
    description:
      "For launches or awareness pushes, we can run a campaign around one concrete technical story: a project, repo, tutorial, video, and social distribution.",
    points: [
      "Demo project or GitHub repo",
      "Technical blog or tutorial",
      "Project demo video",
      "Social posts across relevant channels",
    ],
  },
  {
    title: "Developer relations leadership support",
    description:
      "We help teams decide what to do next: which communities to enter, which partners to approach, what content to ship, and what signals to track.",
    points: [
      "DevRel roadmap and prioritization",
      "Community and channel strategy",
      "Partner and ecosystem mapping",
      "Growth and adoption reporting",
    ],
  },
];

const memoriProof = {
  company: "Memori",
  category: "Open-source Growth & DevRel",
  href: "/case-studies/memori",
  heroValue: "12,000+",
  heroLabel: "GitHub stars from launch",
  proof:
    "Studio1 supported Memori with early product-idea validation, community-led launches, thought leadership, demo content, live developer education, feedback loops, and selective developer collaborations.",
  stats: [
    { value: "50K+", label: "Reddit launch impressions" },
    { value: "100+", label: "developer comments" },
    { value: "150+", label: "meetup attendees" },
  ],
};

export default function DevRel() {
  const serviceSchema = serviceJsonLd({
    name: "Developer Relations & Growth Campaigns",
    description:
      "Developer relations and growth campaigns for developer products: advocacy, community programs, product launches, organic distribution, and influencer management.",
    path: "/developer-relations-growth-campaigns",
    serviceType: "Developer Relations and Growth Campaigns",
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
                name: "Developer Relations & Growth Campaigns",
                path: "/developer-relations-growth-campaigns",
              },
            ]),
          ),
        }}
      />
      <Hero />
      <StoryAnswer title="Studio1's DevRel service, in short">
        Studio1 is an outsourced DevRel agency for developer tools. One team of
        engineers and writers runs your content, demos, community, launches and
        events, either alongside your own DevRel team or before you hire one.
        With Studio1 running that work, Memori grew from its open-source launch
        to 12,000+ GitHub stars.
      </StoryAnswer>
      <StoryLogos />
      <Services />
      <StoryCards
        index={2}
        name="DevRel and growth scope"
        title="The execution layer behind developer adoption"
        description="We support docs, content, social, open-source, partnerships, hackathons, creator campaigns, launches, and feedback loops."
        steps={devrelScope}
        workflow="devrel-growth.yml"
      />
      <Process index={3} />
      <StoryProof
        index={4}
        title="Case studies from DevRel and growth work"
        description="Memori combined early product validation, demo agents, community education, feedback loops, and relevant developer collaborations."
        studies={publicCaseStudies([memoriProof])}
      />
      <PaperSection tone="paper">
        <Container>
          <PaperServiceFaq
            index={5}
            subtitle="Common questions about our developer relations and growth campaign services."
            items={devrelFaqItems}
          />
          <p className="mt-8 text-center text-[15px] text-[var(--p-muted)]">
            No DevRel hire yet? Read{" "}
            <Link
              href="/blog/developer-adoption-without-devrel-team"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              how to get developer adoption without a DevRel team
            </Link>{" "}
            or compare a{" "}
            <Link
              href="/blog/devrel-agency-vs-in-house-devrel-hire"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              DevRel agency with an in-house hire
            </Link>
            . Planning events? See{" "}
            <Link
              href="/blog/developer-event-marketing"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              what developer events cost and return
            </Link>
            , or start with{" "}
            <Link
              href="/blog/what-is-developer-marketing"
              className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              what developer marketing is
            </Link>
            .
          </p>
        </Container>
      </PaperSection>
      <PaperCta
        index={6}
        title="Need a DevRel Team Without the Hiring?"
        description="Developer advocacy, community growth, launch campaigns, organic distribution, and creator programs for developer products."
      />
      {/* <DevRelPricing /> */}
      {/* <PricingSection /> */}
      {/* <Team /> */}
    </div>
  );
}
