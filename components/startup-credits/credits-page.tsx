import Link from "next/link";
import { Container } from "@/components/home/ui";
import {
  IndexBar,
  MUTED,
  PaperCta,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import { CreditsDirectory } from "@/components/startup-credits/credits-directory";
import {
  CREDITS,
  CREDITS_JSON_PATH,
  CREDITS_PATH,
  categoryPageSlugs,
  categoryPath,
  creditsSummary,
  liveSeasonalOffers,
  featuredPrograms,
  formatCreditDate,
  formatUsd,
  getCreditCategory,
  programFacets,
  sortPrograms,
  type CreditCategory,
  type CreditProgram,
} from "@/lib/startup-credits";
import { PAPER_SCOPE } from "@/lib/paper";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  ORGANIZATION_ID,
  pageUrl,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

const list = (items: string[]) =>
  items.length <= 1
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

const named = (programs: CreditProgram[]) =>
  programs.map((program) =>
    program.valueUsd
      ? `${program.company} (up to ${formatUsd(program.valueUsd)})`
      : program.company,
  );

/** The page's opening answer, written from the data so it never drifts. */
export function creditsAnswer(programs: CreditProgram[], label?: string) {
  const summary = creditsSummary(programs);
  const scope = label ? `${label.toLowerCase()} credit programs` : "free credit programs";
  const largest = summary.largest.length
    ? ` The largest are ${list(named(summary.largest))}.`
    : "";
  return `This directory lists ${summary.count} ${scope} from ${summary.companies} companies that are open right now.${largest} ${summary.selfServe} of them take applications directly, with no VC or accelerator needed.`;
}

function faqs(programs: CreditProgram[], category?: CreditCategory) {
  const summary = creditsSummary(programs);
  const label = category ? getCreditCategory(category)?.label : undefined;
  const direct = sortPrograms(
    programs.filter((program) => !program.needsPartner && program.valueUsd),
    "value",
  ).slice(0, 4);
  const updated = formatCreditDate(CREDITS.updatedAt);
  const items = [
    {
      question: label
        ? `Which companies give free ${label.toLowerCase()} credits?`
        : "Which companies give free startup credits?",
      answer: `${summary.count} programs from ${summary.companies} companies are open as of ${updated}. The largest are ${list(named(summary.largest)) || "listed above"}. Use the filters to narrow by use case, value and who can apply.`,
    },
    {
      question: "Do I need VC funding or an accelerator to get credits?",
      answer: `No. ${summary.selfServe} of the ${summary.count} programs here take applications directly${direct.length ? `, including ${list(named(direct))}` : ""}. Bigger tiers often need a VC, accelerator or partner perk portal; those programs are marked "Needs VC or accelerator".`,
    },
    {
      question: "Can I stack credits from different companies?",
      answer:
        "Usually yes. Programs from different companies are independent, so a startup can hold cloud, AI and database credits at the same time. Most programs don't allow two tiers of the same program at once, and credits usually expire after 12 to 24 months, so apply when you're ready to use them.",
    },
    {
      question: "How often is this list updated?",
      answer: `We check every program on its official page and update the list regularly. Programs that close or stop taking applications are removed. The last update was ${updated}, and each program shows the date it was last updated.`,
    },
    {
      question: "Can I use this data?",
      answer: `Yes. The full list is available as JSON at studio1hq.com${CREDITS_JSON_PATH}. Please link back to this page if you use it.`,
    },
  ];
  return items;
}

export function CreditsPage({ category }: { category?: CreditCategory }) {
  const all = CREDITS.programs;
  const meta = category ? getCreditCategory(category) : undefined;
  const programs = category
    ? all.filter((program) => program.category === category)
    : all;
  const path = category ? categoryPath(category) : CREDITS_PATH;
  const summary = creditsSummary(programs);
  const counts = Object.fromEntries(programFacets(all).categories);
  const pageSlugs = categoryPageSlugs(all);
  const questions = faqs(programs, category);
  const name = meta ? meta.title : "Free Startup Credits and AI Credits";

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description: creditsAnswer(programs, meta?.label),
    url: pageUrl(path),
    dateModified: CREDITS.updatedAt,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: programs.length,
      itemListElement: sortPrograms(programs, "value").map((program, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "Offer",
          name: program.program,
          description: program.valueText,
          url: program.url,
          price: 0,
          priceCurrency: "USD",
          offeredBy: {
            "@type": "Organization",
            name: program.company,
            url: `https://${program.domain}`,
          },
        },
      })),
    },
  };
  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "Studio1 free startup and AI credits directory",
    description:
      "Free credit programs for startups, AI builders and open-source teams, with the official link, value, eligibility and the date each was last updated.",
    url: pageUrl(CREDITS_PATH),
    dateModified: CREDITS.updatedAt,
    license: "https://creativecommons.org/licenses/by/4.0/",
    creator: { "@id": ORGANIZATION_ID },
    distribution: {
      "@type": "DataDownload",
      encodingFormat: "application/json",
      contentUrl: pageUrl(CREDITS_JSON_PATH),
    },
  };
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Startup credits", path: CREDITS_PATH },
    ...(meta ? [{ name: meta.label, path }] : []),
  ];

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {[collectionJsonLd, datasetJsonLd, breadcrumbJsonLd(crumbs), faqPageJsonLd(questions)].map(
        (json, index) => (
          <script
            key={index}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }}
          />
        ),
      )}

      <CreditsDirectory
        programs={programs}
        categoryCounts={counts}
        pageSlugs={pageSlugs}
        category={category}
        title={
          meta
            ? { lead: meta.h1.replace(/ credits$/, ""), accent: "credits" }
            : { lead: "Free startup & AI", accent: "credits" }
        }
        summary={`${meta ? `${meta.intro} ` : ""}${creditsAnswer(programs, meta?.label)}`}
        stats={[
          { value: String(summary.count), label: "open programs" },
          { value: String(summary.companies), label: "companies" },
          ...(summary.totalUsd
            ? [{ value: formatUsd(summary.totalUsd), label: "in published credits" }]
            : []),
          { value: String(summary.selfServe), label: "no VC needed" },
        ]}
        updatedAt={CREDITS.updatedAt}
        receipt={sortPrograms(
          programs.filter((program) => program.valueUsd),
          "value",
        ).slice(0, 5)}
        totalUsd={summary.totalUsd}
        seasonal={liveSeasonalOffers()}
        spotlight={category ? [] : featuredPrograms()}
        featured={sortPrograms(
          programs.filter((program) => !program.needsPartner && program.valueUsd),
          "value",
        ).slice(0, category ? 3 : 6)}
      />

      <PaperSection id="how-we-update" tone="paper" className="pb-20 md:pb-24">
        <Container>
          <IndexBar index={category ? 3 : 5} name="How we keep this updated" aside={`Updated ${formatCreditDate(CREDITS.updatedAt)}`} />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <div>
              <SectionHead
                title="Only programs that are open today"
                description="Every program links to the company's own page, not a reseller or a referral form."
              />
              <p className="mt-5 text-[15px] leading-[1.6]">
                New to credits? Read our guide to{" "}
                <Link
                  href="/blog/ship-saas-for-free-startup-credits"
                  className="font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  shipping a SaaS for free with startup and AI credits
                </Link>
                .
              </p>
            </div>
            <ol className={cn("grid gap-4 text-[15px] leading-[1.6]", MUTED)}>
              {[
                "We start from every program we can find across public directories and company pages.",
                "Each one is checked on the company's official page: that it's open, what it's worth, who can apply and how.",
                "Programs that have closed, paused or moved to a waitlist are removed, not marked.",
                "Each listing shows the date it was last updated, and the whole list is downloadable as JSON.",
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
              <h2 className="text-[22px] font-medium tracking-[-0.035em]">
                Browse by category
              </h2>
              <ul role="list" className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {pageSlugs
                  .filter((slug) => slug !== category)
                  .map((slug) => {
                    const option = getCreditCategory(slug)!;
                    return (
                      <li key={slug}>
                        <Link
                          href={categoryPath(slug)}
                          className="flex items-center justify-between rounded-[6px] bg-[#fbf9f5] px-4 py-3 text-[15px] font-medium ring-1 ring-inset ring-[#141414]/[0.06] transition-colors hover:bg-white"
                        >
                          {option.title}
                          <span className="tabular-nums text-[#141414]/50">{counts[slug]}</span>
                        </Link>
                      </li>
                    );
                  })}
                {category ? (
                  <li>
                    <Link
                      href={CREDITS_PATH}
                      className="flex items-center justify-between rounded-[6px] bg-[#141414] px-4 py-3 text-[15px] font-medium text-[#f4efe7]"
                    >
                      All startup credits
                      <span className="tabular-nums opacity-60">{all.length}</span>
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
          ) : null}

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
        index={3}
        title="Got the credits? Now get developers."
        description="Studio1 helps devtool, AI and open-source teams get found, tried and adopted by developers."
      />
    </div>
  );
}
