import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { Accent, IndexBar, MUTED, PaperCta, PaperSection } from "@/components/paper/paper-sections";
import { LaunchDirectory } from "@/components/launch-directories/launch-directory";
import { CARD, SmallLogo } from "@/components/startup-graveyard/graveyard-shared";
import {
  LAUNCH,
  LAUNCH_JSON_PATH,
  LAUNCH_PATH,
  PRICING_LABELS,
  getLaunchCategory,
  launchCategoryPageSlugs,
  launchCategoryPath,
  launchPicks,
  launchSummary,
  type LaunchCategory,
} from "@/lib/launch-directories";
import { withUtm } from "@/lib/startup-credits";
import { PAPER_SCOPE, PRINT } from "@/lib/paper";
import { breadcrumbJsonLd, faqPageJsonLd, ORGANIZATION_ID, pageUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

const linkClass = "font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]";

/** A launch week for a developer tool, in the order we'd run it. */
const PLAN = [
  {
    step: "Two weeks out",
    text: "List the tool on the directories that review slowly: AI and devtool directories, MCP registries and open-source lists. Their pages also show up in search and AI answers.",
  },
  {
    step: "Launch day",
    text: "Post a Show HN and launch on one platform with a daily leaderboard, such as Product Hunt, DevHunt or Peerlist. Spread other launch platforms over the following days rather than the same morning.",
  },
  {
    step: "The same week",
    text: "Share a useful post, not an announcement, in the subreddits and communities your users read, and pitch the newsletters that feature new tools.",
  },
  {
    step: "After launch",
    text: "Claim your profiles on review sites and startup databases, and ask early users for reviews once they have real experience with the product.",
  },
];

export function LaunchPage({ category }: { category?: LaunchCategory }) {
  const all = LAUNCH.sites;
  const meta = category ? getLaunchCategory(category) : undefined;
  const sites = category ? all.filter((site) => site.category === category) : all;
  const summary = launchSummary(sites);
  const counts = Object.fromEntries(launchSummary(all).categories);
  const pageSlugs = launchCategoryPageSlugs(all);
  const picks = category ? [] : launchPicks(all);
  const path = category ? launchCategoryPath(category) : LAUNCH_PATH;
  const answer = category
    ? `${meta!.intro} We list ${summary.count} ${meta!.noun}, each checked on its own site: ${summary.free} free, ${summary.freemium} free with paid options and ${summary.paid} paid.`
    : `This directory lists ${summary.count} places to launch or list a product, each checked on its own site, from launch platforms like Product Hunt, DevHunt and Peerlist to developer communities, AI and MCP directories, review sites and newsletters. ${summary.free} are free, and ${summary.devtool} are a good fit for developer tools.`;

  const questions = [
    {
      question: "Where should I launch a developer tool?",
      answer:
        "Start where developers already look: Hacker News (Show HN), one launch platform with a daily leaderboard such as Product Hunt, DevHunt or Peerlist, the subreddits your users read, and daily.dev. Then add devtool, AI or MCP directories that match your product, which keep sending traffic long after launch day.",
    },
    {
      question: "What are the best Product Hunt alternatives?",
      answer:
        "For developer tools, DevHunt and Peerlist Launchpad are the closest alternatives, and Uneed, Microlaunch and Fazier run similar launch days. Filter the list by launch platforms to compare price and how each launch works.",
    },
    {
      question: "Are these directories free?",
      answer: `Of the ${launchSummary(all).count} places here, ${launchSummary(all).free} are free, ${launchSummary(all).freemium} are free with paid options such as skipping a queue or a featured spot, and ${launchSummary(all).paid} are paid only. Each entry shows the price we saw on the site.`,
    },
    {
      question: "Do directory listings help SEO?",
      answer:
        "Some do. A listing can send referral traffic, show up in search for your product's category and give you a backlink. We mark a link as dofollow only when the site says so, and we leave it blank otherwise.",
    },
    {
      question: "Can I use this data?",
      answer: `Yes. The full list is available as JSON at studio1hq.com${LAUNCH_JSON_PATH}. Please link back to this page if you use it.`,
    },
  ];

  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Launch directories", path: LAUNCH_PATH },
    ...(meta ? [{ name: meta.label, path }] : []),
  ];

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {[
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: meta ? meta.title : "Where to launch a product",
          description: answer,
          url: pageUrl(path),
          dateModified: LAUNCH.updatedAt,
          publisher: { "@id": ORGANIZATION_ID },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: sites.length,
            itemListElement: sites.map((site, position) => ({
              "@type": "ListItem",
              position: position + 1,
              item: { "@type": "WebSite", name: site.name, url: site.url, description: site.oneLiner },
            })),
          },
        },
        breadcrumbJsonLd(crumbs),
        faqPageJsonLd(questions),
      ].map((json, position) => (
        <script key={position} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
      ))}

      <PaperPageHeader className="pb-14 pt-36 md:pb-20 md:pt-44">
        <Container>
          {meta ? (
            <nav aria-label="Breadcrumb" className="text-[13px] font-medium text-[#141414]/55">
              <Link href={LAUNCH_PATH} className="underline-offset-4 hover:underline">
                Launch directories
              </Link>
              <span aria-hidden> / </span>
              <span className="text-[#141414]">{meta.label}</span>
            </nav>
          ) : (
            <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">Studio1 / Launch directories</p>
          )}
          <h1 className="mt-6 max-w-[900px] text-[42px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[60px] md:text-[72px]">
            {meta ? (
              <>
                {meta.label} <Accent>to launch on</Accent>
              </>
            ) : (
              <>
                Where to <Accent>launch</Accent> your product
              </>
            )}
          </h1>
          <p className="mt-6 max-w-[680px] text-[17px] leading-[1.6] text-[#141414]/75">{answer}</p>
          <dl className="mt-9 grid max-w-[680px] grid-cols-2 gap-x-6 gap-y-5 border-t border-[#141414]/[0.12] pt-6 sm:grid-cols-4">
            {[
              { value: summary.count, label: "places checked" },
              { value: summary.free, label: "free" },
              { value: summary.devtool, label: "good for devtools" },
              { value: summary.dofollow, label: "dofollow stated" },
            ].map((stat) => (
              <div key={stat.label}>
                <dt className="text-[12.5px] text-[#141414]/55">{stat.label}</dt>
                <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </PaperPageHeader>

      {picks.length ? (
        <PaperSection id="start-here" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
          <Container>
            <IndexBar index={1} name="Start here for a devtool" aside="Our picks" />
            <ul role="list" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {picks.map((site) => (
                <li key={site.id} className={cn("flex flex-col p-5", CARD)}>
                  <span className="flex items-center gap-3">
                    <SmallLogo domain={site.domain} name={site.name} size={20} />
                    <span className="text-[17px] font-medium tracking-[-0.03em]">{site.name}</span>
                    <span className="ml-auto text-[12px] font-medium text-[#141414]/50">{PRICING_LABELS[site.pricing]}</span>
                  </span>
                  <span className={cn("mt-3 text-[14px] leading-[1.5]", MUTED)}>{site.howItWorks}</span>
                  <a
                    href={withUtm(site.submitUrl ?? site.url, "launch_directories")}
                    target="_blank"
                    rel="noopener"
                    className="mt-auto inline-flex items-center gap-1.5 self-start pt-4 text-[13.5px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                  >
                    {site.submitUrl ? "Submit" : "Visit"} <ArrowUpRight weight="bold" className="size-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </Container>
        </PaperSection>
      ) : null}

      <LaunchDirectory sites={sites} index={picks.length ? 2 : 1} category={category} categoryCounts={counts} />

      <PaperSection id="plan" tone="paper" className="pb-20 md:pb-24">
        <Container>
          <IndexBar index={picks.length ? 3 : 2} name="How to use this list" aside={`Updated ${LAUNCH.updatedAt}`} />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-16">
            <div>
              <h2 className="text-[30px] font-medium leading-[1.1] tracking-[-0.045em] md:text-[36px]">A launch week for a developer tool</h2>
              <p className={cn("mt-4 text-[15px] leading-[1.65]", MUTED)}>
                Submitting everywhere on the same day spreads your attention thin. This is the order we&apos;d use. For more detail,
                read our guides to{" "}
                <Link href="/blog/how-to-launch-on-hacker-news-show-hn" className={linkClass}>
                  Show HN
                </Link>
                ,{" "}
                <Link href="/blog/product-hunt-launch-playbook" className={linkClass}>
                  Product Hunt
                </Link>{" "}
                and{" "}
                <Link href="/blog/how-to-launch-a-developer-tool-on-x" className={linkClass}>
                  launching on X
                </Link>
                , or see how Studio1 runs a{" "}
                <Link href="/product-launch-service" className={linkClass}>
                  devtool launch
                </Link>
                .
              </p>
            </div>
            <ol className="grid gap-5">
              {PLAN.map((item, position) => (
                <li key={item.step} className="flex gap-4">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-medium tabular-nums text-white"
                    style={{ background: position === 1 ? PRINT : "#141414" }}
                  >
                    {position + 1}
                  </span>
                  <span className="text-[15px] leading-[1.6]">
                    <span className="font-medium">{item.step}.</span> <span className={MUTED}>{item.text}</span>
                  </span>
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
                        href={launchCategoryPath(slug)}
                        className="flex items-center justify-between rounded-[6px] bg-[#fbf9f5] px-4 py-3 text-[15px] font-medium ring-1 ring-inset ring-[#141414]/[0.06] transition-colors hover:bg-white"
                      >
                        {getLaunchCategory(slug)?.label}
                        <span className="tabular-nums text-[#141414]/50">{counts[slug]}</span>
                      </Link>
                    </li>
                  ))}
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
                    <span aria-hidden className="text-[20px] text-[#f97316] transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className={cn("mt-3 text-[15px] leading-[1.65]", MUTED)}>{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </PaperSection>

      <PaperCta
        index={picks.length ? 4 : 3}
        title="Launching a developer tool?"
        description="Studio1 plans and runs devtool launches across Hacker News, Product Hunt, Reddit, X and the communities your users read."
      />
    </div>
  );
}
