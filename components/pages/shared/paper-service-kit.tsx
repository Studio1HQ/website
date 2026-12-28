"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import Logo from "@/components/ui/svgs/logo";
import {
  motion,
  useReducedMotion,
} from "motion/react";
import {
  ArrowUpRight,
  Check,
  Plus,
  RedditLogo,
} from "@phosphor-icons/react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Accent,
  FAINT,
  IndexBar,
  MUTED,
  SectionHead,
} from "@/components/paper/paper-sections";
import type { CaseStudyResultData } from "@/components/case-studies/case-study-result";
import type { ProcessStep } from "@/components/sections/process-scroller";
import { GRAIN, INK, PAPER, PRINT } from "@/lib/paper";
import { BrandText, ClientMark } from "@/components/pages/shared/brand-text";
import { cn } from "@/lib/utils";

const pad2 = (value: number) => String(value).padStart(2, "0");

/* ------------------------------------------------------------------ */
/* Section header: printed index line, then the framed headline        */
/* ------------------------------------------------------------------ */

export function ServiceHead({
  index,
  name,
  title,
  accent,
  description,
  aside,
}: {
  index: number;
  name: string;
  title: ReactNode;
  /** Trailing words printed in orange. */
  accent?: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <>
      <IndexBar index={index} name={name} aside={aside} />
      <SectionHead
        title={
          accent ? (
            <>
              {title} <Accent>{accent}</Accent>
            </>
          ) : (
            title
          )
        }
        description={description}
      />
    </>
  );
}

/** Small ink-on-paper chip, e.g. a badge or a format tag. */
export function PaperChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-[6px] bg-[#141414]/[0.05] px-2.5 py-1 text-[12px] font-medium text-[#141414]/75">
      {children}
    </span>
  );
}

/** Bullet list with small print-orange squares. */
export function PaperPoints({
  points,
  className,
}: {
  points: ReactNode[];
  className?: string;
}) {
  return (
    <ul className={cn("space-y-2.5", className)}>
      {points.map((point, index) => (
        <li
          key={index}
          className="flex items-start gap-2.5 text-[14px] leading-snug text-[#141414]"
        >
          <span
            aria-hidden
            className="mt-[6px] size-1.5 shrink-0"
            style={{ background: PRINT }}
          />
          <span className="min-w-0">{point}</span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Case study proof card (paper)                                       */
/* ------------------------------------------------------------------ */

/** Flat tile used for result numbers, as on the home page. */
const ENGRAVED =
  "rounded-[6px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08]";

const CARD =
  "group relative isolate overflow-hidden rounded-[6px] bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] transition-transform duration-500 ease-out hover:-translate-y-1 motion-reduce:transform-none";

/** A real image from each client's case study, for the featured banner. */
const CASE_ART: Record<string, string> = {
  "entelligence-ai":
    "/case-studies/entelligence-ai/openclaw-technical-deep-dive.webp",
  memori: "/case-studies/memori/memori-reddit-launch-stats.png",
  nebius: "/case-studies/nebius/workshop-dublin-poster.webp",
  litellm: "/case-studies/litellm/github-guides-activity.webp",
  tensorlake: "/case-studies/tensorlake/tensorlake-home.webp",
  jozu: "/case-studies/jozu/kubecon-jozu-booth.webp",
  openlore: "/case-studies/openlore/openlore-hackspire-talk.webp",
  corsair: "/case-studies/corsair/github-readme.webp",
};

/* Banner colours, cycled across the smaller cards. */
const CASE_TONES = [
  {
    bg: "#141414",
    ink: "#f4efe7",
    soft: "rgba(244,239,231,0.7)",
    pill: "#f4efe7",
    pillInk: "#141414",
  },
  {
    bg: "#ece2d3",
    ink: "#141414",
    soft: "rgba(20,20,20,0.62)",
    pill: "#141414",
    pillInk: "#f4efe7",
  },
];

function CasePill({
  bg,
  ink,
  company,
}: {
  bg: string;
  ink: string;
  company: string;
}) {
  return (
    <span
      className="inline-flex h-10 items-center gap-2 rounded-full pl-5 pr-1.5 text-[14px] font-medium transition-transform duration-300 group-hover:-translate-y-0.5"
      style={{ background: bg, color: ink }}
    >
      Read case study
      <span
        className="flex size-7 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
        style={{ background: PRINT }}
      >
        <ArrowUpRight weight="bold" className="size-3.5" />
      </span>
      <span className="sr-only">: {company}</span>
    </span>
  );
}

/** Logo tile that breaks out of the banner's top edge. */
function PoppingMark({ href }: { href: string }) {
  return (
    <span className="absolute -top-7 right-7 rotate-[6deg] transition-transform duration-500 ease-s1 group-hover:-translate-y-1 group-hover:rotate-[2deg]">
      <ClientMark
        href={href}
        className="size-16 rounded-[6px] bg-white p-2.5 shadow-[0_18px_34px_-16px_rgba(20,20,20,0.55)]"
      />
    </span>
  );
}

/**
 * The case image in a clean white frame: client logo and name in the
 * header, a small Studio1 badge on the right, the image below.
 */
function CaseFrame({
  study,
  art,
  imageHeight,
}: {
  study: CaseStudyResultData;
  art?: string;
  imageHeight: string;
}) {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-[6px] bg-white p-1.5 text-[#141414] shadow-[0_1px_0_rgba(27,23,20,0.06)] ring-1 ring-[#141414]/[0.07] transition-transform duration-700 ease-s1 group-hover:-translate-y-1">
      <div className="flex items-center gap-2 px-2 pb-2 pt-1">
        <ClientMark href={study.href} className="size-6 rounded-[5px] p-0.5" />
        <span className="truncate text-[12.5px] font-medium">
          {study.company}
        </span>
        <span className="ml-auto flex items-center gap-1 rounded-full bg-[#f97316] py-0.5 pl-1 pr-2 text-[10.5px] font-medium text-white">
          <Logo className="size-3.5 brightness-0 invert" knockout />
          Studio1
        </span>
      </div>
      <div
        className={cn(
          "relative overflow-hidden rounded-[6px] bg-[#f6f2ec]",
          imageHeight === "100%" && "min-h-0 flex-1",
        )}
        style={imageHeight === "100%" ? undefined : { height: imageHeight }}
      >
        {art ? (
          <Image
            src={art}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 600px"
            className="object-cover object-left-top"
          />
        ) : (
          <span className="absolute inset-x-0 top-5 flex justify-center">
            <ClientMark href={study.href} className="size-16 bg-white p-2.5" />
          </span>
        )}
      </div>
    </div>
  );
}

/** The study's stats as tidy chips inside the card's text column. */
function CaseChips({
  stats,
  dark,
  print,
}: {
  stats?: CaseStudyResultData["stats"];
  /** Chips on a dark card. */
  dark?: boolean;
  /** Chips on the flat print-orange card. */
  print?: boolean;
}) {
  if (!stats?.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {stats.slice(0, 3).map((stat, index) => (
        <li
          key={`${stat.value}-${index}`}
          className={cn(
            "flex items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-[12.5px] font-medium ring-1 ring-inset",
            print
              ? "text-white ring-white/40"
              : dark
                ? "bg-white/12 text-white ring-white/20"
                : "bg-white/70 text-[#141414] ring-[#141414]/[0.06]",
          )}
        >
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
              dark || print
                ? "bg-white text-[#141414]"
                : "bg-[#141414] text-white",
            )}
          >
            {stat.value}
          </span>
          {stat.label}
        </li>
      ))}
    </ul>
  );
}

/** One stat chip set across the image frame's edge, half on each side. */
function EdgeChip({
  stat,
  className,
}: {
  stat?: NonNullable<CaseStudyResultData["stats"]>[number];
  className?: string;
}) {
  if (!stat) return null;
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute z-10 hidden items-center gap-2 rounded-full bg-[#fbf9f5] py-1.5 pl-1.5 pr-4 text-[12.5px] font-medium text-[#141414] shadow-[0_14px_30px_-14px_rgba(20,20,20,0.5)] ring-1 ring-inset ring-[#141414]/[0.07] transition-transform duration-700 ease-s1 group-hover:-translate-y-1 md:flex",
        className,
      )}
    >
      <span className="rounded-full bg-[#f97316] px-2.5 py-0.5 text-[11px] font-semibold text-white">
        {stat.value}
      </span>
      {stat.label}
    </span>
  );
}

export function PaperCaseStudyCard({
  study,
  variant = "compact",
  position = 0,
}: {
  study: CaseStudyResultData;
  variant?: "featured" | "compact";
  density?: "default" | "dense";
  /** Index among the smaller cards, to alternate their colour. */
  position?: number;
}) {
  const slug = study.href.split("/").filter(Boolean).pop() ?? "";
  const art = study.art ?? CASE_ART[slug];

  if (variant === "featured") {
    return (
      <Link
        href={study.href}
        className="group relative isolate mt-8 grid overflow-visible rounded-[6px] text-white md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]"
        style={{ background: PRINT }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 rounded-[6px] opacity-[0.14] mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />
        {/* Large, faint Reddit marks in the background, where the reach came from */}
        {/reddit/i.test(study.heroLabel) ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[6px]"
          >
            <RedditLogo
              weight="fill"
              className="absolute -bottom-16 left-[30%] size-[300px] -rotate-[12deg] text-white/[0.09]"
            />
            <RedditLogo
              weight="fill"
              className="absolute -left-10 top-[38%] size-[150px] rotate-[10deg] text-white/[0.07]"
            />
            <RedditLogo
              weight="fill"
              className="absolute left-[44%] top-6 size-[90px] rotate-[18deg] text-white/[0.08]"
            />
          </span>
        ) : null}
        <div className="relative flex flex-col gap-6 p-7 md:p-10">
          <p className="text-[13px] font-medium text-white/75">
            {study.company} · {study.category}
          </p>
          <h3 className="text-[clamp(38px,4.4vw,64px)] font-normal leading-[1] tracking-[-0.05em]">
            {study.heroValue}
            <span className="mt-2 block text-[clamp(22px,2.2vw,32px)] leading-[1.15] tracking-[-0.035em] text-white/95">
              <BrandText text={study.heroLabel} color="#ffffff" />
            </span>
          </h3>
          <p className="max-w-[520px] text-[15.5px] leading-[1.6] text-white/85">
            {study.proof}
          </p>
          <CaseChips stats={study.stats?.slice(1)} print />
          <div className="mt-auto pt-2">
            <CasePill bg="#141414" ink="#f4efe7" company={study.company} />
          </div>
        </div>

        {/* Case image, running off the card's right edge */}
        <div className="relative min-h-[320px] md:min-h-0">
          <div className="absolute inset-0 overflow-hidden rounded-b-[6px] md:rounded-l-none md:rounded-r-[6px]">
            <div className="absolute inset-y-10 left-5 w-[118%] md:left-2">
              <CaseFrame study={study} art={art} imageHeight="100%" />
            </div>
          </div>
          <PoppingMark href={study.href} />
          <EdgeChip stat={study.stats?.[0]} className="-left-10 bottom-16" />
        </div>
      </Link>
    );
  }

  const tone = CASE_TONES[position % CASE_TONES.length];
  return (
    <Link
      href={study.href}
      className="group relative isolate mt-8 flex h-full min-h-[420px] flex-col gap-6 overflow-visible rounded-[6px] p-7 ring-1 ring-inset ring-[#141414]/[0.06] md:p-9"
      style={{ background: tone.bg, color: tone.ink }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 rounded-[6px] opacity-25 mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />

      <PoppingMark href={study.href} />
      {/* The text column stretches to the card's height so the "Read case
          study" pill sits at the same bottom edge on cards side by side. */}
      <div className="relative grid flex-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col gap-6">
          <p className="text-[13px] font-medium" style={{ color: tone.soft }}>
            {study.company} · {study.category}
          </p>
          <h3 className="text-[clamp(34px,3.6vw,52px)] font-normal leading-[1] tracking-[-0.05em]">
            {study.heroValue}
            <span className="mt-2 block text-[clamp(19px,1.7vw,24px)] leading-[1.2] tracking-[-0.03em]">
              <BrandText text={study.heroLabel} />
            </span>
          </h3>
          <p className="text-[15px] leading-[1.6]" style={{ color: tone.soft }}>
            {study.proof}
          </p>
          <CaseChips
            stats={study.stats?.slice(1)}
            dark={tone.bg === "#141414"}
          />
          <div className="mt-auto pt-2">
            <CasePill
              bg={tone.pill}
              ink={tone.pillInk}
              company={study.company}
            />
          </div>
        </div>
        <div className="relative hidden lg:block lg:self-center">
          <div className="relative -mr-9 overflow-hidden rounded-r-[6px]">
            <div className="w-[108%]">
              <CaseFrame study={study} art={art} imageHeight="210px" />
            </div>
          </div>
          <EdgeChip stat={study.stats?.[0]} className="-bottom-4 -left-8" />
        </div>
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Process: orange panel and step cards inside one outer card          */
/* ------------------------------------------------------------------ */

const ORANGE_PANEL = { background: PRINT };

const STORY_EASE = [0.16, 1, 0.3, 1] as const;

/** Sweeps an orange highlighter across one phrase of a sentence. */
function UnderlinedPhrase({
  text,
  phrase,
  reduceMotion,
}: {
  text: string;
  phrase?: string;
  reduceMotion: boolean | null;
}) {
  const at = phrase ? text.indexOf(phrase) : -1;
  if (!phrase || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <motion.span
        className="rounded-[3px] bg-no-repeat px-0.5 text-[#141414] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
        style={{
          backgroundImage:
            "linear-gradient(transparent 52%, rgba(249,115,22,0.24) 52%, rgba(249,115,22,0.24) 94%, transparent 94%)",
          backgroundPosition: "0 0",
        }}
        initial={reduceMotion ? false : { backgroundSize: "0% 100%" }}
        animate={{ backgroundSize: "100% 100%" }}
        transition={{ duration: 0.8, ease: STORY_EASE, delay: 0.25 }}
      >
        {phrase}
      </motion.span>
      {text.slice(at + phrase.length)}
    </>
  );
}

/**
 * Desktop process: every step visible at once. A rail of numbered stops
 * draws itself in orange as the section scrolls into view, and each stop
 * sits over a card with the step, what it means, and what you get from it.
 */
function ProcessStory({
  title,
  accent,
  description,
  steps,
  stepLabel,
}: {
  title: ReactNode;
  accent?: ReactNode;
  description?: ReactNode;
  steps: ProcessStep[];
  stepLabel: string;
}) {
  const reduceMotion = useReducedMotion();
  const columns = { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` };

  return (
    <div className="mt-8 hidden xl:block">
      <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] items-end gap-16">
        <h2 className="max-w-[640px] text-[48px] font-medium leading-[1.04] tracking-[-0.05em]">
          {title}
          {accent ? (
            <>
              {" "}
              <span className="whitespace-nowrap" style={{ color: PRINT }}>{accent}</span>
            </>
          ) : null}
        </h2>
        <div className="pb-1">
          {description ? (
            <p className="max-w-[460px] text-[17px] leading-[1.6] text-[#141414]/70">{description}</p>
          ) : null}
          <p className={cn("mt-5 flex items-center gap-3 text-[13px] font-medium tabular-nums", FAINT)}>
            <span>{pad2(steps.length)} {stepLabel.toLowerCase()}s</span>
            <span className="h-px w-10 bg-[#141414]/25" />
            <span>{steps.map((step) => step.name).join(" · ")}</span>
          </p>
        </div>
      </div>

      {/* The rail: each stop draws an orange connector to the next one */}
      <div className="relative mt-14">
        <ol className="relative grid gap-5" style={columns}>
          {steps.map((step, position) => {
            const StepIcon = step.icon;
            const last = position === steps.length - 1;
            return (
              <motion.li
                key={step.name}
                className="group relative flex min-w-0 flex-col"
                initial={reduceMotion ? false : { opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "0px 0px -15% 0px" }}
                transition={{ duration: 0.8, ease: STORY_EASE, delay: 0.15 + position * 0.14 }}
              >
                {last ? null : (
                  <span aria-hidden className="absolute left-[52px] right-[-12px] top-[21px] h-[2px] bg-[#141414]/10">
                    <motion.span
                      className="absolute inset-0 origin-left"
                      style={{ background: PRINT }}
                      initial={reduceMotion ? false : { scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true, margin: "0px 0px -15% 0px" }}
                      transition={{ duration: 0.7, ease: STORY_EASE, delay: 0.35 + position * 0.25 }}
                    />
                  </span>
                )}
                <span
                  className={cn(
                    "relative z-10 flex size-11 items-center justify-center rounded-full text-[13px] font-medium tabular-nums ring-4 ring-[#f4efe7]",
                    last ? "text-white" : "bg-[#141414] text-white",
                  )}
                  style={last ? { background: PRINT } : undefined}
                >
                  {pad2(position + 1)}
                </span>
                <article className="mt-6 flex flex-1 flex-col rounded-[6px] bg-[#fbf9f5] p-6 ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] transition-[transform,box-shadow] duration-500 group-hover:-translate-y-1 group-hover:shadow-[0_1px_0_rgba(20,20,20,0.04),0_30px_56px_-30px_rgba(20,20,20,0.45)]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex size-10 items-center justify-center rounded-[6px] bg-[#f4efe7] text-[#141414] ring-1 ring-inset ring-[#141414]/[0.08] transition-colors duration-500 group-hover:text-[#f97316]">
                      <StepIcon className="size-5" />
                    </span>
                    <span className={cn("text-[12px] font-medium tabular-nums", FAINT)}>
                      {stepLabel} {pad2(position + 1)}
                    </span>
                  </div>
                  <h3 className="mt-5 text-[23px] font-medium leading-tight tracking-[-0.035em]">{step.name}</h3>
                  <p className={cn("mt-3 min-h-[120px] text-[15px] leading-[1.6]", MUTED)}>
                    <UnderlinedPhrase text={step.description} phrase={step.highlight} reduceMotion={reduceMotion} />
                  </p>
                  <ul className="mt-5 grid gap-2.5 border-t border-[#141414]/10 pt-5">
                    {step.details.map((detail, detailIndex) => (
                      <li key={detailIndex} className="flex items-start gap-2.5 text-[14px] font-medium leading-snug">
                        <Check weight="bold" className="mt-[2px] size-4 shrink-0" style={{ color: PRINT }} />
                        <div className="min-w-0">{detail}</div>
                      </li>
                    ))}
                  </ul>
                </article>
              </motion.li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function PaperServiceProcess({
  index,
  name = "Process",
  title,
  accent,
  description,
  steps,
  stepLabel = "Step",
}: {
  index: number;
  name?: string;
  title: ReactNode;
  accent?: ReactNode;
  description?: ReactNode;
  steps: ProcessStep[];
  stepLabel?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <>
      <IndexBar index={index} name={name} />
      <ProcessStory
        title={title}
        accent={accent}
        description={description}
        steps={steps}
        stepLabel={stepLabel}
      />
      {/* Phones and tablets: the orange panel and step cards in one outer card */}
      <div className="mt-8 min-w-0 rounded-[6px] xl:hidden bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] p-2 sm:p-2.5">
        <div className="grid gap-2 sm:gap-2.5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div
              className="relative isolate flex flex-col justify-between gap-10 overflow-hidden rounded-[4px] px-6 py-10 text-white md:px-10 md:py-12 lg:min-h-[440px]"
              style={ORANGE_PANEL}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
                style={{ backgroundImage: GRAIN }}
              />
              {/* A role=heading, not an h2: the xl story above holds the page's h2 */}
              <p
                role="heading"
                aria-level={2}
                className="max-w-[520px] text-[32px] font-medium leading-[1.15] tracking-[-0.045em] sm:text-[40px] lg:text-[44px]"
              >
                {title}
                {accent ? (
                  <>
                    {" "}
                    <span className="text-[#141414]">{accent}</span>
                  </>
                ) : null}
              </p>
              <div>
                {description ? (
                  <p className="max-w-[420px] text-[16px] leading-relaxed text-white/90 md:text-[17px]">
                    {description}
                  </p>
                ) : null}
                <p className="mt-8 flex flex-wrap items-center gap-3 text-[13px] font-medium text-white/80">
                  <span className="tabular-nums">{pad2(steps.length)}</span>
                  <span className="h-px w-10 bg-white/50" />
                  {steps.map((step) => step.name).join(" · ")}
                </p>
              </div>
            </div>
          </div>

          {/* Flat paper tray holding one white card per step */}
          <ol className="flex flex-col gap-2 rounded-[4px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08] p-2 sm:p-2.5">
            {steps.map((step, position) => {
              const StepIcon = step.icon;
              return (
                <motion.li
                  key={step.name}
                  initial={
                    reduceMotion
                      ? false
                      : { opacity: 0, y: 48, scale: 0.97, filter: "blur(12px)" }
                  }
                  whileInView={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    filter: "blur(0px)",
                  }}
                  viewport={{ once: false, margin: "0px 0px -12% 0px" }}
                  transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
                  className="group rounded-[4px] bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] p-5 sm:p-6"
                >
                  <div className="flex items-start gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-[6px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08] text-[#141414] transition-colors duration-500 group-hover:text-[#f97316]">
                      <StepIcon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-[12px] font-medium tabular-nums",
                          FAINT,
                        )}
                      >
                        {stepLabel} {pad2(position + 1)} / {pad2(steps.length)}
                      </p>
                      <h3 className="mt-0.5 text-[21px] font-medium leading-tight tracking-[-0.035em] md:text-[23px]">
                        {step.name}
                      </h3>
                    </div>
                  </div>
                  <p className={cn("mt-4 text-[15px] leading-[1.6]", MUTED)}>
                    {step.description}
                  </p>
                  <ul className="mt-5 grid gap-x-5 gap-y-2.5 rounded-[4px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08] p-4 sm:grid-cols-2">
                    {step.details.map((detail, detailIndex) => (
                      <li
                        key={detailIndex}
                        className="flex items-start gap-2.5 text-[14px] font-medium leading-snug text-[#141414]"
                      >
                        <Check
                          weight="bold"
                          className="mt-[2px] size-4 shrink-0"
                          style={{ color: PRINT }}
                        />
                        <div className="min-w-0">{detail}</div>
                      </li>
                    ))}
                  </ul>
                </motion.li>
              );
            })}
          </ol>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* FAQ (paper): same copy and JSON-LD as components/landing/faq        */
/* ------------------------------------------------------------------ */

type FaqEntry = { question: string; answer: string };

export function PaperServiceFaq({
  index,
  items,
  subtitle,
  action,
}: {
  index: number;
  items: FaqEntry[];
  subtitle?: string;
  /** Replaces the default "Book a call" button beside the heading. */
  action?: ReactNode;
}) {
  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
      />
      <IndexBar index={index} name="FAQ" />
      {/* Head on top, then the questions one after another */}
      <SectionHead
        title={
          <>
            Frequently Asked <Accent>Questions</Accent>
          </>
        }
        description={
          subtitle ?? "Everything you need to know about working with Studio1."
        }
        actionEnd
        action={
          action ?? (
            <a
              href="https://cal.com/studio1/collab"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex h-12 items-center gap-3 rounded-full py-1.5 pl-6 pr-1.5 text-[15px] font-medium transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none"
              style={{ background: INK, color: PAPER }}
            >
              Book a call
              <span
                className="flex size-9 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
                style={{ background: PRINT }}
              >
                <ArrowUpRight weight="bold" className="size-4" />
              </span>
            </a>
          )
        }
      />
      <div className="mt-10">
        {/* Questions in one white card, hairline rows */}
        <div className="min-w-0 rounded-[6px] bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] px-6 py-2 sm:px-8">
          <Accordion type="single" collapsible className="w-full">
            {items.map((item, position) => (
              <AccordionItem
                key={item.question}
                value={`faq-${position}`}
                className="border-b border-[#141414]/10 last:border-b-0"
              >
                <AccordionTrigger
                  className={cn(
                    "group gap-5 py-5 text-left hover:no-underline sm:py-6",
                    "[&>svg]:hidden",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316] focus-visible:ring-offset-2",
                  )}
                >
                  <span
                    aria-hidden
                    className="w-7 shrink-0 text-[13px] font-medium tabular-nums text-[#141414]/35 transition-colors group-data-[state=open]:text-[#f97316]"
                  >
                    {pad2(position + 1)}
                  </span>
                  <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug tracking-[-0.02em] text-[#141414] transition-colors duration-200 group-hover:text-[#f97316] group-data-[state=open]:text-[#f97316] sm:text-[17px]">
                    {item.question}
                  </span>
                  <span
                    aria-hidden
                    className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08] text-[#141414]/55 transition-colors group-data-[state=open]:bg-[#f97316] group-data-[state=open]:text-white group-data-[state=open]:ring-[#f97316]"
                  >
                    <Plus
                      weight="bold"
                      className="size-3.5 transition-transform duration-300 group-data-[state=open]:rotate-45"
                    />
                  </span>
                </AccordionTrigger>
                <AccordionContent
                  className={cn(
                    "max-w-[760px] pb-6 pl-12 pr-12 text-[15px] leading-[1.7]",
                    MUTED,
                  )}
                >
                  <p>{item.answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </>
  );
}
