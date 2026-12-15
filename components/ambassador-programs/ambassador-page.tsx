import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle,
  Sparkle,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import {
  Accent,
  IndexBar,
  MUTED,
  PaperCta,
  PaperSection,
} from "@/components/paper/paper-sections";
import { Subscribe } from "@/components/community/join";
import { AmbassadorDirectory } from "@/components/ambassador-programs/ambassador-directory";
import { HeroDeck } from "@/components/ambassador-programs/hero-deck";
import { ProgramLogo } from "@/components/ambassador-programs/program-logo";
import {
  AMBASSADORS,
  AMBASSADORS_PATH,
  AMBASSADOR_TYPES,
  ambassadorSummary,
  closingSoon,
  formatCheckedDate,
  sortedPrograms,
} from "@/lib/ambassador-programs";
import { GRAIN, INK, PAPER_SCOPE, PRINT } from "@/lib/paper";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  ORGANIZATION_ID,
  pageUrl,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

/** What Studio1 ambassadors do and get. */
const STUDIO1_PERKS = [
  "Run meetups, workshops and hackathons on your campus or in your city, with Studio1 behind you",
  "First access to Studio1 hackathons, Builder House and the DevRel Cohort",
  "Swag, intros to the devtool teams we work with, and real DevRel work for your portfolio",
];

/** The page's opening answer, written from the data so it never drifts. */
export function ambassadorsAnswer() {
  const summary = ambassadorSummary();
  return `This page lists ${summary.count} ambassador, campus and creator programs from ${summary.companies} AI and developer-tool companies that are open right now. ${summary.students} are campus programs for students, and ${summary.paid} pay cash on top of credits, swag and early access. Every program links to the company's own page.`;
}

function faqs() {
  const summary = ambassadorSummary();
  const updated = formatCheckedDate(AMBASSADORS.updatedAt);
  return [
    {
      question: "What is an AI ambassador program?",
      answer:
        "A program where an AI or developer-tool company backs people who teach, build with and talk about its product: students who run campus clubs and workshops, creators who post tutorials, and community leaders who host meetups. In return you usually get free credits or paid plans, swag, early access to new models and features, and a direct line to the team. Some pay cash per post or as a stipend.",
    },
    {
      question: "Which AI ambassador programs are open right now?",
      answer: `${summary.count} programs from ${summary.companies} companies are open as of ${updated}. Use the filters to see the ones for students, creators, community leaders or any developer, or only the ones that pay cash.`,
    },
    {
      question: "Can students apply to AI ambassador programs?",
      answer: `Yes. ${summary.students} of the programs here are campus programs for students, and many of the others take anyone who builds and shares, students included. Each card says who can apply and where.`,
    },
    {
      question: "Do AI ambassador programs pay?",
      answer: `Most give credits, free plans, swag and early access rather than money. ${summary.paid} of the programs here also pay cash: per post, as a stipend or as event grants. Turn on "Pays cash" to see them.`,
    },
    {
      question: "Can I join more than one ambassador program?",
      answer:
        "Usually, yes: most programs don't ask for exclusivity, so you can represent several tools you actually use. Read each program's terms, since a few ask you not to promote direct competitors at the same time.",
    },
    {
      question: "How often is this list updated?",
      answer: `We check every program on the company's own page and remove the ones that close or stop taking applications. The last update was ${updated}, and each card shows when that program was checked.`,
    },
  ];
}

/** Studio1's own program, first on the page: a waitlist until it opens. */
function Studio1Ambassador() {
  return (
    <article
      id="studio1-ambassador"
      className="relative isolate scroll-mt-28 overflow-hidden rounded-[12px] px-6 py-9 text-[#f4efe7] shadow-[0_40px_80px_-40px_rgba(20,20,20,0.7)] sm:px-10 md:px-12 md:py-12"
      style={{ background: INK }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.16] mix-blend-screen"
        style={{ backgroundImage: GRAIN }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-24 -z-10 size-[420px] rounded-full opacity-40 blur-3xl"
        style={{
          background: `radial-gradient(circle, ${PRINT}, transparent 65%)`,
        }}
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-white"
              style={{ background: PRINT }}
            >
              <Sparkle weight="fill" className="size-3.5" /> Studio1 Ambassador
            </span>
            <span className="rounded-full px-3 py-1 text-[#f4efe7]/70 ring-1 ring-inset ring-white/15">
              Waitlist open
            </span>
          </p>
          <h2 className="mt-6 max-w-[560px] text-[32px] font-medium leading-[1.08] tracking-[-0.045em] sm:text-[40px]">
            Build the developer community <Accent>around you</Accent>, with
            Studio1.
          </h2>
          <ul
            role="list"
            className="mt-7 grid gap-3 text-[15px] leading-[1.55] text-[#f4efe7]/80"
          >
            {STUDIO1_PERKS.map((perk) => (
              <li key={perk} className="flex gap-3">
                <CheckCircle
                  weight="fill"
                  className="mt-0.5 size-5 shrink-0"
                  style={{ color: PRINT }}
                />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-[10px] bg-white/[0.06] p-6 ring-1 ring-inset ring-white/10 md:p-8">
          <p className="flex items-center gap-2 text-[15px] font-medium">
            <UsersThree
              weight="duotone"
              className="size-5"
              style={{ color: PRINT }}
            />{" "}
            Be first in when it opens
          </p>
          <p className="mt-2 text-[14px] leading-[1.6] text-[#f4efe7]/65">
            Students, creators and community leaders anywhere. Leave your email
            and we&apos;ll write when the first cohort opens.
          </p>
          <div className="mt-6">
            <Subscribe
              source="ambassador"
              action="Join the waitlist"
              done="You're on the waitlist. We'll email you when it opens."
            />
          </div>
        </div>
      </div>
    </article>
  );
}

export function AmbassadorPage() {
  const programs = sortedPrograms();
  const summary = ambassadorSummary();
  const questions = faqs();
  const answer = ambassadorsAnswer();
  const deadlines = closingSoon();

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "AI Ambassador Programs Open Right Now",
    description: answer,
    url: pageUrl(AMBASSADORS_PATH),
    dateModified: AMBASSADORS.updatedAt,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: programs.length,
      itemListElement: programs.map((program, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "WebPage",
          name: `${program.company}: ${program.program}`,
          description: program.perks,
          url: program.url,
        },
      })),
    },
  };
  const crumbs = [
    { name: "Home", path: "/" },
    { name: "Ambassador programs", path: AMBASSADORS_PATH },
  ];

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {[
        collectionJsonLd,
        breadcrumbJsonLd(crumbs),
        faqPageJsonLd(questions),
      ].map((json, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }}
        />
      ))}

      <PaperPageHeader className="pb-10 pt-36 md:pb-14 md:pt-44">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-40 top-24 -z-10 size-[620px] rounded-full opacity-[0.22] blur-3xl"
          style={{
            background: `radial-gradient(circle, ${PRINT}, transparent 62%)`,
          }}
        />
        <Container>
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-16">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-[13px] font-medium ring-1 ring-inset ring-[#141414]/10">
                <Sparkle
                  weight="duotone"
                  className="size-4"
                  style={{ color: PRINT }}
                />
                Updated {formatCheckedDate(AMBASSADORS.updatedAt)}
              </p>
              <h1 className="mt-7 max-w-[760px] text-[42px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[60px] md:text-[72px]">
                AI ambassador programs, <Accent>open right now</Accent>
              </h1>
              {/* Answer-first: the paragraph answer engines quote */}
              <p className="mt-6 max-w-[640px] text-[17px] leading-[1.6] text-[#141414]/75">
                {answer}
              </p>
              <dl className="mt-9 grid max-w-[640px] grid-cols-2 gap-x-6 gap-y-5 border-t border-[#141414]/[0.12] pt-6 sm:grid-cols-4">
                {[
                  { value: summary.count, label: "open programs" },
                  { value: summary.students, label: "for students" },
                  { value: summary.paid, label: "pay cash" },
                  { value: summary.global, label: "open worldwide" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[12.5px] text-[#141414]/55">
                      {stat.label}
                    </dt>
                    <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em] tabular-nums">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <HeroDeck programs={programs} />
          </div>
        </Container>
      </PaperPageHeader>

      <PaperSection
        id="studio1"
        tone="paper"
        className="!pt-2 pb-14 md:!pt-4 md:pb-16"
      >
        <Container>
          <IndexBar index={1} name="Our own" aside="Studio1 Ambassador" />
          <div className="mt-6">
            <Studio1Ambassador />
          </div>
        </Container>
      </PaperSection>

      <PaperSection id="programs" tone="paper" className="!pt-0 pb-20 md:pb-24">
        <Container>
          <IndexBar
            index={2}
            name="Every open program"
            aside={`${summary.count} programs · ${summary.companies} companies`}
          />
          {deadlines.length ? (
            <div className="mt-6 flex flex-col gap-3 rounded-[10px] bg-white/60 p-3 ring-1 ring-inset ring-[#141414]/[0.08] md:flex-row md:items-center">
              <p className="flex shrink-0 items-center gap-2 px-2 text-[13px] font-medium">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#f97316] opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-[#f97316]" />
                </span>
                Closing soon
              </p>
              <ul role="list" className="flex min-w-0 flex-1 flex-wrap gap-2">
                {deadlines.map((program) => (
                  <li key={program.id}>
                    <a
                      href={program.url}
                      target="_blank"
                      rel="noopener"
                      className="group inline-flex items-center gap-2.5 rounded-full bg-[#fbf9f5] py-1 pl-1 pr-3.5 text-[13px] ring-1 ring-inset ring-[#141414]/[0.08] transition-colors hover:bg-white"
                    >
                      <ProgramLogo
                        company={program.company}
                        domain={program.domain}
                        size={14}
                        className="rounded-full"
                      />
                      <span className="font-medium">{program.program}</span>
                      <span className="text-[#9a3412]">
                        closes {formatCheckedDate(program.closesOn!)}
                      </span>
                      <ArrowUpRight
                        weight="bold"
                        className="size-3 text-[#141414]/40 transition-transform group-hover:rotate-45"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-6">
            <AmbassadorDirectory programs={programs} />
          </div>
        </Container>
      </PaperSection>

      <PaperSection id="faq" tone="paper" className="!pt-0 pb-20 md:pb-24">
        <Container>
          <IndexBar
            index={3}
            name="How we keep this updated"
            aside={`Updated ${formatCheckedDate(AMBASSADORS.updatedAt)}`}
          />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
            <div>
              <h2 className="text-[30px] font-medium leading-[1.15] tracking-[-0.045em] md:text-[36px]">
                Only programs that are open today
              </h2>
              <p className={cn("mt-4 text-[15px] leading-[1.65]", MUTED)}>
                Every program is checked on the company&apos;s own page, not a
                listicle or a tweet. Closed or paused programs come off the
                list. Know one we missed? Write to{" "}
                <a
                  href="mailto:contact@studio1hq.com?subject=Ambassador%20program%20to%20add"
                  className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  contact@studio1hq.com
                </a>
                . Building a startup? See the{" "}
                <Link
                  href="/startup-credits"
                  className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  free startup and AI credits
                </Link>{" "}
                open right now.
              </p>
              <ul role="list" className="mt-6 flex flex-wrap gap-2 text-[13px]">
                {Object.values(AMBASSADOR_TYPES).map((type) => (
                  <li
                    key={type.label}
                    className="rounded-full bg-white/70 px-3 py-1 ring-1 ring-inset ring-[#141414]/10"
                  >
                    {type.label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="divide-y divide-[#141414]/[0.1] border-y border-[#141414]/[0.1]">
              {questions.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium tracking-[-0.02em]">
                    <h3>{faq.question}</h3>
                    <span
                      aria-hidden
                      className="text-[20px] text-[#f97316] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className={cn("mt-3 text-[15px] leading-[1.65]", MUTED)}>
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </Container>
      </PaperSection>

      <PaperCta
        index={4}
        title="Building an ambassador program of your own?"
        description="Studio1 helps devtool, AI and open-source teams find, train and grow the developers who champion them."
      />
    </div>
  );
}
