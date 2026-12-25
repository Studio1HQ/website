import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  GithubLogo,
  Megaphone,
  PenNib,
  RedditLogo,
  RocketLaunch,
  ShareNetwork,
  Sparkle,
  Trophy,
  UsersThree,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import Hero from "@/components/pages/services-hub/hero";
import { StoryLogos } from "@/components/pages/shared/service-story";
import {
  Accent,
  IndexBar,
  PaperCta,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import { PaperServiceFaq } from "@/components/pages/shared/paper-service-kit";
import { Container } from "@/components/home/ui";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { INK, PAPER_SCOPE, PRINT } from "@/lib/paper";
import { breadcrumbJsonLd, pageMetadata, pageUrl } from "@/lib/seo";
import { COMPARISONS } from "@/data/comparisons";
import { AGENCY_LISTS, agencyListPath } from "@/data/agency-lists";

const TITLE = "Developer Marketing Services for Devtools";
const DESCRIPTION =
  "Studio1 services for devtool teams: content, docs, video, DevRel, GitHub growth, creators, launches, Reddit, distribution, and AEO.";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/services",
    locale: DEFAULT_LOCALE,
    keywords: [
      "developer marketing services",
      "developer marketing agency",
      "DevRel agency services",
      "devtool marketing agency",
    ],
  });
}

type Service = {
  name: string;
  href: string;
  icon: Icon;
  description: string;
  /** One verified number from a case study; omitted when there is none. */
  proof?: { value: string; label: string };
};

const CONTENT: Service[] = [
  {
    name: "Technical Content Marketing",
    href: "/technical-content-marketing",
    icon: PenNib,
    description:
      "Engineer-written tutorials, integration guides, comparisons, and SEO articles.",
    proof: { value: "400+", label: "tutorials and guides written" },
  },
  {
    name: "Developer Video Production",
    href: "/developer-video-production",
    icon: VideoCamera,
    description:
      "Product demos, coding tutorials, Shorts, and demo projects developers can run.",
  },
  {
    name: "Documentation & DX Audits",
    href: "/developer-documentation-dx-audit",
    icon: BookOpenText,
    description:
      "Docs audits, onboarding reviews, and quickstarts that get developers to first success.",
    proof: { value: "2", label: "quickstart paths rebuilt for LiteLLM" },
  },
];

const GROWTH: Service[] = [
  {
    name: "Developer Relations & Growth",
    href: "/developer-relations-growth-campaigns",
    icon: UsersThree,
    description:
      "Developer advocacy, community programs, events, and creator campaigns.",
    proof: { value: "150+", label: "developers at a Memori meetup talk" },
  },
  {
    name: "Hackathons",
    href: "/hackathons",
    icon: Trophy,
    description:
      "Online and in-person hackathons that put your tool in developers' hands.",
  },
  {
    name: "GitHub Growth",
    href: "/github-growth-agency",
    icon: GithubLogo,
    description:
      "README and onboarding fixes, demos, and launches for open-source repos.",
    proof: { value: "12,000+", label: "GitHub stars for Memori" },
  },
  {
    name: "Influencer Management",
    href: "/influencer-marketing-agency",
    icon: Megaphone,
    description:
      "Developer creator campaigns, UGC programs, and launch amplification across social platforms.",
  },
  {
    name: "Product Launch",
    href: "/product-launch-service",
    icon: RocketLaunch,
    description:
      "Launch plans, demo videos, and launch-day support across developer channels.",
    proof: { value: "#3", label: "Product of the Day for Webcrumbs" },
  },
  {
    name: "Reddit Marketing",
    href: "/reddit-marketing-agency",
    icon: RedditLogo,
    description:
      "Subreddit research, technical posts, and launch threads developers upvote.",
    proof: { value: "304K+", label: "Reddit impressions for Entelligence AI" },
  },
  {
    name: "Content Distribution",
    href: "/developer-content-distribution",
    icon: ShareNetwork,
    description:
      "Every piece rebuilt for Reddit, X, LinkedIn, daily.dev, Dev.to, and YouTube.",
    proof: { value: "100K+", label: "OpenLore impressions in one month" },
  },
  {
    name: "SEO & AEO",
    href: "/aeo-agency",
    icon: Sparkle,
    description:
      "Content, docs and technical fixes that rank on Google and get cited by ChatGPT, Perplexity, and Google AI.",
    proof: {
      value: "Page 1",
      label: "Google ranking for Permit.io's RBAC guide",
    },
  },
];

/** Common situations, each pointing at the service to start with. */
const STARTING_POINTS: { situation: string; name: string; href: string }[] = [
  {
    situation: "Developers find you but don't get started",
    name: "Documentation & DX Audits",
    href: "/developer-documentation-dx-audit",
  },
  {
    situation: "Your open-source repo has stalled",
    name: "GitHub Growth",
    href: "/github-growth-agency",
  },
  {
    situation: "You're launching in the next two months",
    name: "Product Launch",
    href: "/product-launch-service",
  },
  {
    situation: "You want trusted developer voices behind a launch",
    name: "Influencer Management",
    href: "/influencer-marketing-agency",
  },
  {
    situation: "Google and AI answers send buyers to your competitors",
    name: "SEO and AEO",
    href: "/aeo-agency",
  },
];

const CARD = "rounded-[6px] bg-white/80 ring-1 ring-inset ring-[#141414]/10";

const SERVICES_FAQ = [
  {
    question: "What does a developer marketing agency do?",
    answer:
      "A developer marketing agency helps a company that sells to developers get found, tried and adopted. Studio1 does that with technical content, docs and DX audits, developer video, DevRel programs, launches, GitHub growth, creators, Reddit, distribution and AEO, written and run by engineers and developer advocates who know the stack.",
  },
  {
    question: "Which Studio1 service should we start with?",
    answer:
      "Start where developers drop off. If they find you but don't get started, begin with a docs and DX audit. If your repo has stalled, start with GitHub growth. If a launch is coming up, start with launch support. If Google and AI answers send buyers to your competitors, start with SEO and AEO. On a call, Studio1 maps your funnel and recommends one starting point.",
  },
  {
    question: "What is the difference between DevRel and developer marketing?",
    answer:
      "DevRel builds trust and long-term relationships with developers through education, community and feedback. Developer marketing turns that trust into adoption with positioning, content, launches and distribution, measured by signups and activation. Most devtool teams need both, which is why Studio1 runs them together.",
  },
  {
    question: "Can we combine Studio1 services?",
    answer:
      "Yes. Most Studio1 engagements combine two or three services that feed each other, such as technical content with distribution and AEO, or a DX audit followed by tutorials and a launch. We plan the combination around one goal so the work compounds instead of running as separate projects.",
  },
  {
    question: "Who does the work at Studio1?",
    answer:
      "Studio1's core team of engineers, developer advocates, writers, video producers and designers runs every engagement, with vetted technical writers joining when a project needs more hands or a specific stack. Technical pieces are written by people who run the code before it ships, and every engagement has one point of contact who keeps the work tied to your goals.",
  },
  {
    question: "How long until we see results?",
    answer:
      "It depends on the service. A launch or a DX fix can move signups and GitHub stars within weeks, while technical content, SEO and AEO compound over several months. Studio1 agrees on the metrics up front, such as activation, stars, inbound leads or AI citations, and reports against them.",
  },
  {
    question: "How does an engagement with Studio1 start?",
    answer:
      "Every engagement starts with a strategy call. We look at your product, where developers drop off and what you have tried, then propose a shape that fits: a focused sprint such as an audit, a monthly program for content and DevRel, or a launch project. Book a strategy call to get started.",
  },
];

function ServiceCard({ service }: { service: Service }) {
  const ServiceIcon = service.icon;
  return (
    <Link
      href={service.href}
      className={`group flex h-full flex-col gap-8 p-6 transition-colors hover:bg-white ${CARD}`}
    >
      <span className="flex items-start justify-between">
        <span
          className="flex size-11 items-center justify-center text-[#f4efe7]"
          style={{ background: INK }}
        >
          <ServiceIcon className="size-5" />
        </span>
        <ArrowUpRight
          weight="bold"
          className="size-4 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
        />
      </span>
      <span className="block">
        <span className="block text-[20px] font-medium leading-tight tracking-[-0.03em]">
          {service.name}
        </span>
        <span className="mt-2 block text-[14.5px] leading-[1.55] text-[#141414]/60">
          {service.description}
        </span>
      </span>
      {service.proof ? (
        <span className="mt-auto flex items-baseline gap-2 border-t border-[#141414]/10 pt-4">
          <span
            className="text-[22px] font-medium leading-none tracking-[-0.04em]"
            style={{ color: PRINT }}
          >
            {service.proof.value}
          </span>
          <span className="text-[13px] leading-snug text-[#141414]/60">
            {service.proof.label}
          </span>
        </span>
      ) : null}
    </Link>
  );
}

function ServiceGrid({ services }: { services: Service[] }) {
  return (
    <ul
      role="list"
      className="mt-10 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
    >
      {services.map((service) => (
        <li key={service.href} className="min-w-0">
          <ServiceCard service={service} />
        </li>
      ))}
    </ul>
  );
}

/** One card of links to comparison pages. */
function CompareLinks({
  title,
  links,
}: {
  title: string;
  links: { href: string; label: string }[];
}) {
  return (
    <div className={`px-6 pt-5 pb-2 ${CARD}`}>
      <h3 className="text-[15px] font-medium tracking-[-0.01em]">{title}</h3>
      <ul role="list" className="mt-2 divide-y divide-[#141414]/10">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="group flex items-center justify-between gap-4 py-3.5 text-[15px] text-[#141414]/75 transition-colors hover:text-[#141414]"
            >
              {link.label}
              <ArrowUpRight
                weight="bold"
                className="size-3.5 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                style={{ color: PRINT }}
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function ServicesPage() {
  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Studio1 services",
    itemListElement: [...CONTENT, ...GROWTH].map((service, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: service.name,
      url: pageUrl(service.href),
    })),
  };

  return (
    <div className="overflow-x-clip" style={PAPER_SCOPE}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemList) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Services", path: "/services" },
            ]),
          ),
        }}
      />

      <Hero />
      <StoryLogos />

      <PaperSection tone="paper" className="!pt-10 md:!pt-14">
        <Container>
          <IndexBar index={1} name="Content" aside="Write · Film · Document" />
          <SectionHead
            title={
              <>
                Content developers <Accent>learn from</Accent>
              </>
            }
            description="Tutorials, docs, and video that explain your product the way developers evaluate it."
          />
          <ServiceGrid services={CONTENT} />
        </Container>
      </PaperSection>

      <PaperSection tone="paper" className="!pt-0">
        <Container>
          <IndexBar
            index={2}
            name="Growth"
            aside="Community · GitHub · Creators · Launches · AI answers"
          />
          <SectionHead
            title={
              <>
                Growth where developers <Accent>already look</Accent>
              </>
            }
            description="Communities, GitHub, creators, launches, Reddit, and AI answers: the places developers find and choose tools."
          />
          <ServiceGrid services={GROWTH} />
        </Container>
      </PaperSection>

      <PaperSection id="where-to-start" tone="paper" className="!pt-0">
        <Container>
          <IndexBar index={3} name="Where to start" />
          <ul
            role="list"
            className={`mt-8 divide-y divide-[#141414]/10 px-6 ${CARD}`}
          >
            {STARTING_POINTS.map((point) => (
              <li key={point.href}>
                <Link
                  href={point.href}
                  className="group flex flex-col gap-1 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <span className="text-[16px] text-[#141414]/70">
                    {point.situation}
                  </span>
                  <span className="flex items-center gap-1.5 text-[15px] font-medium">
                    {point.name}
                    <ArrowUpRight
                      weight="bold"
                      className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                      style={{ color: PRINT }}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </PaperSection>

      <PaperSection id="compare" tone="paper" className="!pt-0">
        <Container>
          <IndexBar index={4} name="Compare" aside="Agencies, side by side" />
          <SectionHead
            title={
              <>
                Weighing us against <Accent>other agencies</Accent>
              </>
            }
            description="Side-by-side comparisons and ranked lists. Every other agency's facts come from its own website."
          />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <CompareLinks
              title="Studio1 vs other agencies"
              links={COMPARISONS.map((comparison) => ({
                href: `/compare/${comparison.slug}`,
                label: `Studio1 vs ${comparison.competitor}`,
              }))}
            />
            <CompareLinks
              title="Agency lists, compared"
              links={AGENCY_LISTS.map((list) => ({
                href: agencyListPath(list),
                label: list.heading.join(" "),
              }))}
            />
          </div>
        </Container>
      </PaperSection>

      <PaperSection tone="paper">
        <Container>
          <PaperServiceFaq
            index={5}
            subtitle="Common questions about Studio1's developer marketing and DevRel services."
            items={SERVICES_FAQ}
          />
          <p className="mt-8 text-center text-[15px] text-[var(--p-muted)]">
            New to the topic? Read{" "}
            <Link
              href="/blog/what-is-developer-marketing"
              className="font-medium text-[var(--p-fg)] underline decoration-[#f97316] underline-offset-4"
            >
              what developer marketing is
            </Link>{" "}
            and{" "}
            <Link
              href="/blog/devrel-vs-developer-marketing"
              className="font-medium text-[var(--p-fg)] underline decoration-[#f97316] underline-offset-4"
            >
              how it differs from DevRel
            </Link>
            .
          </p>
        </Container>
      </PaperSection>

      <PaperCta
        title="Not Sure Which Service Fits?"
        description="Tell us where developers drop off, and we'll suggest where to start."
      />
    </div>
  );
}
