"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  CalendarBlank,
  ChartBar,
  Compass,
  Handshake,
  ListChecks,
  MapPin,
  Megaphone,
  PencilSimpleLine,
  RocketLaunch,
  SealCheck,
  Strategy,
  UsersThree,
  type Icon,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import { Container } from "@/components/home/ui";
import { HackathonCover } from "@/components/hackathons/hackathon-cover";
import { TrackRecord } from "@/components/hackathons/track-record";
import type {
  CoverPattern,
  CoverTone,
  HackathonFaq,
  PastPartnership,
} from "@/data/hackathons";
import type { IndiaMap } from "@/lib/india-map";
import {
  Accent,
  CELL,
  IndexBar,
  MUTED,
  PaperCta,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import {
  HackathonFaqList,
  InkPill,
  RULED_LINES,
  Underlined,
  pad,
} from "@/components/hackathons/hackathon-ui";
import { GRAIN, INK, PAPER, PAPER_SCOPE, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const PARTNER_CALL = "https://cal.com/studio1/collab";

type HackathonsPageProps = {
  /** Hackathons Studio1 partnered on before, with their map. */
  track: { partnerships: PastPartnership[]; map: IndiaMap };
  faqs: HackathonFaq[];
};

/* ------------------------------------------------------------------ */
/* Hero: for teams who want to host one, with a way in for builders     */
/* ------------------------------------------------------------------ */

function HostButton() {
  const reduceMotion = useReducedMotion();
  const ease = [0.65, 0, 0.35, 1] as const;
  return (
    <motion.a
      href="#partners"
      initial="rest"
      animate="rest"
      whileHover={reduceMotion ? undefined : "hover"}
      whileTap={reduceMotion ? undefined : { scale: 0.97 }}
      className="relative isolate inline-flex h-14 items-center gap-4 overflow-hidden rounded-full pl-8 pr-2 text-[16px] font-medium text-[#f4efe7]"
      style={{ background: INK }}
    >
      <motion.span
        className="relative"
        variants={{ rest: { x: 0 }, hover: { x: -4 } }}
        transition={{ duration: 0.5, ease }}
      >
        Host a hackathon
      </motion.span>
      <span className="relative flex size-10 items-center justify-center overflow-hidden rounded-full">
        <motion.span
          aria-hidden
          className="absolute inset-0 -z-10 rounded-full"
          style={{ background: PRINT }}
          variants={{ rest: { scale: 1 }, hover: { scale: 14 } }}
          transition={{ duration: 0.7, ease }}
        />
        <motion.span
          variants={{ rest: { y: 0 }, hover: { y: [0, 16, -16, 0] } }}
          transition={{ duration: 0.6, ease, times: [0, 0.45, 0.46, 1] }}
        >
          <ArrowDown weight="bold" className="size-[18px] text-white" />
        </motion.span>
      </span>
    </motion.a>
  );
}

function HackathonsHero() {
  return (
    <section
      id="hero"
      className="relative isolate overflow-hidden"
      style={{ background: PAPER, color: INK }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-30 mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      <div aria-hidden className={RULED_LINES} />

      <Container className="pb-4 pt-32 md:pt-40 lg:pb-6">
        <div className="mx-auto flex max-w-[720px] flex-col items-center text-center">
          <p className="flex items-center justify-center gap-3 text-[13px] font-medium">
            <span className="relative flex size-2">
              <span
                className="absolute inset-0 animate-ping rounded-full opacity-70 motion-reduce:hidden"
                style={{ background: PRINT }}
              />
              <span
                className="relative size-2 rounded-full"
                style={{ background: PRINT }}
              />
            </span>
            Studio1 Hackathons
            <span aria-hidden className="text-[#141414]/30">
              —
            </span>
            <span className="text-[#141414]/60">
              Online · In person · Hybrid
            </span>
          </p>
          <h1 className="mt-8 text-[16px] font-medium tracking-[-0.01em] text-[#141414]/55 sm:text-[18px]">
            Hackathon Agency for DevTools
          </h1>
          <p className="mt-5 text-[44px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[64px] xl:text-[76px]">
            Get developers <Underlined>building</Underlined> with your product
            <span style={{ color: PRINT }}>.</span>
          </p>
          <p className="mt-8 mx-auto max-w-[520px] text-[16px] leading-[1.7] text-[#141414]/70 sm:text-[17px]">
            Studio1 is a hackathon agency for developer tools. We design the
            challenge around your product, bring in the builders, run mentoring
            and judging, and report on what they made. Buildathon 2026, our own
            event, passed 500 registrations and 100 project submissions.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-5">
            <HostButton />
            <a
              href="#hackathons"
              className="group inline-flex items-center gap-1.5 text-[15px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              or join one as a builder
              <ArrowUpRight
                weight="bold"
                className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Results: what our own event did, and client work with hackathons    */
/* ------------------------------------------------------------------ */

/**
 * Buildathon 2026's numbers, as published in the post linked below. Add the
 * final's results here once they are public.
 */
const BUILDATHON_STATS = [
  { value: "500+", label: "registrations" },
  { value: "100+", label: "project submissions" },
  { value: "10 days", label: "of open online registration" },
];

const CLIENT_WORK = [
  {
    name: "Corsair",
    detail:
      "Student hackathons with a dedicated Corsair track, part of the work that took the repo from about 300 to 2,000 stars.",
    href: "/case-studies/corsair",
  },
  {
    name: "OpenLore",
    detail:
      "Talks and hackathon sessions that put the product in builders' hands during a one-month DevRel push.",
    href: "/case-studies/openlore",
  },
  {
    name: "InsForge",
    detail:
      "Launch Week content and distribution, plus workshops for student builders at hackathons.",
    href: "/case-studies/insforge",
  },
];

function Results({ index }: { index: number }) {
  return (
    <PaperSection id="results" tone="paper" className="scroll-mt-24">
      <Container>
        <IndexBar index={index} name="Results" aside="Buildathon 2026" />
        <SectionHead
          title={
            <>
              We run our own, <Accent>so we know what works</Accent>
            </>
          }
          description="Every Buildathon 2026 project had to use the sponsor's product. A project without a working integration couldn't be judged."
          action={
            <InkPill href="/blog/how-to-host-a-buildathon">
              How we ran it
            </InkPill>
          }
        />
        <dl className="mt-10 grid gap-2 sm:grid-cols-3">
          {BUILDATHON_STATS.map((stat) => (
            <div key={stat.label} className={cn("flex flex-col p-6", CELL)}>
              <dt className={cn("order-2 mt-3 text-[14.5px]", MUTED)}>
                {stat.label}
              </dt>
              <dd className="text-[44px] font-medium leading-none tracking-[-0.05em] sm:text-[56px]">
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
        <ul role="list" className="mt-2 grid gap-2 lg:grid-cols-3">
          {CLIENT_WORK.map((item) => (
            <li key={item.name}>
              <Link
                href={item.href}
                className={cn("group flex h-full flex-col p-6", CELL)}
              >
                <span className="flex items-center justify-between gap-3 text-[19px] font-medium tracking-[-0.03em]">
                  {item.name}
                  <ArrowUpRight
                    weight="bold"
                    className="size-4 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
                  />
                </span>
                <span
                  className={cn("mt-2 text-[14.5px] leading-[1.55]", MUTED)}
                >
                  {item.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* Formats: which kind of hackathon fits                               */
/* ------------------------------------------------------------------ */

const FORMATS = [
  {
    name: "Online",
    fit: "Reach builders anywhere, at the lowest cost.",
    detail:
      "Anyone can join. It needs steady messages and quick answers to keep people building through the week.",
  },
  {
    name: "In person",
    fit: "Best where you already have users.",
    detail:
      "A day or a weekend in one city or campus. You meet the builders, and it needs a venue, food and a lead on site.",
  },
  {
    name: "Sponsored track",
    fit: "The quickest way to start.",
    detail:
      "A community or campus hackathon brings the crowd. You bring a track, a prize, mentors and a starter kit.",
  },
  {
    name: "Pull request contest",
    fit: "For open-source products.",
    detail:
      "Contributors earn rewards for merged pull requests. It pairs well with a launch week.",
  },
];

function Formats({ index }: { index: number }) {
  return (
    <PaperSection id="formats" tone="paper">
      <Container>
        <IndexBar index={index} name="Formats" aside="Pick by goal" />
        <SectionHead
          title={
            <>
              Four ways <Accent>to run one</Accent>
            </>
          }
          description="We start from what you want at the end: projects, contributors, feedback or new users. The format follows."
        />
        <ul
          role="list"
          className="mt-10 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {FORMATS.map((format) => (
            <li key={format.name} className={cn("flex flex-col p-6", CELL)}>
              <h3 className="text-[20px] font-medium leading-tight tracking-[-0.03em]">
                {format.name}
              </h3>
              <p className="mt-6 text-[15px] font-medium leading-snug">
                {format.fit}
              </p>
              <p className={cn("mt-2 text-[14.5px] leading-[1.55]", MUTED)}>
                {format.detail}
              </p>
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* The lineup: New Year's Hack, Buildathon, Builder House              */
/* ------------------------------------------------------------------ */

/**
 * Builder House '27 runs on its own site. The card is a teaser that links
 * out; keep its copy free of track names and prize amounts until they're
 * revealed there.
 */
type EventCardData = {
  /** Left out until the event has a public page: the card isn't a link then. */
  href?: string;
  host: string;
  name: string;
  summary: string;
  location: string;
  dates: string;
  image: string;
  alt: string;
  status: string;
};

/**
 * New Year's Hack 2027 is announced but its page isn't public yet. Add `href`
 * (and the dates) here once it is, and in lib/season.ts for the top banner.
 */
const NEW_YEARS_HACK: EventCardData = {
  host: "Details coming soon",
  name: "New Year’s Hack 2027",
  summary:
    "A hackathon to start the year building. What will you finally ship this year?",
  location: "Location TBA",
  dates: "Dates TBA",
  image: "/assets/hackathons/new-years-hack-cover.webp",
  alt: "New Year’s Hack 2027 by Studio1: the title beside a snowy mountain printed in white on blue",
  status: "Coming soon",
};

/** Buildathon 2026 runs on its own site; the online round is over. */
const BUILDATHON: EventCardData = {
  href: "https://www.buildathon.studio1hq.com/",
  host: "buildathon.studio1hq.com",
  name: "Buildathon 2026",
  summary:
    "A free, hybrid hackathon for teams of two: a week of building online, then one day to build it live and demo.",
  location: "Online + Kolkata",
  dates: "12–26 Dec 2026",
  image: "/assets/hackathons/buildathon.webp",
  alt: "Buildathon 2026 by Studio1, 12–26 Dec 2026: the Buildathon wordmark beside the Victoria Memorial, Kolkata",
  status: "Submissions closed",
};

const BUILDER_HOUSE: EventCardData = {
  href: "https://builderhouse.studio1hq.com",
  host: "builderhouse.studio1hq.com",
  name: "Builder House ’27",
  summary:
    "A two-stage hackathon for people who ship: 48 hours online, then a 12-hour in-person finale.",
  location: "Kolkata, India",
  dates: "Dates coming soon",
  image: "/assets/hackathons/builder-house.webp",
  alt: "The Builder House ’27 site: the title over a pixel-art Earth, planets and an astronaut",
  status: "Coming soon",
};

/**
 * Placeholders for the hackathons after Builder House, so the row isn't
 * empty. Each points partners at the For partners section. Replace one with
 * a real card when its event is announced.
 */
const COMING_SOON: {
  key: string;
  number: string;
  tone: CoverTone;
  pattern: CoverPattern;
  title: string;
  summary: string;
  action: string;
}[] = [
  {
    key: "your-hackathon",
    number: "04",
    tone: "paper",
    pattern: "rings",
    title: "Your hackathon?",
    summary:
      "Have a devtool developers should build with? We'll design a hackathon around it.",
    action: "Partner with us",
  },
];

function ComingSoonCard({ slot }: { slot: (typeof COMING_SOON)[number] }) {
  return (
    <a href="#partners" className={cn("group flex h-full flex-col p-2", CELL)}>
      <div className="overflow-hidden rounded-[3px]">
        <div className="transition-transform duration-700 ease-out-quint group-hover:scale-[1.03] motion-reduce:transform-none">
          <HackathonCover
            slug={slot.key}
            name="Coming soon"
            tone={slot.tone}
            pattern={slot.pattern}
            topRight={`Hackathon ${slot.number}`}
          />
        </div>
      </div>
      <div className="flex flex-1 flex-col px-3 pb-3 pt-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-medium text-[#141414]/60">
          <span className="inline-flex items-center gap-1.5">
            <MapPin weight="bold" className="size-3.5 shrink-0" />
            Location TBA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlank weight="bold" className="size-3.5 shrink-0" />
            Dates TBA
          </span>
        </div>
        <h3 className="mt-3 text-[22px] font-medium leading-tight tracking-[-0.035em]">
          {slot.title}
        </h3>
        <p className={cn("mt-1.5 text-[14.5px] leading-[1.55]", MUTED)}>
          {slot.summary}
        </p>
        <div className="mt-auto pt-6">
          <div className="flex items-center justify-between gap-3 border-t border-[#141414]/10 pt-4">
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex items-center px-1.5 py-[3px] text-[11px] font-medium leading-none text-[#141414] ring-1 ring-inset ring-[#141414]/30">
                Coming soon
              </span>
              <span className="truncate text-[13px] text-[#141414]/60">
                {slot.action}
              </span>
            </span>
            <ArrowUpRight
              weight="bold"
              className="size-4 shrink-0 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
            />
          </div>
        </div>
      </div>
    </a>
  );
}

function EventCard({ event }: { event: EventCardData }) {
  const className = cn("group flex h-full flex-col p-2", CELL);
  const content = (
    <>
      <div className="relative aspect-[16/10] overflow-hidden rounded-[3px] bg-black">
        <Image
          src={event.image}
          alt={event.alt}
          fill
          sizes="(min-width: 1280px) 320px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 ease-out-quint group-hover:scale-[1.03] motion-reduce:transform-none"
        />
        <span
          className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-1.5 py-[3px] text-[11px] font-medium leading-none text-white"
          style={{ background: PRINT }}
        >
          <span className="relative flex size-1.5">
            <span className="absolute inset-0 animate-ping rounded-full bg-white/80 motion-reduce:hidden" />
            <span className="relative size-1.5 rounded-full bg-white" />
          </span>
          {event.status}
        </span>
      </div>
      <div className="flex flex-1 flex-col px-3 pb-3 pt-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-medium text-[#141414]/60">
          <span className="inline-flex items-center gap-1.5">
            <MapPin weight="bold" className="size-3.5 shrink-0" />
            {event.location}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlank weight="bold" className="size-3.5 shrink-0" />
            {event.dates}
          </span>
        </div>
        <h3 className="mt-3 text-[22px] font-medium leading-tight tracking-[-0.035em]">
          {event.name}
        </h3>
        <p className={cn("mt-1.5 text-[14.5px] leading-[1.55]", MUTED)}>
          {event.summary}
        </p>
        <div className="mt-auto pt-6">
          <div className="flex items-center justify-between gap-3 border-t border-[#141414]/10 pt-4">
            <span className="truncate text-[13px] text-[#141414]/60">
              {event.host}
            </span>
            {event.href ? (
              <ArrowUpRight
                weight="bold"
                className="size-4 shrink-0 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
              />
            ) : null}
          </div>
        </div>
      </div>
    </>
  );

  return event.href ? (
    <a
      href={event.href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {content}
    </a>
  ) : (
    <div className={className}>{content}</div>
  );
}

function HackathonLineup({ index }: { index: number }) {
  return (
    <PaperSection id="hackathons" tone="paper" className="scroll-mt-24">
      <Container>
        <IndexBar
          index={index}
          name="Join a hackathon"
          aside="Next up · New Year’s Hack"
        />
        <SectionHead
          title={
            <>
              Every Studio1 hackathon, <Accent>in one place</Accent>
            </>
          }
          description="New Year’s Hack 2027 is up next, then Builder House ’27. The next ones will be announced here."
        />

        <ul
          role="list"
          className="mt-10 grid gap-2 sm:grid-cols-2 xl:grid-cols-4"
        >
          <li className="min-w-0">
            <EventCard event={NEW_YEARS_HACK} />
          </li>
          <li className="min-w-0">
            <EventCard event={BUILDATHON} />
          </li>
          <li className="min-w-0">
            <EventCard event={BUILDER_HOUSE} />
          </li>
          {COMING_SOON.map((slot) => (
            <li key={slot.key} className="min-w-0">
              <ComingSoonCard slot={slot} />
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* How it works, for participants                                      */
/* ------------------------------------------------------------------ */

const PARTICIPANT_STEPS: { icon: Icon; title: string; description: string }[] =
  [
    {
      icon: Compass,
      title: "Pick a hackathon",
      description:
        "Choose a live or upcoming event, and the track that fits what you want to build.",
    },
    {
      icon: PencilSimpleLine,
      title: "Register",
      description:
        "Fill in the form on the event page: who you are, your team, and the track you're aiming for.",
    },
    {
      icon: ListChecks,
      title: "Finish the pre-hack tasks",
      description:
        "Join the Discord, run the partner quickstart, read the rules. Tick each one off on the event page.",
    },
    {
      icon: RocketLaunch,
      title: "Build and submit",
      description:
        "Build during the event window, then submit your repo, demo video, and write-up before the deadline.",
    },
  ];

function ParticipantSteps({ index }: { index: number }) {
  return (
    <PaperSection id="how-it-works" tone="paper" className="!pt-0">
      <Container>
        <IndexBar index={index} name="How it works" aside="For participants" />
        <SectionHead
          title={
            <>
              From sign-up to <Accent>ready to build</Accent>
            </>
          }
          description="Every Studio1 hackathon runs the same way, so you always know what comes next."
        />
        <ol className="mt-10 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {PARTICIPANT_STEPS.map((step, index) => {
            const StepIcon = step.icon;
            return (
              <li
                key={step.title}
                className={cn("flex flex-col gap-10 p-6", CELL)}
              >
                <span className="flex items-start justify-between">
                  <span
                    className="flex size-11 items-center justify-center text-[#f4efe7]"
                    style={{ background: INK }}
                  >
                    <StepIcon className="size-5" />
                  </span>
                  <span
                    className="text-[13px] font-medium tabular-nums"
                    style={{ color: PRINT }}
                  >
                    {pad(index + 1)}
                  </span>
                </span>
                <span className="block">
                  <span className="block text-[20px] font-medium leading-tight tracking-[-0.03em]">
                    {step.title}
                  </span>
                  <span
                    className={cn(
                      "mt-2 block text-[14.5px] leading-[1.55]",
                      MUTED,
                    )}
                  >
                    {step.description}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
        <div
          className="mt-2 flex items-center gap-3 rounded-[6px] px-6 py-5 text-[15px] font-medium text-white"
          style={{ background: PRINT }}
        >
          <SealCheck weight="fill" className="size-5 shrink-0" />
          All tasks ticked off? You&apos;re ready to go.
        </div>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* For partners (night band)                                           */
/* ------------------------------------------------------------------ */

const PARTNER_DELIVERABLES: {
  icon: Icon;
  title: string;
  description: string;
}[] = [
  {
    icon: Strategy,
    title: "Challenge design",
    description:
      "Tracks, starter repos, and judging criteria built around your product, so every project uses it.",
  },
  {
    icon: Megaphone,
    title: "Developer promotion",
    description:
      "Launch posts, community pushes, and creator shoutouts that bring builders to the event.",
  },
  {
    icon: ListChecks,
    title: "Onboarding tasks",
    description:
      "Pre-hack tasks walk every participant through your quickstart before kickoff.",
  },
  {
    icon: UsersThree,
    title: "Mentors and judging",
    description:
      "Office hours, Discord support, and a judging panel that includes your team.",
  },
  {
    icon: SealCheck,
    title: "Submission review",
    description:
      "Every entry checked against the rules, scored, and shortlisted for your judges.",
  },
  {
    icon: ChartBar,
    title: "Post-event report",
    description:
      "Registrations, activations, projects, and the docs issues participants hit, in one report.",
  },
];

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

function PartnerSection({ index }: { index: number }) {
  return (
    <PaperSection id="partners" tone="night" className="scroll-mt-24">
      <Container>
        <IndexBar
          index={index}
          name="For partners"
          aside="Devtool, AI, and open-source teams"
        />
        <SectionHead
          title={
            <>
              Put your product in <Accent>builders&apos; hands</Accent>
            </>
          }
          description="Host a Studio1 hackathon and developers spend a weekend, or a month, building with your product. We run it end to end."
          action={
            <InkPill href={PARTNER_CALL} external tone="paper">
              Partner with us
            </InkPill>
          }
        />

        <ul
          role="list"
          className="mt-10 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
        >
          {PARTNER_DELIVERABLES.map((item, index) => {
            const ItemIcon = item.icon;
            return (
              <li
                key={item.title}
                className="flex flex-col gap-8 rounded-[6px] bg-[#1d1d1d] p-6 ring-1 ring-inset ring-white/10"
              >
                <span className="flex items-start justify-between">
                  <span
                    className="flex size-11 items-center justify-center text-white"
                    style={{ background: PRINT }}
                  >
                    <ItemIcon className="size-5" />
                  </span>
                  <span className="text-[12px] font-medium tabular-nums text-[#f4efe7]/35">
                    {pad(index + 1)}
                  </span>
                </span>
                <span className="block">
                  <span className="block text-[19px] font-medium leading-tight tracking-[-0.03em]">
                    {item.title}
                  </span>
                  <span className="mt-2 block text-[14.5px] leading-[1.55] text-[#f4efe7]/60">
                    {item.description}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-14 flex items-center gap-3 text-[13px] font-medium">
          <Handshake
            weight="bold"
            className="size-4"
            style={{ color: PRINT }}
          />
          Ways to partner
        </div>
        <ul role="list" className="mt-5 grid gap-2 lg:grid-cols-3">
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
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* The page                                                            */
/* ------------------------------------------------------------------ */

export function HackathonsPage(props: HackathonsPageProps) {
  // The track record only shows once there are confirmed partnerships, and
  // the sections after it are numbered to match.
  const showTrack = props.track.partnerships.length > 0;
  const afterTrack = showTrack ? 5 : 4;

  return (
    <div className="overflow-x-clip" style={PAPER_SCOPE}>
      <HackathonsHero />
      <Results index={1} />
      <PartnerSection index={2} />
      <Formats index={3} />
      {showTrack ? (
        <TrackRecord
          index={4}
          partnerships={props.track.partnerships}
          map={props.track.map}
        />
      ) : null}
      <HackathonLineup index={afterTrack} />
      <ParticipantSteps index={afterTrack + 1} />
      <PaperSection id="faq" tone="paper">
        <Container>
          <IndexBar index={afterTrack + 2} name="FAQ" />
          <SectionHead
            title={
              <>
                Questions, <Accent>answered</Accent>
              </>
            }
            description="For teams thinking about hosting one, then for participants."
          />
          <HackathonFaqList items={props.faqs} />
        </Container>
      </PaperSection>
      <PaperCta
        index={afterTrack + 3}
        title="Want to Host the Next One?"
        description="Tell us about your product and who should build with it. We'll design the hackathon around it."
      />
    </div>
  );
}
