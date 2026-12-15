import { existsSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import { SealCheck, Sparkle } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import {
  IndexBar,
  PaperCta,
  PaperSection,
} from "@/components/paper/paper-sections";
import { StepEdge } from "@/components/ambassador-programs/step-edge";
import { display } from "@/components/ambassador-programs/display-font";
import { Subscribe } from "@/components/community/join";
import { AmbassadorDirectory } from "@/components/ambassador-programs/ambassador-directory";
import {
  AMBASSADORS,
  AMBASSADORS_PATH,
  ambassadorSummary,
  formatCheckedDate,
  sortedPrograms,
} from "@/lib/ambassador-programs";
import { PAPER_SCOPE, PRINT } from "@/lib/paper";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  ORGANIZATION_ID,
  pageUrl,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

/**
 * The Studio1 mascot, stepping out of the waitlist card. Saved with a
 * transparent background so it stands on the orange band.
 */
const MASCOT = "/assets/site/ambassador-mascot.webp";

/** Whether the mascot file is in place; the card lays out without it until then. */
const HAS_MASCOT = existsSync(path.join(process.cwd(), "public", MASCOT));

/** A soft orange tint, for the circle behind the Studio1 card's heading. */
const TINT = "#fde3cf";

/** The hero's soft charcoal, matching the dark navbar bar above it. */
const CHARCOAL = "#1c1c1e";

/** What Studio1 ambassadors do and get. */
const STUDIO1_PERKS = [
  {
    title: "Jobs and internships",
    body: "Internships and roles at Studio1 and our partner companies.",
  },
  {
    title: "First access to every event",
    body: "Early entry to Studio1 hackathons, Buildathons and cohorts.",
  },
  {
    title: "Real industry experience",
    body: "Work on live DevRel campaigns with the Studio1 team.",
  },
  {
    title: "Worldwide exposure",
    body: "Your work featured across Studio1's global community.",
  },
  {
    title: "Official certification",
    body: "A Studio1 Ambassador certificate for your CV and LinkedIn.",
  },
  {
    title: "Monthly goodies",
    body: "Swag, freebies and partner credits every month.",
  },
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
      className={cn(
        "relative scroll-mt-28 rounded-[14px] bg-white text-[#141414] shadow-[0_30px_70px_-45px_rgba(80,25,0,0.45)]",
      )}
    >
      {HAS_MASCOT ? (
        // The mascot steps out of the card's left edge, onto the orange band
        <Image
          src={MASCOT}
          alt="The Studio1 mascot, arms open"
          width={900}
          height={1620}
          className="pointer-events-none absolute bottom-0 -left-[70px] hidden w-[290px] select-none lg:block"
        />
      ) : null}
      <div
        className={cn(
          "grid gap-12 px-6 py-12 sm:px-10 md:px-14 md:py-16 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-12",
          HAS_MASCOT && "lg:pl-[240px]",
        )}
      >
        <div className="relative isolate pt-2">
          <span
            aria-hidden
            className="absolute -left-4 -top-6 -z-10 size-[200px] lg:-left-8 lg:-top-8 rounded-full md:size-[260px]"
            style={{ background: TINT }}
          />
          <h2
            className={cn(
              display.className,
              "text-[clamp(44px,5vw,80px)] uppercase leading-[0.94]",
            )}
          >
            <span className="mb-1 block text-[0.5em] tracking-[0.04em] text-[#141414]/70">
              About
            </span>
            the <span style={{ color: PRINT }}>Studio1 ambassador</span> program
          </h2>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2.5">
              <Image
                src="/assets/site/studio1-logo.svg"
                alt=""
                width={28}
                height={28}
                className="size-7"
              />
              <span className="text-[20px] font-medium tracking-[-0.04em]">
                Studio1
              </span>
            </p>
          </div>
          <p className="mt-6 text-[17px] leading-[1.6] text-[#141414]/80">
            A programme for students, creators and community leaders who want to
            build developer communities, with Studio1&apos;s team, partners and
            network behind them. Open worldwide.
          </p>
          <ul role="list" className="mt-8 grid gap-4">
            {STUDIO1_PERKS.map((perk) => (
              <li key={perk.title} className="flex gap-3.5">
                <SealCheck
                  weight="fill"
                  className="mt-0.5 size-[22px] shrink-0"
                  style={{ color: PRINT }}
                />
                <div>
                  <p className="text-[15.5px] font-medium tracking-[-0.02em]">
                    {perk.title}
                  </p>
                  <p className="mt-0.5 text-[14px] leading-[1.5] text-[#141414]/60">
                    {perk.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 [&_form>div]:mx-0 [&_form>div]:max-w-[520px] [&_input:-webkit-autofill]:[-webkit-text-fill-color:#141414] [&_input:-webkit-autofill]:[box-shadow:0_0_0_1000px_#fff_inset] [&_input]:rounded-full">
            <Subscribe
              source="ambassador"
              light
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

      {/* Hero: a full-width black band under the navbar */}
      <PaperPageHeader className="pb-0 pt-0">
        <div
          data-nav-dark
          className="relative pb-32 pt-36 text-[#f4efe7] md:pb-36 md:pt-44"
          style={{ background: CHARCOAL }}
        >
          <Container>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-4 py-1.5 text-[13px] font-medium ring-1 ring-inset ring-white/10">
              <Sparkle
                weight="fill"
                className="size-4"
                style={{ color: PRINT }}
              />
              Updated {formatCheckedDate(AMBASSADORS.updatedAt)}
            </p>
            <h1
              className={cn(
                display.className,
                "mt-6 text-[clamp(48px,8.4vw,128px)] uppercase leading-[0.9] tracking-[0.005em]",
              )}
            >
              AI ambassador programs{" "}
              <span style={{ color: PRINT }}>open right now</span>
            </h1>
            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
              {/* Answer-first: the paragraph answer engines quote */}
              <p className="max-w-[620px] text-[18px] leading-[1.6] text-[#f4efe7]/75 md:text-[20px]">
                {answer}
              </p>
              <div className="lg:text-right">
                <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                  <a
                    href="#studio1"
                    className="inline-flex items-center rounded-[8px] px-5 py-3 text-[15px] font-medium text-white transition-transform hover:-translate-y-0.5"
                    style={{ background: PRINT }}
                  >
                    Join the Studio1 waitlist
                  </a>
                  <a
                    href="#programs"
                    className="inline-flex items-center rounded-[8px] px-5 py-3 text-[15px] font-medium ring-[1.5px] ring-inset ring-white/40 transition-colors hover:bg-white/10"
                  >
                    Browse {summary.count} programs
                  </a>
                </div>
                <p className="mt-4 text-[13px] text-[#f4efe7]/50">
                  Every program checked on the company&apos;s own page ·{" "}
                  {summary.companies} companies
                </p>
              </div>
            </div>
          </Container>
        </div>
      </PaperPageHeader>

      {/* Studio1's own program */}
      <section
        id="studio1"
        className="relative z-10 scroll-mt-24 pb-24 pt-20 md:pb-28 md:pt-24"
        style={{ background: PRINT }}
      >
        <StepEdge
          colour={PRINT}
          direction="up"
          className="absolute inset-x-0 top-0 z-10 -translate-y-[calc(100%-1px)]"
        />
        <Container>
          <Studio1Ambassador />
        </Container>
        <StepEdge
          colour={PRINT}
          direction="down"
          className="absolute inset-x-0 bottom-0 translate-y-[calc(100%-1px)]"
        />
      </section>
      {/* Every program */}
      <PaperSection id="programs" tone="paper" className="!pt-0 pb-20 md:pb-24">
        <Container>
          <div className="pt-28 md:pt-32">
            <IndexBar
              index={2}
              name="Every open program"
              aside={`${summary.count} programs · ${summary.companies} companies`}
            />
          </div>
          <div className="mt-6">
            <AmbassadorDirectory programs={programs} />
          </div>
        </Container>
      </PaperSection>

      {/* Questions */}
      <PaperSection id="faq" tone="paper" className="!pt-0 pb-20 md:pb-24">
        <Container>
          <IndexBar
            index={3}
            name="How we keep this updated"
            aside={`Updated ${formatCheckedDate(AMBASSADORS.updatedAt)}`}
          />
          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16">
            <div>
              <h3 className="text-[28px] font-medium leading-[1.15] tracking-[-0.04em] md:text-[34px]">
                Frequently asked questions
              </h3>
              <p className="mt-4 max-w-[380px] text-[15px] leading-[1.65] text-[#141414]/65">
                Know a program we should add? Email{" "}
                <a
                  href="mailto:contact@studio1hq.com?subject=Ambassador%20program%20to%20add"
                  className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  contact@studio1hq.com
                </a>
                .
              </p>
            </div>
            <div className="divide-y divide-[#141414]/[0.12] border-y border-[#141414]/[0.12]">
              {questions.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium tracking-[-0.02em]">
                    <h3>{faq.question}</h3>
                    <span
                      aria-hidden
                      className="shrink-0 text-[22px] font-light leading-none text-[#f97316] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-[1.65] text-[#141414]/75">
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
