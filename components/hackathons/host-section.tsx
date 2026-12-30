"use client";

import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/home/ui";
import { InkPill, PARTNER_CALL } from "@/components/hackathons/hackathon-ui";
import {
  Accent,
  IndexBar,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import { useReveal } from "@/components/paper/use-reveal";
import { GRAIN, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

/** The order every hackathon runs in; the timing matches the FAQ on this page. */
const STEPS: { when: string; title: string; text: string }[] = [
  {
    when: "Weeks 1 to 3",
    title: "Set the goal",
    text: "We agree on one result, such as finished projects that use your product. Tracks and rules follow from it.",
  },
  {
    when: "Weeks 1 to 3",
    title: "Get it ready",
    text: "Prizes, starter repos, the event site, and tasks that walk builders through your quickstart.",
  },
  {
    when: "Weeks 4 to 6",
    title: "Bring in builders",
    text: "Launch posts, community groups, campus partners and creators, for about three weeks.",
  },
  {
    when: "The event",
    title: "Build",
    text: "Teams build with mentors on call. Halfway through, we ask them where they got stuck.",
  },
  {
    when: "The event",
    title: "Judge",
    text: "We check every project against the rules first. Then the judges, your team included, score it.",
  },
  {
    when: "After",
    title: "Report",
    text: "You get sign-ups, projects, who really used your product, and the docs issues they hit.",
  },
];

/** Six steps on a rising flight of orange stairs; plain cards below desktop. */
function Stairs() {
  const { ref, shown } = useReveal<HTMLOListElement>("-120px");
  return (
    <ol
      ref={ref}
      className="mt-10 grid gap-2 sm:grid-cols-2 lg:mt-14 lg:grid-cols-6 lg:items-end lg:gap-0"
    >
      {STEPS.map((step, index) => (
        <li
          key={step.title}
          className="flex h-full flex-col rounded-[6px] bg-[#1d1d1d] p-6 ring-1 ring-inset ring-white/10 lg:h-auto lg:rounded-none lg:bg-transparent lg:p-0 lg:ring-0"
        >
          <div className="lg:pb-6 lg:pr-5">
            <p className="flex items-center gap-3 text-[13px] font-medium text-[#f4efe7]/60">
              <span
                aria-hidden
                className="flex size-8 items-center justify-center text-[14px] tabular-nums text-[#141414] lg:hidden"
                style={{ background: PRINT }}
              >
                {index + 1}
              </span>
              {step.when}
            </p>
            <h3 className="mt-4 text-[21px] font-medium leading-tight tracking-[-0.035em] lg:mt-2">
              {step.title}
            </h3>
            <p className="mt-2 text-pretty text-[14.5px] leading-[1.55] text-[#f4efe7]/65">
              {step.text}
            </p>
          </div>
          <span
            aria-hidden
            className="relative isolate hidden origin-bottom overflow-hidden transition-transform duration-700 ease-out-quint motion-reduce:transition-none lg:block"
            style={{
              height: 64 + index * 40,
              // a pixel over the next stair, so no line shows between them
              marginRight: index < STEPS.length - 1 ? -1 : 0,
              background: PRINT,
              transform: shown ? "none" : "scaleY(0)",
              transitionDelay: `${index * 80}ms`,
            }}
          >
            <span
              className="absolute inset-0 -z-10 opacity-[0.16] mix-blend-multiply"
              style={{ backgroundImage: GRAIN }}
            />
            <span className="block px-4 pt-3 text-[30px] font-medium leading-none tracking-[-0.05em] text-[#141414]">
              {index + 1}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** What a company has afterwards. The same promises as the FAQ on this page. */
const OUTCOMES = [
  {
    title: "Projects built on your product",
    text: "Using it is the rule. A project without a working integration isn’t judged.",
  },
  {
    title: "Numbers you can use",
    text: "Sign-ups, real use, and the developers still active 30 days later.",
  },
  {
    title: "What to fix first",
    text: "The docs and onboarding issues builders ran into along the way.",
  },
  {
    title: "Work to show off",
    text: "Winning projects you can feature, with credit to the people who made them.",
  },
];

/** A title inside the band, over a row of its own. */
const ROW_TITLE =
  "mt-16 text-[24px] font-medium leading-tight tracking-[-0.04em] sm:text-[30px] md:mt-20";

const PARTNER_TIERS: {
  name: string;
  line: string;
  includes: string[];
  featured?: boolean;
}[] = [
  {
    name: "Host partner",
    line: "Your product is the hackathon.",
    includes: [
      "Event named and themed around your product",
      "Every track built on your product",
      "Seats on the judging panel",
      "Full post-event report",
      "Content made from winning projects",
    ],
    featured: true,
  },
  {
    name: "Track sponsor",
    line: "Your product gets its own track.",
    includes: [
      "One track and its prize",
      "A starter repo for the track",
      "Judging for your track",
      "Track-level report",
    ],
  },
  {
    name: "Community partner",
    line: "Bring your community to build.",
    includes: [
      "Your logo on the event page",
      "Co-promotion to your members",
      "Optional community prize",
    ],
  },
];

/** Hands on a laptop at the Buildathon, fading into the band under the words. */
function LaptopPhoto() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[clamp(400px,48vw,760px)] [mask-image:linear-gradient(to_bottom,#000_35%,transparent_100%)]"
    >
      <Image
        src="/assets/community/buildathon-2026/hands-on-laptop.webp"
        alt=""
        fill
        sizes="100vw"
        className="object-cover object-[32%_0%] md:object-top"
      />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(13,13,13,0.35)_0%,rgba(13,13,13,0.05)_25%,rgba(13,13,13,0.7)_72%,#0d0d0d_100%)]" />
    </div>
  );
}

/** For companies: how a hackathon with us runs, and the ways to be part of one. */
export function HostSection({ index }: { index: number }) {
  return (
    <PaperSection
      id="partners"
      tone="night"
      className="scroll-mt-0 !pt-[clamp(230px,30vw,430px)]"
      backdrop={<LaptopPhoto />}
    >
      <Container>
        <IndexBar
          index={index}
          name="How we host one"
          aside="For devtool, AI and open-source teams"
        />
        <SectionHead
          title={
            <>
              From first call <Accent>to final report</Accent>
            </>
          }
          description="Plan on about six weeks before an online event, and more for a big one in person. We run every step."
          action={
            <InkPill href={PARTNER_CALL} external tone="paper">
              Plan one with us
            </InkPill>
          }
        />

        <Stairs />

        <h3 className={ROW_TITLE}>What you get</h3>
        <ul
          role="list"
          className="mt-7 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-4"
        >
          {OUTCOMES.map((outcome) => (
            <li
              key={outcome.title}
              className="relative border-t border-white/20 pt-6"
            >
              <span
                aria-hidden
                className="absolute left-0 top-0 h-[3px] w-10 -translate-y-px"
                style={{ background: PRINT }}
              />
              <p className="text-[19px] font-medium leading-tight tracking-[-0.03em]">
                {outcome.title}
              </p>
              <p className="mt-2.5 max-w-[36ch] text-pretty text-[15px] leading-[1.6] text-[#f4efe7]/65">
                {outcome.text}
              </p>
            </li>
          ))}
        </ul>

        <h3 className={ROW_TITLE}>Ways to partner</h3>
        <ul role="list" className="mt-7 grid gap-2 lg:grid-cols-3">
          {PARTNER_TIERS.map((tier) => (
            <li
              key={tier.name}
              className={cn(
                "relative isolate flex flex-col overflow-hidden rounded-[6px] p-6 md:p-7",
                tier.featured
                  ? "text-white"
                  : "bg-[#f4efe7] text-[#141414] ring-1 ring-inset ring-white/10",
              )}
              style={tier.featured ? { background: PRINT } : undefined}
            >
              {tier.featured ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
                  style={{ backgroundImage: GRAIN }}
                />
              ) : null}
              <p
                className={cn(
                  "text-[11px] font-medium uppercase tracking-[0.16em]",
                  tier.featured ? "text-white/80" : "text-[#141414]/55",
                )}
              >
                {tier.name}
              </p>
              <p className="mt-4 text-[24px] font-medium leading-[1.15] tracking-[-0.04em]">
                {tier.line}
              </p>
              <ul
                role="list"
                className={cn(
                  "mt-6 space-y-2.5 border-t pt-5 text-[14.5px]",
                  tier.featured ? "border-white/30" : "border-[#141414]/10",
                )}
              >
                {tier.includes.map((item) => (
                  <li key={item} className="flex gap-3">
                    <span
                      aria-hidden
                      className="mt-[7px] size-1.5 shrink-0"
                      style={{ background: tier.featured ? "#fff" : PRINT }}
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-col items-start justify-between gap-5 rounded-[6px] p-6 ring-1 ring-inset ring-white/15 sm:flex-row sm:items-center md:px-7">
          <p className="text-pretty text-[16px] leading-[1.5] sm:text-[17px]">
            <span className="font-medium">Not sure which one fits?</span>{" "}
            <span className="text-[#f4efe7]/65">
              Tell us about your product and we’ll suggest one.
            </span>
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              href="/event-brochure"
              className="text-[15px] font-medium underline decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-thickness] hover:decoration-[3px]"
              style={{ textDecorationColor: PRINT }}
            >
              Read the brochure
            </Link>
            <InkPill href={PARTNER_CALL} external tone="paper">
              Book a call
            </InkPill>
          </div>
        </div>
      </Container>
    </PaperSection>
  );
}
