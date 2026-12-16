import Link from "next/link";
import { Container } from "@/components/home/ui";
import { IndexBar, MUTED, PaperCta, PaperSection, SectionHead } from "@/components/paper/paper-sections";
import { GraveyardDirectory } from "@/components/ai-startup-graveyard/graveyard-directory";
import {
  CAUSE_LABELS,
  GRAVEYARD,
  GRAVEYARD_JSON_PATH,
  GRAVEYARD_PATH,
  STATUS_LABELS,
  formatDied,
  formatGraveyardDate,
  formatMoney,
  getGraveyardCategory,
  graveyardCategoryPageSlugs,
  graveyardCategoryPath,
  graveyardFacets,
  graveyardSummary,
  sortStartups,
  type DeadStartup,
  type GraveyardCategory,
  type GraveyardCause,
} from "@/lib/ai-startup-graveyard";
import { CREDITS_PATH } from "@/lib/startup-credits";
import { graveyardTabCounts } from "@/components/startup-graveyard/graveyard-pages";
import {
  BiggestBurns,
  CiteDataset,
  CreditsBanner,
  DeathsByYear,
  GraveyardRecord,
  InMemoriam,
} from "@/components/startup-graveyard/graveyard-extras";
import { AI_GRAVEYARD_CSV_PATH, biggestBurns, diedIn, yearOf } from "@/lib/startup-graveyard";
import { PAPER_SCOPE } from "@/lib/paper";
import { breadcrumbJsonLd, faqPageJsonLd, ORGANIZATION_ID, pageUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

/** The posts that turn the graveyard into lessons for devtool founders. */
const LESSONS = [
  {
    href: "/blog/why-ai-startups-shut-down",
    title: "Why AI startups are shutting down: lessons from 43 that didn't make it",
    description: "Why they shut down, and a checklist for devtool founders.",
  },
  {
    href: "/blog/b2a-marketing-devtools-ai-agents",
    title: "B2A marketing: how to sell a devtool when your buyer is an AI agent",
    description: "How agents pick tools, what makes them give up, and what to change.",
  },
  {
    href: "/blog/how-to-price-ai-devtools",
    title: "How to price an AI devtool: tokens, credits and gross vs net revenue",
    description: "AI spend data, tokens vs credits, and gross vs net revenue.",
  },
];

const list = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** The page's opening answer, written from the data so it never drifts. */
export function graveyardAnswer(startups: DeadStartup[], noun?: string) {
  const summary = graveyardSummary(startups);
  const scope = noun ?? "AI, agent and vibe coding startups";
  const biggest = summary.biggest.length
    ? ` Together they raised more than ${formatMoney(summary.totalFundingUsd)}; the best funded were ${list(
        summary.biggest.map((startup) => `${startup.name} (${formatMoney(startup.fundingUsd ?? 0)})`),
      )}.`
    : "";
  const provider = summary.modelProvider
    ? ` ${summary.modelProvider} died after a model provider shipped the same feature.`
    : "";
  return `This graveyard lists ${summary.count} ${scope} that shut down (${summary.shutDown}), sold their team or product (${summary.acquired}) or pivoted (${summary.pivoted}) between ${summary.firstYear} and ${summary.lastYear}.${biggest}${provider} Flip any card to see why the idea might work now.`;
}

function faqs(startups: DeadStartup[]) {
  const summary = graveyardSummary(startups);
  const latest = summary.latest.map((startup) => `${startup.name} (${formatDied(startup.died)})`);
  return [
    {
      question: "Why are so many AI startups shutting down?",
      answer: `Of the ${summary.count} startups here, ${summary.modelProvider} lost their edge when a model provider or platform shipped the same feature, and others ran out of money, never found product–market fit, or sold their team to a bigger company. Thin products built on someone else's model are the most exposed.`,
    },
    {
      question: "Which AI startups shut down most recently?",
      answer: `The most recent in this list are ${list(latest)}.`,
    },
    {
      question: "What is an acqui-hire?",
      answer: `An acqui-hire is when a bigger company hires a startup's team, often licensing its technology, and the startup's product is wound down. ${summary.acquired} of the startups here ended that way, including some of the best funded.`,
    },
    {
      question: "What does \"second life\" mean on this page?",
      answer: `What each startup teaches, what has changed since it died (cheaper models, agents, MCP, voice and more), and one way to try the idea again today. ${summary.revivable} ideas are marked as worth reviving.`,
    },
    {
      question: "Can I use this data?",
      answer: `Yes. The full list, with the source for every entry, is available as JSON at studio1hq.com${GRAVEYARD_JSON_PATH}. Please link back to this page if you use it.`,
    },
  ];
}

export function GraveyardPage({ category }: { category?: GraveyardCategory }) {
  const all = GRAVEYARD.startups;
  const meta = category ? getGraveyardCategory(category) : undefined;
  const startups = category ? all.filter((startup) => startup.category === category) : all;
  const path = category ? graveyardCategoryPath(category) : GRAVEYARD_PATH;
  const summary = graveyardSummary(startups);
  const facets = graveyardFacets(startups);
  const counts = Object.fromEntries(graveyardFacets(all).categories);
  const pageSlugs = graveyardCategoryPageSlugs(all);
  const questions = faqs(startups);
  const name = meta ? meta.title : "AI Startup Graveyard";
  const answer = graveyardAnswer(startups, meta?.noun);
  const causes = [...facets.causes.entries()]
    .map(([tag, count]) => ({ tag: tag as GraveyardCause, count }))
    .sort((a, b) => b.count - a.count);
  const thisYear = yearOf(GRAVEYARD.updatedAt);
  const revivable = sortStartups(
    startups.filter((startup) => startup.worthReviving),
    "funding",
  );

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description: answer,
    url: pageUrl(path),
    dateModified: GRAVEYARD.updatedAt,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: startups.length,
      itemListElement: sortStartups(startups, "died").map((startup, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Organization",
          name: startup.name,
          url: `https://${startup.domain}`,
          description: `${startup.oneLiner}. ${STATUS_LABELS[startup.status]} in ${formatDied(startup.died)}: ${startup.cause}`,
          ...(startup.founded ? { foundingDate: String(startup.founded) } : {}),
          subjectOf: { "@type": "CreativeWork", name: startup.sourceTitle, url: startup.sourceUrl },
        },
      })),
    },
  };
  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Studio1 AI startup graveyard",
    description:
      "AI, agent, vibe coding and devtool startups that shut down, were acqui-hired or pivoted since 2022, with the date, funding raised, cause and a source for every entry.",
    url: pageUrl(GRAVEYARD_PATH),
    dateModified: GRAVEYARD.updatedAt,
    license: "https://creativecommons.org/licenses/by/4.0/",
    creator: { "@id": ORGANIZATION_ID },
    distribution: {
      "@type": "DataDownload",
      encodingFormat: "application/json",
      contentUrl: pageUrl(GRAVEYARD_JSON_PATH),
    },
  };
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "AI startup graveyard", path: GRAVEYARD_PATH },
    ...(meta ? [{ name: meta.label, path }] : []),
  ];

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {[collectionJsonLd, datasetJsonLd, breadcrumbJsonLd(crumbs), faqPageJsonLd(questions)].map((json, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
      ))}

      <GraveyardDirectory
        startups={startups}
        categoryCounts={counts}
        pageSlugs={pageSlugs}
        category={category}
        title={meta ? { lead: meta.h1, accent: "graveyard" } : { lead: "The AI startup", accent: "graveyard" }}
        summary={`${meta ? `${meta.intro} ` : ""}${answer}`}
        stats={[
          { value: String(summary.count), label: "startups" },
          ...(summary.totalFundingUsd ? [{ value: formatMoney(summary.totalFundingUsd), label: "raised in total" }] : []),
          { value: String(summary.acquired), label: "acquired" },
          { value: String(summary.revivable), label: "ideas worth reviving" },
        ]}
        revivable={revivable}
        causes={causes}
        tabCounts={graveyardTabCounts()}
        afterHero={category ? null : <InMemoriam index={1} year={thisYear} startups={diedIn(startups, thisYear)} />}
        indexOffset={category ? 0 : 1}
        beforeGraves={
          <>
            {category ? null : (
              <GraveyardRecord index={4}>
                <BiggestBurns startups={biggestBurns(startups)} />
                <DeathsByYear startups={startups} />
              </GraveyardRecord>
            )}
            <CreditsBanner />
          </>
        }
        gravesIndex={category ? undefined : 5}
      />

      <PaperSection id="lessons" tone="paper" className="pb-20 md:pb-24">
        <Container>
          <IndexBar index={category ? 3 : 6} name="Lessons for devtool founders" aside={`Updated ${formatGraveyardDate(GRAVEYARD.updatedAt)}`} />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <div>
              <SectionHead
                title="What devtool founders can learn"
                description="Most of these teams built something people wanted. What killed them was timing, cost, or a bigger company shipping the same thing."
              />
              <p className="mt-5 text-[15px] leading-[1.6]">
                Building now? See the{" "}
                <Link
                  href={CREDITS_PATH}
                  className="font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  startup and AI credits you can still claim
                </Link>
                .
              </p>
            </div>
            <ul role="list" className="grid gap-3">
              {LESSONS.map((lesson) => (
                <li key={lesson.href}>
                  <Link
                    href={lesson.href}
                    className="block rounded-[6px] bg-[#fbf9f5] px-5 py-4 ring-1 ring-inset ring-[#141414]/[0.06] transition-colors hover:bg-white"
                  >
                    <span className="block text-[16px] font-medium tracking-[-0.025em]">{lesson.title}</span>
                    <span className={cn("mt-1 block text-[14px] leading-[1.5]", MUTED)}>{lesson.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <SectionHead
              title="How we build this list"
              description="A confirmed shutdown, sale or pivot since 2022, reported by the company itself or a reputable outlet."
            />
            <ol className={cn("grid gap-4 text-[15px] leading-[1.6]", MUTED)}>
              {[
                "Each startup shows what it did, what happened, when, and how much it raised (when reported).",
                `Causes are tagged so you can filter them, including "${CAUSE_LABELS["killed-by-model-provider"]}", used only when a source ties the outcome to a provider shipping the same thing.`,
                "Flip a card for the lesson, what has changed since, and one way to try the idea today.",
                "The full list, with a source for every startup, is in the JSON download.",
              ].map((step, index) => (
                <li key={step} className="flex gap-4">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#141414] text-[12px] font-medium tabular-nums text-[#f4efe7]">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          {pageSlugs.length ? (
            <nav aria-label="Browse by category" className="mt-16">
              <h2 className="text-[22px] font-medium tracking-[-0.035em]">Browse by category</h2>
              <ul role="list" className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pageSlugs
                  .filter((slug) => slug !== category)
                  .map((slug) => (
                    <li key={slug}>
                      <Link
                        href={graveyardCategoryPath(slug)}
                        className="flex items-center justify-between rounded-[6px] bg-[#fbf9f5] px-4 py-3 text-[15px] font-medium ring-1 ring-inset ring-[#141414]/[0.06] transition-colors hover:bg-white"
                      >
                        {getGraveyardCategory(slug)?.label}
                        <span className="tabular-nums text-[#141414]/50">{counts[slug]}</span>
                      </Link>
                    </li>
                  ))}
                {category ? (
                  <li>
                    <Link
                      href={GRAVEYARD_PATH}
                      className="flex items-center justify-between rounded-[6px] bg-[#141414] px-4 py-3 text-[15px] font-medium text-[#f4efe7]"
                    >
                      The whole graveyard
                      <span className="tabular-nums opacity-60">{all.length}</span>
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
          ) : null}

          <CiteDataset
            name="AI Startup Graveyard"
            path={GRAVEYARD_PATH}
            jsonPath={GRAVEYARD_JSON_PATH}
            csvPath={AI_GRAVEYARD_CSV_PATH}
            updatedAt={GRAVEYARD.updatedAt}
          />

          <div className="mt-16 max-w-3xl">
            <h2 className="text-[30px] font-medium tracking-[-0.045em] md:text-[36px]">FAQ</h2>
            <div className="mt-6 divide-y divide-[#141414]/[0.1] border-y border-[#141414]/[0.1]">
              {questions.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium tracking-[-0.02em]">
                    <h3>{faq.question}</h3>
                    <span aria-hidden className="text-[20px] text-[#f97316] transition-transform group-open:rotate-45">+</span>
                  </summary>
                  <p className={cn("mt-3 text-[15px] leading-[1.65]", MUTED)}>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </PaperSection>

      <PaperCta
        index={category ? 4 : 7}
        title="Building a devtool or AI product?"
        description="Studio1 helps devtool, AI and open-source teams get found, tried and adopted by developers."
      />
    </div>
  );
}
