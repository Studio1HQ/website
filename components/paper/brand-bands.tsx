import type { ReactNode } from "react";
import Link from "next/link";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { StepEdge } from "@/components/ambassador-programs/step-edge";
import { display } from "@/components/ambassador-programs/display-font";
import { GRAIN, PAPER, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

/**
 * The bands the ambassador programs page set: a charcoal hero under the
 * navbar, a white FAQ band, and stepped edges joining each band to the next.
 * Shared so the directory pages (credits, graveyards, launch) look like one family.
 */
export const CHARCOAL = "#1c1c1e";
export const FAQ_BAND = "#ffffff";
const CREAM = "#f4efe7";

/** Charcoal hero band. Its bottom edge steps up in the colour of the band below. */
export function DarkHero({
  children,
  edge = PAPER,
  className,
}: {
  children: ReactNode;
  /** Colour of the band that follows the hero; paper unless an orange band comes next. */
  edge?: string;
  className?: string;
}) {
  return (
    <PaperPageHeader className="pb-0 pt-0">
      <div
        data-nav-dark
        className={cn("relative pb-32 pt-36 md:pb-36 md:pt-44", className)}
        style={{ background: CHARCOAL, color: CREAM }}
      >
        <Container>{children}</Container>
        <StepEdge colour={edge} direction="up" grain={edge === PAPER} className="absolute inset-x-0 bottom-0" />
      </div>
    </PaperPageHeader>
  );
}

/** The big condensed uppercase page title, with its last words in orange. */
export function HeroTitle({
  lead,
  accent,
  wide = false,
  className,
}: {
  lead: ReactNode;
  accent?: ReactNode;
  /** Full-width hero with no art beside it: the type can run bigger. */
  wide?: boolean;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        display.className,
        "mt-6 uppercase",
        // Size before leading: tailwind-merge drops a leading class that comes before a text size.
        wide ? "text-[clamp(48px,8.4vw,128px)]" : "text-[clamp(46px,6.4vw,100px)]",
        "leading-[0.92] tracking-[0.005em]",
        className,
      )}
    >
      {lead}
      {accent ? (
        <>
          {" "}
          <span style={{ color: PRINT }}>{accent}</span>
        </>
      ) : null}
    </h1>
  );
}

/** "Updated …" pill for a dark hero. */
export function HeroPill({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] px-4 py-1.5 text-[13px] font-medium ring-1 ring-inset ring-white/10">
      {icon ? <span style={{ color: PRINT }}>{icon}</span> : null}
      {children}
    </p>
  );
}

/** Breadcrumb for a category page's dark hero. */
export function HeroCrumb({ href, parent, current }: { href: string; parent: string; current?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] font-medium text-[#f4efe7]/55">
      <Link href={href} className="underline-offset-4 hover:underline">
        {parent}
      </Link>
      <span aria-hidden> / </span>
      <span className="text-[#f4efe7]">{current}</span>
    </nav>
  );
}

/** The answer-first paragraph under the title: the text answer engines quote. */
export function HeroSummary({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("mt-8 max-w-[620px] text-[17px] leading-[1.6] text-[#f4efe7]/75 md:text-[19px]", className)}>
      {children}
    </p>
  );
}

/** The row of headline numbers in a dark hero. */
export function HeroStats({ stats, className }: { stats: { value: ReactNode; label: string }[]; className?: string }) {
  return (
    <dl
      className={cn(
        "mt-9 grid max-w-[620px] grid-cols-2 gap-x-6 gap-y-5 border-t border-white/15 pt-6 sm:grid-cols-4",
        className,
      )}
    >
      {stats.map((stat) => (
        <div key={stat.label}>
          <dt className="text-[12.5px] text-[#f4efe7]/55">{stat.label}</dt>
          <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{stat.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Links to a directory's category pages, under a dark hero's numbers. */
export function HeroCategories({ links }: { links: { href: string; label: string }[] }) {
  return (
    <nav aria-label="Categories" className="mt-7 max-w-[620px] text-[13.5px] leading-[1.9] text-[#f4efe7]/55">
      Browse by category:{" "}
      {links.map((link, index) => (
        <span key={link.href}>
          <Link
            href={link.href}
            className="font-medium text-[#f4efe7]/90 underline decoration-white/25 underline-offset-4 hover:decoration-[#f97316]"
          >
            {link.label}
          </Link>
          {index < links.length - 1 ? ", " : ""}
        </span>
      ))}
    </nav>
  );
}

/**
 * White FAQ band with stepped edges: one rising from its top into the paper
 * above, one hanging from its bottom into the paper below.
 */
export function FaqBand({
  questions,
  subject,
  updated,
  intro = "Can't find your answer? Write to the Studio1 team.",
}: {
  questions: { question: string; answer: string }[];
  /** Subject line for the contact email. */
  subject: string;
  /** Shown under the contact button, e.g. "16 Dec 2026". */
  updated?: string;
  intro?: string;
}) {
  return (
    <>
      {/* Room for the steps rising from the FAQ band. */}
      <Spacer height="h-[calc(4*clamp(10px,1.6vw,24px)+8px)]" />
      <section
        id="faq"
        className="relative z-10 pb-20 pt-12 md:pb-28 md:pt-16"
        style={{ background: FAQ_BAND }}
      >
        <StepEdge
          colour={FAQ_BAND}
          direction="up"
          shift={9}
          className="absolute inset-x-0 top-0 -translate-y-[calc(100%-1px)]"
        />
        <Container>
          <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
            <div>
              <h2
                className={cn(
                  display.className,
                  "text-[clamp(48px,6.2vw,96px)] uppercase leading-[0.92] tracking-[-0.01em] text-[#141414]",
                )}
              >
                Frequently asked questions
              </h2>
              <p className="mt-6 max-w-[420px] text-[16px] leading-[1.6] text-[#141414]/65">{intro}</p>
              <a
                href={`mailto:contact@studio1hq.com?subject=${encodeURIComponent(subject)}`}
                className="mt-7 inline-flex h-11 items-center rounded-full border-[1.5px] border-[#141414] px-6 text-[14px] font-medium text-[#141414] transition-colors hover:bg-[#141414] hover:text-white"
              >
                Contact us
              </a>
              {updated ? <p className="mt-6 text-[13px] text-[#141414]/50">Updated {updated}</p> : null}
            </div>
            <div className="divide-y divide-[#141414]/[0.12] border-y border-[#141414]/[0.12]">
              {questions.map((faq) => (
                <details key={faq.question} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium tracking-[-0.02em] text-[#141414]">
                    <h3>{faq.question}</h3>
                    <span
                      aria-hidden
                      className="shrink-0 text-[22px] font-light leading-none text-[#f97316] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-[1.65] text-[#141414]/75">{faq.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </Container>
        <StepEdge
          colour={FAQ_BAND}
          direction="down"
          shift={4}
          className="absolute inset-x-0 bottom-0 translate-y-[calc(100%-1px)]"
        />
      </section>
      {/* Room for the steps hanging from the FAQ band. */}
      <Spacer height="h-[calc(4*clamp(10px,1.6vw,24px)+40px)]" />
    </>
  );
}

/** A strip of grained paper, so a band's steps have paper to reach into. */
function Spacer({ height }: { height: string }) {
  return (
    <div aria-hidden className={cn("relative isolate", height)} style={{ background: PAPER }}>
      <div className="pointer-events-none absolute inset-0 -z-10 opacity-30 mix-blend-multiply" style={{ backgroundImage: GRAIN }} />
    </div>
  );
}
