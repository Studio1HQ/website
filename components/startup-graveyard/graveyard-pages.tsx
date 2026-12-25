import Link from "next/link";
import { Container } from "@/components/home/ui";
import { IndexBar, MUTED, PaperCta, PaperSection, SectionHead } from "@/components/paper/paper-sections";
import { FaqBand } from "@/components/paper/brand-bands";
import {
  BiggestBurns,
  CiteDataset,
  CreditsBanner,
  DeathsByYear,
  GraveyardRecord,
  InMemoriam,
} from "@/components/startup-graveyard/graveyard-extras";
import { FailurePatterns, type PatternExamples } from "@/components/startup-graveyard/failure-patterns";
import { GoogleDirectory } from "@/components/startup-graveyard/google-directory";
import { FAILURE_PATTERNS } from "@/lib/startup-failure-patterns";
import { StartupsDirectory } from "@/components/startup-graveyard/startups-directory";
import { GRAVEYARD, GRAVEYARD_PATH, formatMoney, type GraveyardCause } from "@/lib/ai-startup-graveyard";
import {
  ALL_GRAVES,
  GOOGLE_AS_GRAVES,
  GOOGLE_GRAVEYARD,
  GOOGLE_GRAVEYARD_CSV_PATH,
  GOOGLE_GRAVEYARD_PATH,
  STARTUP_GRAVEYARD,
  STARTUP_GRAVEYARD_CSV_PATH,
  STARTUP_GRAVEYARD_JSON_PATH,
  STARTUP_GRAVEYARD_PATH,
  STATUS_LABELS,
  averageLifespan,
  decadeOf,
  graveGroup,
  biggestBurns,
  diedIn,
  formatMonth,
  yearOf,
  getStartupCategory,
  googleGraveyardSummary,
  sortGoogleProducts,
  sortGraveStartups,
  startupCategoryPageSlugs,
  startupCategoryPath,
  startupGraveyardSummary,
  type GraveStartup,
  type StartupCategory,
} from "@/lib/startup-graveyard";
import { CREDITS_PATH } from "@/lib/startup-credits";
import { PAPER_SCOPE } from "@/lib/paper";
import { breadcrumbJsonLd, faqPageJsonLd, ORGANIZATION_ID, pageUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

const list = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/** Counts for the three tabs, from the live data. */
export function graveyardTabCounts() {
  return {
    all: ALL_GRAVES.length,
    ai: GRAVEYARD.startups.length,
    google: GOOGLE_GRAVEYARD.products.length,
  };
}

function JsonLd({ items }: { items: object[] }) {
  return (
    <>
      {items.map((json, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
      ))}
    </>
  );
}

function Method({ steps }: { steps: string[] }) {
  return (
    <ol className={cn("grid gap-4 text-[15px] leading-[1.6]", MUTED)}>
      {steps.map((step, index) => (
        <li key={step} className="flex gap-4">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#141414] text-[12px] font-medium tabular-nums text-[#f4efe7]">
            {index + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export function startupsAnswer(startups: GraveStartup[], noun = "startups") {
  const summary = startupGraveyardSummary(startups);
  const biggest = summary.biggest.length
    ? ` Together they raised more than ${formatMoney(summary.totalFundingUsd)}; the best funded were ${list(
        summary.biggest.map((startup) => `${startup.name} (${formatMoney(startup.fundingUsd ?? 0)})`),
      )}.`
    : "";
  const span = summary.firstYear && summary.lastYear ? ` between ${summary.firstYear} and ${summary.lastYear}` : "";
  return `This graveyard lists ${summary.count} ${noun} that shut down (${summary.shutDown}), sold their team or product (${summary.acquired}) or pivoted (${summary.pivoted})${span}.${biggest} Open any startup for its lesson and a way to rebuild the idea today.`;
}

/** The All tab's summary: startups and Google products together. */
function combinedAnswer() {
  const startups = STARTUP_GRAVEYARD.startups;
  const summary = startupGraveyardSummary(startups);
  const lifespan = averageLifespan(ALL_GRAVES);
  const biggest = summary.biggest.length
    ? ` The startups raised more than ${formatMoney(summary.totalFundingUsd)}; the best funded were ${list(
        summary.biggest.map((startup) => `${startup.name} (${formatMoney(startup.fundingUsd ?? 0)})`),
      )}.`
    : "";
  return `This graveyard lists ${startups.length} tech startups that shut down, sold or pivoted, and ${GOOGLE_AS_GRAVES.length} products Google shut down, ${ALL_GRAVES.length} in all. Where we know when they started, they lasted ${lifespan.years} years on average.${biggest} Filter by AI, Google or other startups, or open one for its lesson.`;
}

/** Rows in the main page's HTML and in each page's structured data. */
const FIRST_ROWS = 25;

export function StartupGraveyardPage({ category }: { category?: StartupCategory }) {
  const all = STARTUP_GRAVEYARD.startups;
  const meta = category ? getStartupCategory(category) : undefined;
  // The All tab mixes in Google products; facts about failure use startups only.
  const startups = category ? all.filter((startup) => startup.category === category) : ALL_GRAVES;
  const real = category ? startups : all;
  const path = category ? startupCategoryPath(category) : STARTUP_GRAVEYARD_PATH;
  const summary = startupGraveyardSummary(real);
  const counts = Object.fromEntries(startupGraveyardSummary(all).categories);
  const pageSlugs = startupCategoryPageSlugs(all);
  // The main page sends its first page of rows; the category and Google pages
  // hold the rest, and the filters load the full JSON.
  const shown = category ? startups : sortGraveStartups(startups, "died").slice(0, FIRST_ROWS);
  const decades = [...new Set(startups.map((startup) => decadeOf(yearOf(startup.died))))].sort().reverse();
  const groupCounts = { ai: 0, google: 0, other: 0 };
  for (const startup of startups) groupCounts[graveGroup(startup)] += 1;
  const answer = category ? startupsAnswer(startups, meta?.noun) : combinedAnswer();
  const causes = [...summary.causes.entries()]
    .map(([tag, count]) => ({ tag: tag as GraveyardCause, count }))
    .sort((a, b) => b.count - a.count);
  const resurrect = sortGraveStartups(real, "funding").slice(0, 20);
  const lifespan = averageLifespan(startups);
  const patternExamples: PatternExamples = Object.fromEntries(
    FAILURE_PATTERNS.map((pattern) => {
      const matches = real.filter((startup) => pattern.causes.includes(startup.causeTag));
      return [
        pattern.slug,
        { count: matches.length, names: sortGraveStartups(matches, "funding").slice(0, 3).map((startup) => startup.name) },
      ];
    }),
  );
  const thisYear = yearOf(STARTUP_GRAVEYARD.updatedAt);
  const latest = sortGraveStartups(real, "died").slice(0, 3);
  const questions = [
    {
      question: "Why do startups fail?",
      answer: `Across the ${summary.count} ${meta?.noun ?? "startups"} here, the most common causes are ${list(
        causes.slice(0, 3).map((cause) => cause.tag.replace(/-/g, " ")),
      )}.`,
    },
    {
      question: "Which startups shut down most recently?",
      answer: `The most recent in this list are ${list(latest.map((startup) => `${startup.name} (${formatMonth(startup.died)})`))}.`,
    },
    {
      question: "What is the \"second life\" idea?",
      answer:
        "One line on what each startup teaches, and one way its idea could work today with newer technology, cheaper tools or a narrower market.",
    },
    {
      question: "Is there a list of only AI startups that failed?",
      answer: `Yes. The AI era tab tracks ${GRAVEYARD.startups.length} AI, agent and vibe coding startups since 2022 in more depth, and this list can be filtered to AI, Google or other startups.`,
    },
    {
      question: "Can I use this data?",
      answer: `Yes. The full list, with a source for every entry, is available as JSON at studio1hq.com${STARTUP_GRAVEYARD_JSON_PATH}. Please link back to this page if you use it.`,
    },
  ];
  const name = meta ? `${meta.label} startup graveyard` : "Startup Graveyard";

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      <JsonLd
        items={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name,
            description: answer,
            url: pageUrl(path),
            dateModified: STARTUP_GRAVEYARD.updatedAt,
            publisher: { "@id": ORGANIZATION_ID },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: real.length,
              itemListElement: sortGraveStartups(real, "died").slice(0, FIRST_ROWS).map((startup, index) => ({
                "@type": "ListItem",
                position: index + 1,
                item: {
                  "@type": "Organization",
                  name: startup.name,
                  ...(startup.domain ? { url: `https://${startup.domain}` } : {}),
                  description: `${startup.oneLiner}. ${STATUS_LABELS[startup.status]} in ${formatMonth(startup.died)}.`,
                  subjectOf: { "@type": "CreativeWork", name: startup.sourceTitle, url: startup.sourceUrl },
                },
              })),
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "Dataset",
            name: "Studio1 startup graveyard",
            description: "Startups that shut down, sold their team or pivoted, and products Google shut down, with dates, funding, causes and a source for every entry.",
            url: pageUrl(STARTUP_GRAVEYARD_PATH),
            dateModified: STARTUP_GRAVEYARD.updatedAt,
            license: "https://creativecommons.org/licenses/by/4.0/",
            creator: { "@id": ORGANIZATION_ID },
            distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: pageUrl(STARTUP_GRAVEYARD_JSON_PATH) },
          },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Startup graveyard", path: STARTUP_GRAVEYARD_PATH },
            ...(meta ? [{ name: meta.label, path }] : []),
          ]),
          faqPageJsonLd(questions),
        ]}
      />

      <StartupsDirectory
        startups={shown}
        total={startups.length}
        decades={decades}
        groupCounts={groupCounts}
        category={category}
        categoryCounts={counts}
        pageSlugs={pageSlugs}
        title={meta ? { lead: `${meta.label} startup`, accent: "graveyard" } : { lead: "The startup", accent: "graveyard" }}
        summary={answer}
        stats={[
          category
            ? { value: String(summary.count), label: "startups" }
            : { value: String(startups.length), label: "startups and products" },
          ...(summary.totalFundingUsd ? [{ value: formatMoney(summary.totalFundingUsd), label: "raised in total" }] : []),
          { value: String(summary.acquired), label: "acquired" },
          lifespan.known >= 10
            ? { value: `${lifespan.years} yrs`, label: "average lifespan" }
            : { value: String(summary.pivoted), label: "pivoted" },
        ]}
        causes={causes}
        tabCounts={graveyardTabCounts()}
        resurrect={resurrect}
        afterHero={
          category ? null : <InMemoriam index={1} year={thisYear} startups={diedIn(startups, thisYear)} />
        }
        indexOffset={category ? 0 : 1}
        beforeGraves={
          <>
            {category ? null : <FailurePatterns index={3} examples={patternExamples} />}
            {category ? null : (
              <GraveyardRecord index={4}>
                <BiggestBurns startups={biggestBurns(real)} />
                <DeathsByYear startups={startups} from={2010} highlightFrom={2022} highlightLabel="AI era, 2022 on" />
              </GraveyardRecord>
            )}
            <CreditsBanner />
          </>
        }
        gravesIndex={category ? 2 : 5}
      />

      <PaperSection id="about" tone="paper" className="pb-20 md:pb-24">
        <Container>
          <IndexBar index={category ? 3 : 6} name="How we build this list" aside={`Updated ${formatMonth(STARTUP_GRAVEYARD.updatedAt.slice(0, 7))}`} />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <div>
              <SectionHead
                title="What gets a startup listed"
                description="A confirmed shutdown, bankruptcy, sale or pivot, reported by the company itself or a reputable outlet."
              />
              <p className="mt-5 text-[15px] leading-[1.6]">
                Building something now? See the{" "}
                <Link href={CREDITS_PATH} className="font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]">
                  startup and AI credits you can still claim
                </Link>
                , or go deeper on the{" "}
                <Link href={GRAVEYARD_PATH} className="font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]">
                  AI startup graveyard
                </Link>
                .
              </p>
            </div>
            <Method
              steps={[
                "Each startup shows what it built, when it ended, how much it raised (when reported) and why it ended.",
                "Filter by cause, category, decade or status, or search by name.",
                "Second life gives the lesson and one way to try the idea again today.",
                "The full list, with a source for every startup, is in the JSON download.",
              ]}
            />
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
                        href={startupCategoryPath(slug)}
                        className="flex items-center justify-between rounded-[6px] bg-[#fbf9f5] px-4 py-3 text-[15px] font-medium ring-1 ring-inset ring-[#141414]/[0.06] transition-colors hover:bg-white"
                      >
                        {getStartupCategory(slug)?.label}
                        <span className="tabular-nums text-[#141414]/50">{counts[slug]}</span>
                      </Link>
                    </li>
                  ))}
                {category ? (
                  <li>
                    <Link href={STARTUP_GRAVEYARD_PATH} className="flex items-center justify-between rounded-[6px] bg-[#141414] px-4 py-3 text-[15px] font-medium text-[#f4efe7]">
                      The whole graveyard
                      <span className="tabular-nums opacity-60">{all.length}</span>
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
          ) : null}
          <CiteDataset
            name="Startup Graveyard"
            path={STARTUP_GRAVEYARD_PATH}
            jsonPath={STARTUP_GRAVEYARD_JSON_PATH}
            csvPath={STARTUP_GRAVEYARD_CSV_PATH}
            updatedAt={STARTUP_GRAVEYARD.updatedAt}
          />
        </Container>
      </PaperSection>

      <FaqBand questions={questions} subject="Startup graveyard" updated={formatMonth(STARTUP_GRAVEYARD.updatedAt.slice(0, 7))} />

      <PaperCta
        index={category ? 4 : 7}
        title="Building a devtool or AI product?"
        description="Studio1 helps devtool, AI and open-source teams get found, tried and adopted by developers."
      />
    </div>
  );
}

export function GoogleGraveyardPage() {
  const products = GOOGLE_GRAVEYARD.products;
  const summary = googleGraveyardSummary(products);
  const recent = sortGoogleProducts(products.filter((product) => !product.scheduled)).slice(0, 3);
  const upcoming = sortGoogleProducts(products.filter((product) => product.scheduled)).reverse().slice(0, 3);
  const answer = `Google has shut down at least ${summary.dead} apps, services and devices, and has announced the end of ${summary.scheduled} more. On average they lived about ${summary.averageYears} years.${
    recent.length ? ` The most recent closures include ${list(recent.map((product) => `${product.name} (${formatMonth(product.died)})`))}.` : ""
  }`;
  const questions = [
    {
      question: "How many products has Google shut down?",
      answer: `This list counts ${summary.dead} Google apps, services and hardware products that have been shut down, plus ${summary.scheduled} with an announced end date.`,
    },
    {
      question: "Which Google products are shutting down next?",
      answer: upcoming.length
        ? `Announced closures include ${list(upcoming.map((product) => `${product.name} (${formatMonth(product.died)})`))}.`
        : "There are no announced closures in the list right now.",
    },
    {
      question: "How long do Google products last before they're shut down?",
      answer: `Across the products here, the average lifespan from launch to shutdown is about ${summary.averageYears} years.`,
    },
    {
      question: "Why does this matter for developers?",
      answer:
        "If you build on a platform product, its shutdown becomes your migration. Check how long a product has existed, whether it has a paid tier and what replaced similar products before you depend on it.",
    },
  ];

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      <JsonLd
        items={[
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Products Google shut down",
            description: answer,
            url: pageUrl(GOOGLE_GRAVEYARD_PATH),
            dateModified: GOOGLE_GRAVEYARD.updatedAt,
            publisher: { "@id": ORGANIZATION_ID },
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: products.length,
              itemListElement: sortGoogleProducts(products).map((product, index) => ({
                "@type": "ListItem",
                position: index + 1,
                item: {
                  "@type": "CreativeWork",
                  name: product.name,
                  description: product.oneLiner,
                  subjectOf: { "@type": "CreativeWork", name: product.sourceTitle, url: product.sourceUrl },
                },
              })),
            },
          },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Startup graveyard", path: STARTUP_GRAVEYARD_PATH },
            { name: "Shut down by Google", path: GOOGLE_GRAVEYARD_PATH },
          ]),
          faqPageJsonLd(questions),
        ]}
      />
      <GoogleDirectory
        products={products}
        summary={answer}
        stats={[
          { value: String(summary.dead), label: "shut down" },
          { value: String(summary.scheduled), label: "announced" },
          { value: `${summary.averageYears} yrs`, label: "average lifespan" },
          { value: String(summary.ai), label: "AI products" },
        ]}
        tabCounts={graveyardTabCounts()}
      />
      <PaperSection id="about" tone="paper" className="pb-20 md:pb-24">
        <Container>
          <IndexBar index={2} name="How we build this list" aside={`Updated ${formatMonth(GOOGLE_GRAVEYARD.updatedAt.slice(0, 7))}`} />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <SectionHead
              title="What gets a product listed"
              description="A closure confirmed by Google or a news report, or a closing date Google has announced."
            />
            <Method
              steps={[
                "Each product shows what it did, when it launched and ended, and what replaced it, if anything.",
                "Announced closures stay marked until their end date passes.",
                "The full list, with a source for every product, is in the JSON download.",
              ]}
            />
          </div>
          <CiteDataset
            name="Products Google Shut Down"
            path={GOOGLE_GRAVEYARD_PATH}
            jsonPath={STARTUP_GRAVEYARD_JSON_PATH}
            csvPath={GOOGLE_GRAVEYARD_CSV_PATH}
            updatedAt={GOOGLE_GRAVEYARD.updatedAt}
          />
        </Container>
      </PaperSection>

      <FaqBand questions={questions} subject="Google graveyard" updated={formatMonth(GOOGLE_GRAVEYARD.updatedAt.slice(0, 7))} />

      <PaperCta
        index={3}
        title="Building a devtool or AI product?"
        description="Studio1 helps devtool, AI and open-source teams get found, tried and adopted by developers."
      />
    </div>
  );
}
