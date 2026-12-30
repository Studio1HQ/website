"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import Image, { type StaticImageData } from "next/image";
import NebiusInk from "@/public/assets/logos/ink/nebius-ink.png";
import BrightDataInk from "@/public/assets/logos/ink/brightdata-ink.png";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpenText,
  Compass,
  Lightbulb,
  Megaphone,
  PenNib,
  RocketLaunch,
  SealCheck,
  TrendUp,
  UsersThree,
  VideoCamera,
  Star,
  Stack,
  PlugsConnected,
  Eye,
  Robot,
  Article,
  CalendarCheck,
  Handshake,
  CheckCircle,
  Code,
  Ticket,
  type Icon,
} from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { trustedbyLogo } from "@/constants/data";
import { homeFeatures, homeTestimonials } from "@/data/home";
import { COMPANY_MARKS, companyOf } from "@/lib/testimonials";
import { NumericText } from "@/components/ui/num";
import Logo from "@/components/ui/svgs/logo";
import { cn } from "@/lib/utils";
import { Container, EASE } from "@/components/home/ui";
import {
  AnimatePresence,
  animate,
  motion,
  useAnimationFrame,
  useMotionValue,
  useMotionValueEvent,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import AsciiHands from "@/components/home/ascii-hands";
import { CountryFlag } from "./country-flag";
import { reveal, useReveal } from "./use-reveal";
import { preloadLocators } from "./country-locator";
import {
  Cursor,
  GRAIN,
  INK,
  NIGHT,
  PAPER,
  PRINT,
  PrintBlock,
  SWATCHES,
  SelectionFrame,
} from "./paper-hero";

/* ------------------------------------------------------------------ */
/* Theme: every section is either the paper sheet or a black band.     */
/* Colours come from CSS variables so one set of classes serves both.  */
/* ------------------------------------------------------------------ */

type Tone = "paper" | "night";

const THEMES: Record<Tone, CSSProperties> = {
  paper: {
    "--p-bg": PAPER,
    "--p-fg": INK,
    "--p-muted": "rgba(20,20,20,0.62)",
    "--p-faint": "rgba(20,20,20,0.32)",
    "--p-line": "rgba(20,20,20,0.14)",
    "--p-card": "#ffffff",
    "--p-invert": 0,
  } as CSSProperties,
  night: {
    "--p-bg": NIGHT,
    "--p-fg": PAPER,
    "--p-muted": "rgba(244,239,231,0.62)",
    "--p-faint": "rgba(244,239,231,0.32)",
    "--p-line": "rgba(244,239,231,0.14)",
    "--p-card": "#1d1d1d",
    "--p-invert": 1,
  } as CSSProperties,
};

export const FG = "text-[var(--p-fg)]";
export const MUTED = "text-[var(--p-muted)]";
export const FAINT = "text-[var(--p-faint)]";
export const LINE = "border-[var(--p-line)]";
/** Hairline grid: outer left/top border, each cell adds right/bottom. */
export const GRID = "grid gap-2";
/** The hero's card: white, hairline ring, rounded corners. */
export const CELL =
  "rounded-[6px] bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] transition-transform duration-500 ease-out hover:-translate-y-1 motion-reduce:transform-none";

export function PaperSection({
  id,
  tone,
  children,
  backdrop,
  className,
}: {
  id?: string;
  tone: Tone;
  children: ReactNode;
  /** Full-width art behind the content; it stays put while the content rises in. */
  backdrop?: ReactNode;
  className?: string;
}) {
  const { ref, shown } = useReveal<HTMLDivElement>();
  return (
    <section
      id={id}
      className={cn(
        "relative isolate overflow-clip py-14 md:py-20",
        FG,
        className,
      )}
      style={{ ...THEMES[tone], background: "var(--p-bg)" }}
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 -z-10",
          tone === "night"
            ? "opacity-[0.16] mix-blend-screen"
            : "opacity-30 mix-blend-multiply",
        )}
        style={{ backgroundImage: GRAIN }}
      />
      {backdrop}
      <motion.div ref={ref} initial={false} animate={reveal(shown)}>
        {children}
      </motion.div>
    </section>
  );
}

/** Printed index line at the top of each section: "02 — Services". */
export function IndexBar({
  index,
  name,
  aside,
}: {
  index: number;
  name: string;
  aside?: ReactNode;
}) {
  return (
    <div
      data-index-bar
      className="flex items-center justify-between gap-6 text-[13px] font-medium"
    >
      <span className="flex items-center gap-3">
        <span className="tabular-nums" style={{ color: PRINT }}>
          {String(index).padStart(2, "0")}
        </span>
        <span aria-hidden className={FAINT}>
          —
        </span>
        <span>{name}</span>
      </span>
      {aside ? (
        <span className={cn("hidden text-right sm:block", MUTED)}>{aside}</span>
      ) : null}
    </div>
  );
}

/** Headline framed like the hero: selection frame, highlight block, cursor. */
export function SectionHead({
  title,
  description,
  action,
  actionEnd = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  label?: string;
  /** Push the action to the right edge (wide sections). */
  actionEnd?: boolean;
}) {
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
      <h2 className="max-w-[760px] text-[32px] font-medium leading-[1.2] tracking-[-0.045em] sm:text-[40px] lg:text-[46px]">
        <span>{title}</span>
      </h2>
      {description || action ? (
        <div
          className={cn(
            "flex flex-col items-start gap-6 lg:pb-2",
            actionEnd && "lg:items-end",
          )}
        >
          {description ? (
            <p className={cn("max-w-[440px] text-[16px] leading-[1.6]", MUTED)}>
              {description}
            </p>
          ) : null}
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function Accent({ children }: { children: ReactNode }) {
  return <span style={{ color: PRINT }}>{children}</span>;
}

export function OutlineLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group inline-flex h-12 items-center gap-2 rounded-full border-[1.5px] border-[var(--p-fg)] px-6 text-[15px] font-medium transition-colors hover:bg-[var(--p-fg)] hover:text-[var(--p-bg)]"
    >
      {children}
      <ArrowUpRight
        weight="bold"
        className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

/** "Selected in a design tool" overlay for one card in a grid. */
export function Selected({ label }: { label: string }) {
  return (
    <SelectionFrame
      label={label}
      labelPosition="top-left"
      className="pointer-events-none absolute -inset-px z-10"
    >
      <span />
    </SelectionFrame>
  );
}

/* ------------------------------------------------------------------ */
/* 01 — Logos (paper)                                                  */
/* ------------------------------------------------------------------ */

const LOGO_CELLS = 12;

/**
 * Rendered height (px) per wordmark, so every logo carries about the same
 * visual weight. Worked out from each file's trimmed aspect ratio and the
 * empty space around the mark: wide marks sit lower, compact ones taller.
 */
const LOGO_HEIGHT: Record<string, number> = {
  Nebius: 19,
  "Bright Data": 25,
  InsForge: 26.8,
  Weaviate: 18.8,
  "Maxim AI": 44,
  "Interact AI": 22.9,
  Stream: 21.1,
  Permit: 32.6,
  "TestMu AI": 27.5,
  Memori: 31.6,
  Motia: 23,
  Graphite: 24.5,
  Eachlabs: 19.7,
  Entelligence: 19.7,
  Latitude: 20.7,
  Ragie: 21.7,
  Encore: 22,
  ReadySet: 23.1,
  CopilotKit: 23.3,
  Crawlee: 40,
  Tolgee: 29.5,
  Nitric: 40,
  WebCrumbs: 21.9,
  SwytchCode: 26.5,
  StackQL: 32,
  Opire: 19,
  "Novita AI": 22,
};
/**
 * Transparent wordmarks for logos whose shared file has a solid background,
 * which would ink into a block. Home strip only; other sections keep theirs.
 */
const INK_SRC: Record<string, StaticImageData> = {
  Nebius: NebiusInk,
  "Bright Data": BrightDataInk,
};

/** Bright Data is only in the home strip, so it isn't in the shared list. */
const BRIGHT_DATA_LOGO = {
  name: "Bright Data",
  image: BrightDataInk,
  isWhite: false,
  alt: "Bright Data",
} as (typeof trustedbyLogo)[number];

/** Logos drawn on a white square: multiplied onto the card instead of inked. */
const ON_WHITE = new Set(["LiteLLM"]);

export function InkLogo({ item }: { item: (typeof trustedbyLogo)[number] }) {
  const beside = "showNameBeside" in item && item.showNameBeside;
  const height = beside ? 26 : (LOGO_HEIGHT[item.name] ?? 24);
  return (
    <span className="flex max-w-full items-center justify-center gap-2 [--logo-scale:0.72] sm:[--logo-scale:1]">
      <Image
        src={INK_SRC[item.name] ?? item.image}
        alt={item.alt ?? item.name}
        style={{ height: `calc(${height}px * var(--logo-scale))` }}
        className={cn(
          "w-auto max-w-full shrink-0 object-contain",
          ON_WHITE.has(item.name)
            ? "[filter:grayscale(1)_contrast(1.5)_brightness(0.75)]"
            : "[filter:grayscale(1)_brightness(0)_invert(var(--p-invert,0))]",
        )}
      />
      {beside ? (
        <span className="whitespace-nowrap text-[13px] font-medium sm:text-[16px]">
          {item.name}
        </span>
      ) : null}
    </span>
  );
}

export function PaperLogos() {
  // Logos that print as solid blocks are left out.
  const logos = trustedbyLogo
    .filter(
      (item) =>
        !["Velt", "CodeRabbit", "StackQL", "Ittybit"].includes(item.name),
    )
    .flatMap((item) => (item.name === "Nebius" ? [item, BRIGHT_DATA_LOGO] : [item]));
  const cells = Array.from({ length: LOGO_CELLS }, (_, cell) =>
    logos.filter((_, index) => index % LOGO_CELLS === cell),
  );
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Every cell swaps together, on one calm beat.
    const id = window.setInterval(() => setTick((value) => value + 1), 3200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <PaperSection id="trusted" tone="paper">
      <Container>
        <IndexBar
          index={1}
          name="Trusted by"
          aside="35+ devtool teams"
        />
        <ul
          role="list"
          className={cn("mt-8 grid-cols-3 sm:grid-cols-4 lg:grid-cols-6", GRID)}
        >
          {cells.map((cellLogos, cell) => {
            const active = tick % cellLogos.length;
            return (
              <li
                key={cell}
                className="relative h-16 overflow-hidden rounded-[6px] bg-[#fbf9f5] sm:h-24 ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)]"
              >
                {cellLogos.map((item, index) => (
                  <span
                    key={item.name}
                    aria-hidden={index !== active}
                    className={cn(
                      "absolute inset-0 flex items-center justify-center px-4 transition-[opacity,transform] ease-out",
                      index === active
                        ? "translate-y-0 opacity-100 delay-300 duration-500"
                        : "-translate-y-2 opacity-0 duration-300",
                    )}
                  >
                    <InkLogo item={item} />
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 02 — About + numbers (paper)                                        */
/* ------------------------------------------------------------------ */

const STATS = [
  {
    value: 35,
    suffix: "",
    label: "Devtool teams",
    icons: [UsersThree, Code, Star],
  },
  {
    value: 3,
    suffix: "M",
    label: "Total content views",
    icons: [Eye, TrendUp, Article],
  },
  {
    value: 40,
    suffix: "",
    label: "Developer events",
    icons: [Ticket, CalendarCheck, UsersThree],
  },
  {
    value: 30,
    suffix: "",
    label: "Partnerships",
    icons: [Handshake, PlugsConnected, SealCheck],
  },
];

/** Scroll progress window for token `index` of `count`, overlapping a little. */
function tokenRange(index: number, count: number): [number, number] {
  const start = index / count;
  return [start, Math.min(1, start + 2.5 / count)];
}

/** A word that fills from faint to ink (or to print orange) as it scrolls in. */
function RevealWord({
  progress,
  range,
  accent,
  children,
}: {
  progress: MotionValue<number>;
  range: [number, number];
  accent?: boolean;
  children: ReactNode;
}) {
  const opacity = useTransform(progress, range, [0.12, 1]);
  const y = useTransform(progress, range, [14, 0]);
  const filter = useTransform(progress, range, ["blur(6px)", "blur(0px)"]);
  const color = useTransform(
    progress,
    range,
    accent ? ["#141414", PRINT] : ["#141414", "#141414"],
  );
  return (
    <>
      <motion.span
        style={{ opacity, y, filter, color }}
        className="inline-block will-change-transform"
      >
        {children}
      </motion.span>{" "}
    </>
  );
}

/** An inline service chip: the icon tile springs in when its turn comes. */
function RevealChip({
  progress,
  range,
  href,
  icon,
  children,
}: {
  progress: MotionValue<number>;
  range: [number, number];
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  const raw = useTransform(progress, range, [0, 1]);
  const t = useSpring(raw, { stiffness: 260, damping: 22, mass: 0.6 });
  const scale = useTransform(t, [0, 1], [0.2, 1]);
  const rotate = useTransform(t, [0, 1], [-28, 0]);
  const opacity = useTransform(raw, [0, 0.4, 1], [0.16, 0.6, 1]);
  return (
    <Link
      href={href}
      className="inline-flex items-baseline gap-[0.28em] underline decoration-[var(--p-line)] decoration-2 underline-offset-[0.16em] transition-colors hover:decoration-[#f97316]"
    >
      <motion.span
        style={{ scale, rotate, background: PRINT }}
        className="inline-flex size-[1em] translate-y-[0.12em] items-center justify-center rounded-[0.18em] text-white [&_svg]:size-[0.62em]"
      >
        {icon}
      </motion.span>
      <motion.span style={{ opacity }}>{children}</motion.span>
    </Link>
  );
}

type AboutToken =
  | { kind: "word"; text: string; accent?: boolean }
  | { kind: "chip"; text: string; href: string; icon: ReactNode };

const ABOUT_TOKENS: AboutToken[] = [
  { kind: "word", text: "Studio1", accent: true },
  ...(
    "is a DevRel and developer marketing agency for DevTools. We produce".split(
      " ",
    ) as string[]
  ).map((text): AboutToken => ({ kind: "word", text })),
  {
    kind: "chip",
    text: "tutorials,",
    href: "/technical-content-marketing",
    icon: <PenNib weight="fill" />,
  },
  {
    kind: "chip",
    text: "docs,",
    href: "/developer-documentation-dx-audit",
    icon: <BookOpenText weight="fill" />,
  },
  {
    kind: "chip",
    text: "videos,",
    href: "/developer-video-production",
    icon: <VideoCamera weight="fill" />,
  },
  ...(
    "launches, and developer programs that drive adoption.".split(
      " ",
    ) as string[]
  ).map((text): AboutToken => ({ kind: "word", text })),
];

function AboutStatement() {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.92", "end 0.42"],
  });
  const progress = useTransform(scrollYProgress, (value) =>
    reduceMotion ? 1 : value,
  );
  const count = ABOUT_TOKENS.length;

  return (
    <p
      ref={ref}
      className="text-[24px] font-medium leading-[1.3] tracking-[-0.04em] sm:text-[30px] lg:text-[36px]"
    >
      {ABOUT_TOKENS.map((token, index) => {
        const range = tokenRange(index, count);
        // Chip text carries its trailing comma; split it off the link.
        if (token.kind === "chip") {
          const label = token.text.replace(/,$/, "");
          return (
            <span key={index}>
              <RevealChip
                progress={progress}
                range={range}
                href={token.href}
                icon={token.icon}
              >
                {label}
              </RevealChip>
              <RevealWord progress={progress} range={range}>
                ,
              </RevealWord>
            </span>
          );
        }
        return (
          <RevealWord
            key={index}
            progress={progress}
            range={range}
            accent={token.accent}
          >
            {token.text}
          </RevealWord>
        );
      })}
    </p>
  );
}

function AboutMark() {
  const ref = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start 0.95", "start 0.55"],
  });
  const t = useSpring(scrollYProgress, { stiffness: 200, damping: 26 });
  const scale = useTransform(t, [0, 1], reduceMotion ? [1, 1] : [0.7, 1]);
  const rotate = useTransform(t, [0, 1], reduceMotion ? [0, 0] : [-14, 0]);
  return (
    <motion.div
      ref={ref}
      style={{ scale, rotate }}
      className="relative w-fit origin-bottom-left"
    >
      <SelectionFrame
        label="studio1-mark"
        labelPosition="top-left"
        className="p-1.5"
      >
        <PrintBlock className="flex size-[120px] items-center justify-center lg:size-[140px]">
          <Logo className="relative size-[62%] brightness-0 invert" knockout />
        </PrintBlock>
      </SelectionFrame>
    </motion.div>
  );
}

/** Counts up from zero each time the number scrolls into view. */
export function CountUp({
  value,
  suffix = "",
}: {
  value: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { margin: "-15% 0px" });
  const reduceMotion = useReducedMotion();
  // The server HTML carries the real number, for crawlers and AI agents that
  // don't run JavaScript; it resets to zero in the browser to count up.
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduceMotion) return;
    // Out of view: reset, so it counts again on the way back in.
    if (!inView) {
      setShown(0);
      return;
    }
    const controls = animate(0, value, {
      duration: 1.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setShown(latest),
    });
    return () => controls.stop();
  }, [inView, reduceMotion, value]);

  // Small values count in whole steps; "3M" counts in tenths.
  const text =
    value < 5 && shown < value ? shown.toFixed(1) : String(Math.round(shown));
  return (
    <span ref={ref} className="tabular-nums">
      {text}
      {suffix}
    </span>
  );
}

export function PaperPositioning() {
  const reduceMotion = useReducedMotion();
  const cta = useTranslations("CTA");
  return (
    <PaperSection id="about" tone="paper">
      <Container>
        <IndexBar
          index={2}
          name="About Studio1"
          aside={`${cta("bullets.content")} · ${cta("bullets.turnaround")}`}
        />
        <div className="mt-12 grid gap-12 lg:grid-cols-[180px_minmax(0,1fr)] lg:gap-16">
          <AboutMark />
          <AboutStatement />
        </div>

        <ul
          role="list"
          className={cn("mt-10 grid-cols-2 lg:grid-cols-4", GRID)}
        >
          {STATS.map((stat, index) => {
            const isPrint = index === 1;
            return (
              <li
                key={stat.label}
                className={cn(
                  "group relative isolate flex flex-col justify-between gap-6 overflow-hidden p-6 text-left md:p-8 [&>*:not(canvas)]:relative",
                  CELL,
                  isPrint && "text-white",
                )}
                style={isPrint ? { background: PRINT } : undefined}
              >
                {/* Ink grain over the print card, as on the hero */}
                {isPrint ? (
                  <span
                    aria-hidden
                    className="pointer-events-none !absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
                    style={{ backgroundImage: GRAIN }}
                  />
                ) : null}
                <p className="text-[40px] font-medium leading-[0.95] tracking-[-0.05em] md:text-[46px]">
                  <CountUp value={stat.value} suffix={stat.suffix} />
                  {isPrint ? "+" : <Accent>+</Accent>}
                </p>
                <p
                  className={cn(
                    "text-[14px]",
                    isPrint ? "text-white/85" : MUTED,
                  )}
                >
                  {stat.label}
                </p>
              </li>
            );
          })}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* Creation: the two hands reaching for the Studio1 mark (paper)       */
/* ------------------------------------------------------------------ */

export function PaperCreation() {
  return (
    <PaperSection tone="paper">
      <Container>
        {/* Same particle hands as the homepage, in orange: they assemble and
            reach for the Studio1 mark as the section scrolls in. */}
        <div className="relative mx-auto flex w-fit items-center justify-center">
          <AsciiHands color="249,115,22" />
          <div className="relative">
            <SelectionFrame label="studio1-mark" className="p-2">
              <PrintBlock className="flex size-[150px] items-center justify-center md:size-[180px]">
                <Logo className="relative size-[56%] brightness-0 invert" knockout />
              </PrintBlock>
            </SelectionFrame>
            <Cursor className="absolute -bottom-8 -right-6" />
          </div>
        </div>
        <p
          className={cn(
            "mx-auto mt-8 max-w-[520px] text-center text-[16px] leading-[1.6]",
            MUTED,
          )}
        >
          Written by engineers. Measured by developer adoption.
        </p>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 03 — Services (paper)                                               */
/* ------------------------------------------------------------------ */

type OfferingCopy = { label: string; description: string };

const OFFERING_ICONS: Icon[] = [
  PenNib,
  Megaphone,
  VideoCamera,
  Lightbulb,
  BookOpenText,
  TrendUp,
  RocketLaunch,
  UsersThree,
];

const OFFERING_LINKS = [
  "/technical-content-marketing#technical-content-writing",
  "/developer-relations-growth-campaigns#developer-advocacy",
  "/developer-video-production#tech-video-production",
  "/developer-video-production#content-creation",
  "/developer-documentation-dx-audit#documentation-dx-audits",
  "/developer-relations-growth-campaigns#organic-growth-campaign",
  "/product-launch-service",
  "/influencer-marketing-agency",
];

/** Content first, then growth, matching the two service disciplines. */
const ORDER = [0, 2, 3, 4, 1, 5, 6, 7];

export function PaperServices() {
  const t = useTranslations("HomeDomains");
  const nav = useTranslations("Nav");
  const footer = useTranslations("Footer");
  const offerings = t.raw("offerings") as OfferingCopy[];

  return (
    <PaperSection id="service-offerings" tone="paper">
      <Container>
        <IndexBar
          index={3}
          name="Services"
          aside={`${nav("items.content")} · ${footer("links.growth")}`}
        />
        <SectionHead
          title={
            <>
              Everything developers need to{" "}
              <Accent>find, trust, and adopt</Accent> your product
            </>
          }
          action={<OutlineLink href="/services">Explore services</OutlineLink>}
        />

        <ul
          role="list"
          className="mt-10 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {ORDER.map((id, position) => {
            const OfferingIcon = OFFERING_ICONS[id];
            const offering = offerings[id];
            if (!offering) return null;
            return (
              <li key={id} className="relative min-w-0">
                {position === 0 ? (
                  <Selected label="card / service-selected" />
                ) : null}
                <Link
                  href={OFFERING_LINKS[id]}
                  className={cn(
                    "group relative isolate flex h-full min-h-[220px] flex-col overflow-hidden rounded-[6px] bg-[#fbf9f5] ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] p-5 transition-transform duration-500 hover:-translate-y-1 [&>*:not(canvas)]:relative",
                  )}
                >
                  {/* Hover: flat print orange with ink grain rises from the bottom edge */}
                  <span
                    aria-hidden
                    className="pointer-events-none !absolute inset-0 -z-[5] translate-y-8 opacity-0 transition-[opacity,transform] duration-700 ease-out-quint group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:translate-y-0"
                    style={{ background: PRINT }}
                  >
                    <span
                      className="absolute inset-0 opacity-[0.14] mix-blend-multiply"
                      style={{ backgroundImage: GRAIN }}
                    />
                  </span>
                  <span className="flex w-full items-start justify-between">
                    <span
                      className="flex size-11 items-center justify-center text-[#f4efe7]"
                      style={{ background: INK }}
                    >
                      <OfferingIcon weight="regular" className="size-5" />
                    </span>
                    <ArrowUpRight
                      weight="bold"
                      className="size-4 text-[#141414]/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
                    />
                  </span>
                  <h3 className="mt-10 text-[18px] font-medium leading-tight tracking-[-0.025em] transition-colors duration-500 group-hover:text-white">
                    {offering.label}
                  </h3>
                  <p
                    className={cn(
                      "mt-2 text-[14px] leading-[1.55] transition-colors duration-500 group-hover:text-white/90",
                      MUTED,
                    )}
                  >
                    {offering.description}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className={cn("mt-8 text-center text-[15px]", MUTED)}>
          Growing an open-source project?{" "}
          <Link
            href="/github-growth-agency"
            className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
          >
            See our GitHub growth agency work
          </Link>
          . Running a hackathon?{" "}
          <Link
            href="/hackathons"
            className="font-medium text-[#141414] underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
          >
            See our hackathons for devtools
          </Link>
        </p>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 04 — Work (paper)                                                   */
/* ------------------------------------------------------------------ */

/**
 * Featured case studies, strongest numbers first. Metrics are copied from
 * each case study's own frontmatter (content/case-studies/en/*.mdx).
 */
const WORK = [
  {
    client: "Nebius",
    span: "~2 years",
    shipped: [
      "29 framework integrations",
      "130+ agent examples",
      "Workshops & meetups",
      "Launch coverage",
    ],
    outcome: {
      kind: "stat" as const,
      value: "16K+",
      label: "GitHub stars on the open-source examples library",
    },
    outcomeNote:
      "400+ deliverables, and day-one support for every major launch.",
    situation:
      "Token Factory competes for developers who choose by building, so Nebius needed the product inside the frameworks, examples and events developers already use.",
    changed:
      "We worked as an extension of the team: articles, video and demos, 29 framework and gateway integrations, an open-source library of agent apps, workshops, and launch coverage.",
    result:
      "400+ deliverables in nearly two years, 16K+ GitHub stars on the examples library, and day-one support for every major launch.",
    quote: {
      text: "Studio1 has been an exceptional partner: fast-moving, creative, and highly aligned with our goals.",
      author: "Dylan Bristot",
      role: "Lead AI Product Marketing Manager, Nebius AI",
      avatar: "/assets/people/Dylan.webp",
    },
    headline: "16K+ GitHub stars and 29 integrations around Token Factory",
    mark: "every major Token Factory moment",
    logo: "/assets/logos/nebius.webp",
    // need-review: add `href: "/case-studies/nebius"` back when it is published.
    photo: "/case-studies/nebius/meetup-talk.webp",
    image: "/case-studies/nebius/workshop-dublin-recap.webp",
    ratio: 1194 / 1164,
    metrics: [
      [Star, "16K+", "GitHub stars on the examples library"],
      [Stack, "400+", "deliverables over nearly two years"],
      [PlugsConnected, "29", "framework integrations adding Nebius"],
    ],
    tags: [
      "Workshops & Live Events",
      "Framework Integrations",
      "Launch Support",
    ],
    summary:
      "Launch support across every major Token Factory moment, with content, video, integrations, tools and events.",
  },
  {
    client: "OpenLore",
    headline: "12x GitHub star growth in a single month",
    mark: "12x GitHub star growth",
    logo: "/case-studies/openlore/openlore-logo.webp",
    logoZoom: 1.45,
    href: "/case-studies/openlore",
    photo: "/case-studies/openlore/openlore-hackspire-talk.webp",
    image: "/case-studies/openlore/openlore-star-history.webp",
    ratio: 1357 / 896,
    metrics: [
      [Star, "1,700+", "GitHub stars in one month, up from ~135"],
      [Eye, "100K+", "impressions across daily.dev, X, LinkedIn and Reddit"],
      [TrendUp, "#2", "trending in Go on Trendshift"],
    ],
    tags: ["DX Audit", "Positioning & Launch", "Talks & Hackathons"],
    summary:
      "A DX audit, sharper positioning, talks, content and demo projects drove 12x GitHub star growth in one month.",
  },
  {
    client: "Memori",
    span: "From day one",
    shipped: [
      "Open-source launch",
      "12 demo agents",
      "Thought-leadership posts",
      "Meetup talk",
    ],
    outcome: {
      kind: "growth" as const,
      from: "0",
      to: "12,000+",
      label: "GitHub stars, grown from 0",
    },
    outcomeNote:
      "50K+ impressions on the launch post and 100+ developer comments that shaped onboarding.",
    proof:
      "100+ detailed developer comments from the launch shaped Memori's onboarding, docs, and v2 roadmap.",
    situation:
      "Memori needed to introduce an early open-source project to the right developers and build trust through technical storytelling, not promotion.",
    changed:
      "We ran open-source launch support, thought-leadership content, hands-on demo agents and live talks, and fed community feedback back into the product.",
    result:
      "0 to 12,000+ GitHub stars, 50K+ impressions on the Reddit launch post, and 100+ developer comments that shaped onboarding and docs.",
    headline: "From launch to 12,000+ GitHub stars in the open",
    mark: "hands-on demo agents",
    logo: "/assets/logos/memori.webp",
    href: "/case-studies/memori",
    image: "/case-studies/memori/memori-launch-reddit-redacted.png",
    ratio: 1488 / 968,
    metrics: [
      [Star, "12,000+", "GitHub stars, grown from 0"],
      [Eye, "50K+", "impressions on the Reddit launch post"],
      [Robot, "12", "hands-on demo agents shipped"],
    ],
    tags: ["Community-led Launches", "Demo Content", "Live Events"],
    summary:
      "Community-led launch support, hands-on demo agents, and developer feedback for an early open-source project.",
  },
  {
    client: "Bright Data",
    span: "1 year",
    shipped: [
      "50+ live posts",
      "Comparison & integration guides",
      "Docs architecture",
      "Partner content review",
    ],
    outcome: {
      kind: "ratio" as const,
      value: 12,
      total: 30,
      label:
        "developer queries we checked return a Studio1 post in Google's top five",
    },
    outcomeNote: "Six first-place results on high-intent comparison queries.",
    proof:
      "12 of 30 developer queries we checked returned a Studio1 post in Google's top five, 8 of them in the top three.",
    situation:
      "Bright Data needed a steady stream of developer-grade content across blog, docs and partner channels, faster than an in-house team could ship it.",
    changed:
      "We ran topic strategy with their SEO team, wrote and published tutorials and comparisons, designed docs architecture for AI engineers, and reviewed partner drafts.",
    result:
      "50+ live posts in a year, with six first-place Google results on high-intent comparison and integration queries.",
    headline: "Page-one Google rankings from 50+ technical articles",
    mark: "docs architecture for AI engineers",
    logo: "/assets/logos/brightdata.webp",
    // need-review: add `href: "/case-studies/brightdata"` back when it is published.
    image: "/case-studies/brightdata/brightdata-homepage.webp",
    ratio: 2000 / 1150,
    metrics: [
      [Article, "50+", "articles published on brightdata.com"],
      [TrendUp, "Page 1", "Google rankings on comparison queries"],
      [CalendarCheck, "12+ months", "embedded across blog, docs, and SEO"],
    ],
    tags: [
      "SEO Content Strategy",
      "Technical Tutorials & Comparisons",
      "Documentation Architecture",
    ],
    summary:
      "SEO-led tutorials and comparisons, docs architecture for AI engineers, and review across blog and partner content.",
  },
  {
    client: "Jozu",
    headline: "Developer advocacy across KubeCon and DevFest",
    mark: "KitOps community support",
    logo: "/assets/logos/jozu.webp",
    href: "/case-studies/jozu",
    photo: "/case-studies/jozu/kubecon-jozu-team.webp",
    image: "/case-studies/jozu/kubecon-jozu-booth.webp",
    ratio: 1200 / 900,
    metrics: [
      [Ticket, "2", "public events: DevFest Pune, KubeCon India"],
      [
        UsersThree,
        "Champions",
        "ambassador program and developer education support",
      ],
      [
        Handshake,
        "Partnerships",
        "with cloud native and AI infrastructure teams",
      ],
    ],
    tags: ["Developer Advocacy", "Event Representation", "Community Support"],
    summary:
      "Developer advocacy, KitOps community support, event representation, and technical talks for Jozu's open-source ecosystem.",
  },
  {
    client: "LiteLLM",
    span: "Docs revamp",
    shipped: [
      "New Learn section",
      "SDK + Gateway quickstarts",
      "Restructured integrations",
      "2 workflow guides",
    ],
    outcome: {
      kind: "stat" as const,
      value: "Minutes",
      label: "from zero to a first working request",
    },
    outcomeNote: "A public CEO endorsement of the revamped docs.",
    situation:
      "LiteLLM was growing fast, and new users needed a clearer path to their first request and to choosing between the SDK and the Gateway.",
    changed:
      "We acted as the embedded docs and DX team: documentation strategy, restructured information architecture, new quickstarts and guides, and community support.",
    result:
      "One clear starting point, the SDK-or-Gateway choice made in minutes, and a public CEO endorsement of the revamped docs.",
    quote: {
      text: "Thrilled to announce a revamped docs experience. Developers can now find their path faster, whether they need the SDK or the Gateway.",
      author: "Krish D.",
      role: "CEO, LiteLLM",
      avatar: "/assets/people/krish-dholakia.webp",
    },
    headline: "A docs revamp publicly endorsed by LiteLLM's CEO",
    mark: "clear SDK and Gateway paths",
    logo: "/assets/logos/litellm.webp",
    href: "/case-studies/litellm",
    image: "/case-studies/litellm/github-guides-activity.webp",
    ratio: 792 / 619,
    metrics: [
      [
        BookOpenText,
        "2",
        "new workflow guides: OpenAI Agents SDK and Retool Assist",
      ],
      [Code, "SDK + Gateway", "quickstarts in a new Learn section"],
      [SealCheck, "CEO", "publicly endorsed the docs revamp"],
    ],
    tags: [
      "Documentation Strategy",
      "Information Architecture",
      "Technical Writing",
    ],
    summary:
      "A ground-up docs revamp with clear SDK and Gateway paths and restructured integrations.",
  },
  {
    client: "Olostep",
    span: "DevRel and tutorials",
    shipped: [
      "4 tutorials on the Olostep blog",
      "2 partner POCs",
      "Sample projects and n8n examples",
      "Live demo at GDG Kolkata",
    ],
    outcome: {
      kind: "stat" as const,
      value: "#1",
      label: "on Google for 3 Olostep tutorials",
    },
    outcomeNote: "Partnership talks opened with 5+ companies in the AI-native and web data ecosystem.",
    situation:
      "Olostep builds web data APIs for AI agents. It needed AI builders to see where it fits, working projects that show what it can do, and partners across the ecosystem.",
    changed:
      "We acted as Olostep's DevRel and content team: tutorials pairing Olostep with the tools AI builders use, proofs of concept with ecosystem partners, sample projects and a live demo.",
    result:
      "Three tutorials rank #1 on Google and are cited in AI Overviews, two partner POCs were published as tutorials, and partnership talks opened with 5+ companies.",
    quote: {
      text: "Amitesh and the team at Studio1HQ are great to collaborate with! They know their craft and deliver great work.",
      author: "Hamza Ali",
      role: "Co-Founder & CEO, Olostep",
      avatar: "/assets/people/hamza-ali.webp",
    },
    headline: "Tutorials that rank #1 on Google and open partner doors",
    mark: "rank #1 on Google",
    logo: "/case-studies/olostep/olostep-logo.webp",
    href: "/case-studies/olostep",
    image: "/case-studies/olostep/google-realtime-voice-agent.webp",
    ratio: 1070 / 480,
    metrics: [
      [TrendUp, "3", "tutorials ranking #1 on Google, cited in AI Overviews"],
      [Handshake, "5+", "companies in partnership talks"],
      [Article, "2", "partner POCs, each published as a tutorial"],
    ],
    tags: ["Developer Relations", "Technical Tutorials", "Ecosystem Partnerships"],
    summary:
      "DevRel, tutorials and ecosystem partnerships for a web data API built for AI agents.",
  },
  {
    client: "CopilotKit",
    span: "Two years of tutorials",
    shipped: [
      "SEO-led developer tutorials",
      "Open-source demo apps",
      "Developer video",
      "Social distribution",
    ],
    outcome: {
      kind: "stat" as const,
      value: "23.8K",
      label: "views on five CopilotKit tutorials",
    },
    outcomeNote: "A 2024 tutorial still ranks #1 on Google and has brought 4.1K+ search visits on its own.",
    situation:
      "CopilotKit is an open-source framework for putting AI copilots and agents inside apps. Developers adopt it by building, so it needed tutorials that show real apps end to end.",
    changed:
      "We wrote search-led tutorials that build complete apps with CopilotKit, shipped the demo apps as open source, and distributed each one across developer channels.",
    result:
      "Four tutorials rank #1 on Google, two lead Google AI Overviews, search brought 7.5K+ visits, and Studio1 posts sent 4.2K+ clicks to the CopilotKit repo.",
    quote: {
      text: "Working with Studio1 has been an excellent experience for us. The team delivered high-quality blogs focused on exciting projects that perfectly matched our content needs.",
      author: "Nathan Tarbert",
      role: "DevRel, CopilotKit",
      avatar: "/assets/people/Nathan.webp",
    },
    headline: "Tutorials that still rank #1 on Google two years on",
    mark: "complete apps",
    logo: "/assets/logos/copilotkit-mark.webp",
    href: "/case-studies/copilotkit",
    image: "/case-studies/copilotkit/google-nextjs-ai-scheduling-app.webp",
    ratio: 1506 / 812,
    metrics: [
      [Code, "4.2K+", "clicks to the CopilotKit GitHub repo"],
      [Eye, "7.5K+", "visits from Google and other search engines"],
      [TrendUp, "4", "tutorials ranking #1 on Google"],
    ],
    tags: ["Technical Tutorials", "SEO Content", "Open-Source Demo Apps"],
    summary:
      "Search-led developer tutorials and open-source demo apps for an AI agent framework.",
  },
];

/** Counts a value like "16K+" or "12,000+" up from zero once `start` is set; words stay as they are. */
function useCountUp(value: string, start: boolean) {
  const reduceMotion = useReducedMotion();
  const match = value.match(/^([\d,]+)(.*)$/);
  const target = match ? Number(match[1].replace(/,/g, "")) : 0;
  // Real number in the server HTML (see CountUp); counts from zero on start.
  const [shown, setShown] = useState(target);

  useEffect(() => {
    if (!match || !start || reduceMotion) return;
    const controls = animate(0, target, {
      duration: 1.6,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setShown(latest),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, reduceMotion, target]);

  if (!match) return value;
  const digits = match[1].includes(",")
    ? Math.round(shown).toLocaleString("en-US")
    : String(Math.round(shown));
  return digits + match[2];
}

/** Summary text with one key phrase underlined by a hand-drawn orange stroke. */
function MarkedSummary({ text, mark }: { text: string; mark: string }) {
  const reduceMotion = useReducedMotion();
  const at = text.indexOf(mark);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <span className="relative inline">
        {mark}
        <svg
          aria-hidden
          viewBox="0 0 200 12"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -bottom-1.5 left-0 h-[0.45em] w-full overflow-visible"
        >
          <motion.path
            d="M2 8 C 40 3, 90 3, 120 6 S 175 10, 198 4"
            fill="none"
            stroke={PRINT}
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            initial={reduceMotion ? false : { pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true, amount: 0.8 }}
            transition={{ duration: 0.9, ease: [0.65, 0, 0.35, 1], delay: 0.3 }}
          />
        </svg>
      </span>
      {text.slice(at + mark.length)}
    </>
  );
}

/**
 * The case studies featured on the home page; the rest live on /case-studies.
 * need-review: add "Bright Data" back after "Nebius" to show its sheet again.
 */
const FEATURED = [
  // need-review
  // "Nebius",
  "Memori",
  "LiteLLM",
  "Olostep",
  "CopilotKit",
];

/** Official GitHub and Google marks, set inline right before the word. */
function BrandMark({ brand }: { brand: "GitHub" | "Google" }) {
  if (brand === "GitHub") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className="mr-[0.22em] inline-block size-[0.95em] -translate-y-[0.08em] align-middle"
        fill="#181717"
      >
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden
      viewBox="0 0 48 48"
      className="mr-[0.22em] inline-block size-[0.95em] -translate-y-[0.08em] align-middle"
    >
      <path
        fill="#FFC107"
        d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
      />
    </svg>
  );
}

/** Text with the GitHub / Google marks placed beside those words. */
function BrandText({ text }: { text: string }) {
  const parts = text.split(/(GitHub|Google)/);
  return (
    <>
      {parts.map((part, k) =>
        part === "GitHub" || part === "Google" ? (
          <span key={k} className="whitespace-nowrap">
            <BrandMark brand={part} />
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

type FeaturedWork = (typeof WORK)[number];
type ProofPrint = { src: string; ratio: number; name: string; alt: string };

/** What each featured proof sheet pins down: two evidence prints and a margin note. */
const PROOFS: Record<
  string,
  { note: string; prints: [ProofPrint, ProofPrint] }
> = {
  Nebius: {
    note: "with day-one support for major launches",
    prints: [
      {
        src: "/case-studies/nebius/awesome-ai-apps-readme-v2.webp",
        ratio: 1772 / 2355,
        name: "awesome-ai-apps",
        alt: "The Awesome AI Apps README, maintained by the Studio1 team",
      },
      {
        src: "/case-studies/nebius/meetup-talk.webp",
        ratio: 720 / 311,
        name: "meetup-talk",
        alt: "A Studio1 talk at a Nebius developer meetup",
      },
    ],
  },
  "Bright Data": {
    note: "8 of them in the top three",
    prints: [
      {
        src: "/case-studies/brightdata/bright-data-vs-zyte-google.webp",
        ratio: 1024 / 570,
        name: "google-results",
        alt: "Google results for “bright data vs zyte”, with the Studio1 comparison post first",
      },
      {
        src: "/case-studies/brightdata/docs-deep-research-architecture.webp",
        ratio: 2000 / 1293,
        name: "docs-architecture",
        alt: "The Deep Research Agent Architecture page in the Bright Data docs",
      },
    ],
  },
  Memori: {
    note: "from zero at launch",
    prints: [
      {
        src: "/case-studies/memori/memori-launch-reddit-redacted.png",
        ratio: 1488 / 968,
        name: "launch-post",
        alt: "The Memori open-source launch post on Reddit",
      },
      {
        src: "/case-studies/memori/memori-reddit-launch-stats.png",
        ratio: 1318 / 988,
        name: "launch-stats",
        alt: "Launch post stats: 50K views and a 95.6% upvote ratio",
      },
    ],
  },
  LiteLLM: {
    note: "one clear place to start",
    prints: [
      {
        src: "/case-studies/litellm/github-guides-activity.webp",
        ratio: 792 / 619,
        name: "docs-pull-requests",
        alt: "Studio1 docs pull requests and issues in the BerriAI/litellm repository",
      },
      {
        src: "/case-studies/litellm/litellm-support-feedback.avif",
        ratio: 902 / 170,
        name: "feedback",
        alt: "Team feedback in Slack: “this is amazing work, i love it”",
      },
    ],
  },
  Olostep: {
    note: "and cited in Google's AI Overviews",
    prints: [
      {
        src: "/case-studies/olostep/google-realtime-voice-agent.webp",
        ratio: 1070 / 480,
        name: "google-results",
        alt: "Google results where the AI Overview recommends the Olostep voice agent tutorial, the first organic result",
      },
      {
        src: "/case-studies/olostep/olostep-blog-openclaw-card.webp",
        ratio: 710 / 596,
        name: "olostep-blog",
        alt: "A Studio1 tutorial on the Olostep blog: building an OpenClaw web scraping plugin",
      },
    ],
  },
  CopilotKit: {
    note: "4 of them #1 on Google",
    prints: [
      {
        src: "/case-studies/copilotkit/google-nextjs-ai-scheduling-app.webp",
        ratio: 1506 / 812,
        name: "google-results",
        alt: "Google results for nextjs ai scheduling app, with the CopilotKit tutorial as the first AI Overview source",
      },
      {
        src: "/case-studies/copilotkit/chatgpt-telecom-tutorial.webp",
        ratio: 1431 / 434,
        name: "chatgpt-answer",
        alt: "A ChatGPT answer listing the CopilotKit telecom tutorial among useful resources",
      },
    ],
  },
};

/** Printer's registration mark: a crosshair in a circle. */
function RegMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={cn("size-3 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
    >
      <circle cx="8" cy="8" r="4.5" />
      <path d="M8 0v16M0 8h16" />
    </svg>
  );
}

const CROP_CORNERS = [
  ["left", "top"],
  ["right", "top"],
  ["left", "bottom"],
  ["right", "bottom"],
] as const;

/** Crop marks just outside each corner, as on a press sheet. */
function CropMarks() {
  const tick = "absolute bg-[#141414]/35";
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 hidden lg:block"
    >
      {CROP_CORNERS.map(([x, y]) => (
        <span key={`${x}-${y}`}>
          <span
            className={cn(tick, "h-px w-3")}
            style={{ [x]: -20, [y]: 0 } as CSSProperties}
          />
          <span
            className={cn(tick, "h-3 w-px")}
            style={{ [x]: 0, [y]: -20 } as CSSProperties}
          />
        </span>
      ))}
    </span>
  );
}

/**
 * The headline figure printed in two inks, the orange plate a touch out of
 * register; hovering the sheet pulls it into register.
 */
function TwoInkStat({
  value,
  suffix,
  active,
}: {
  value: string;
  suffix?: string;
  active: boolean;
}) {
  const shown = useCountUp(value, active);
  const figure = (
    <>
      {shown}
      {suffix ? (
        <span className="text-[0.4em] tracking-[-0.03em]">{suffix}</span>
      ) : null}
    </>
  );
  return (
    <span className="relative inline-block whitespace-nowrap tabular-nums">
      <span
        className="absolute left-0 top-0 translate-x-[0.045em] translate-y-[0.035em] transition-transform duration-700 ease-s1 group-hover/sheet:translate-x-0 group-hover/sheet:translate-y-0"
        style={{ color: PRINT }}
      >
        {figure}
      </span>
      <span className="relative">{figure}</span>
    </span>
  );
}

/** A proofreader's note in the margin, with a hand-drawn arrow back to the figure. */
function MarginNote({
  children,
  active,
}: {
  children: ReactNode;
  active: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const draw = (delay: number) => ({
    initial: reduceMotion ? false : { pathLength: 0 },
    animate: active ? { pathLength: 1 } : undefined,
    transition: { duration: 0.6, delay, ease: [0.65, 0, 0.35, 1] as const },
  });
  return (
    <span
      className="inline-flex max-w-[190px] items-start gap-1.5 font-['Georgia',serif] text-[15px] italic leading-[1.25] lg:mt-4"
      style={{ color: PRINT }}
    >
      <svg
        aria-hidden
        viewBox="0 0 34 26"
        className="mt-0.5 h-[22px] w-[30px] shrink-0 overflow-visible"
        fill="none"
        stroke={PRINT}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <motion.path d="M32 22 C 22 23, 9 18, 4 5" {...draw(0.9)} />
        <motion.path d="M1 11 4 4 10 8" {...draw(1.4)} />
      </svg>
      {children}
    </span>
  );
}

/** A rubber stamp in print orange: ring text around a check. Lands once `active`. */
/** Irregular, blobby wax edge (fixed so server and client match). */
const WAX_EDGE = Array.from({ length: 36 }, (_, i) => {
  const angle = (i / 36) * Math.PI * 2;
  const r = 46 + Math.sin(i * 2.3) * 1.8 + Math.cos(i * 5.1) * 1.4;
  return `${(50 + r * Math.cos(angle)).toFixed(2)} ${(50 + r * Math.sin(angle)).toFixed(2)}`;
}).join(" L ");

/** The Studio1 mark, as a single path (from the logo). */
const SEAL_LOGO =
  "M0 35C0 16.6807 14.0744 1.64844 32 0.126953V141H51.0523C52.4308 137.344 54.7446 133.689 57.9938 130.033C61.1446 126.508 64.6892 123.44 68.6277 120.829C72.5662 118.349 76.3569 116.782 80 116.129V86.7544C75.4708 87.9292 71.3846 89.6919 67.7415 92.0415C64 94.5225 60.7508 97.46 57.9938 100.854C56.5345 102.72 55.2545 104.659 54.1539 106.671V0H125C144.33 0 160 15.6699 160 35V125C160 144.33 144.33 160 125 160H124V18H104.948C103.569 21.6816 101.255 25.3628 98.0062 29.0444C94.8554 32.5942 91.3108 35.6841 87.3723 38.314C83.4338 40.812 79.6431 42.3896 76 43.0474V72.6304C80.5292 71.4473 84.6154 69.6724 88.2585 67.3057C92 64.8076 95.2492 61.8491 98.0062 58.4307C99.4655 56.5513 100.745 54.5986 101.846 52.5723V160H35C15.67 160 0 144.33 0 125V35Z";

/** A Studio1 wax seal, pressed onto the sign-off. */
function RubberStamp({ text, active }: { text: string; active: boolean }) {
  const id = `stamp-${useId().replace(/[^\w-]/g, "")}`;
  const reduceMotion = useReducedMotion();
  return (
    <motion.svg
      aria-hidden
      viewBox="0 0 100 100"
      className="size-[84px] drop-shadow-[0_8px_10px_rgba(20,20,20,0.3)] lg:size-[96px]"
      initial={reduceMotion ? false : { opacity: 0, scale: 1.5, rotate: -30 }}
      animate={
        active || reduceMotion
          ? { opacity: 1, scale: 1, rotate: -10 }
          : undefined
      }
      transition={{ type: "spring", stiffness: 420, damping: 18, delay: 0.55 }}
    >
      <defs>
        <path id={id} d="M50 50 m-29 0 a29 29 0 1 1 58 0 a29 29 0 1 1 -58 0" />
      </defs>
      {/* the poured wax */}
      <path d={`M ${WAX_EDGE} Z`} fill={PRINT} />
      {/* pressed ring: dark groove with a light lip below it */}
      <circle cx="50" cy="50" r="37" fill={PRINT} />
      <circle
        cx="50"
        cy="50"
        r="37"
        fill="none"
        stroke="#5c1a06"
        strokeOpacity="0.55"
        strokeWidth="1.6"
      />
      <circle
        cx="50"
        cy="50.8"
        r="37"
        fill="none"
        stroke="#fdba74"
        strokeOpacity="0.35"
        strokeWidth="0.8"
      />
      <circle
        cx="50"
        cy="50"
        r="21"
        fill="none"
        stroke="#5c1a06"
        strokeOpacity="0.5"
        strokeWidth="1.2"
      />
      <circle
        cx="50"
        cy="50.7"
        r="21"
        fill="none"
        stroke="#fdba74"
        strokeOpacity="0.35"
        strokeWidth="0.7"
      />
      {/* embossed lettering */}
      <text
        fill="#6b1f08"
        fillOpacity="0.85"
        fontSize="7.2"
        fontWeight="700"
        letterSpacing="0.5"
      >
        <textPath href={`#${id}`} textLength="178" lengthAdjust="spacing">
          {text}
        </textPath>
      </text>
      {/* the Studio1 logo, pressed into the centre */}
      <g transform="translate(39.5 40.3) scale(0.13125)">
        <path
          d={SEAL_LOGO}
          fillRule="evenodd"
          fill="#fdba74"
          fillOpacity="0.35"
        />
      </g>
      <g transform="translate(39.5 39.5) scale(0.13125)">
        <path
          d={SEAL_LOGO}
          fillRule="evenodd"
          fill="#5c1a06"
          fillOpacity="0.72"
        />
      </g>
      {/* glossy highlight on the wax */}
      <ellipse
        cx="32"
        cy="24"
        rx="12"
        ry="5"
        fill="#fff"
        fillOpacity="0.28"
        transform="rotate(-30 32 24)"
      />
    </motion.svg>
  );
}

/** One piece of evidence, printed and taped to the sheet. */
function TapedPrint({
  print,
  sizes,
  selected = false,
  className,
}: {
  print: ProofPrint;
  sizes: string;
  /** Shows a design-tool selection with the file name while the sheet is hovered. */
  selected?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "absolute block bg-white shadow-[0_22px_40px_-24px_rgba(20,20,20,0.55),0_1px_0_rgba(20,20,20,0.05)] ring-1 ring-[#141414]/[0.06] transition-transform duration-700 ease-s1",
        className,
      )}
      style={{ aspectRatio: print.ratio }}
    >
      <span className="absolute inset-1.5 overflow-hidden bg-[#141414]/5">
        <Image
          src={print.src}
          alt={print.alt}
          fill
          sizes={sizes}
          className="object-cover object-top"
        />
      </span>
      {/* Masking tape */}
      <span
        aria-hidden
        className="absolute -top-2.5 left-1/2 h-5 w-[clamp(44px,24%,84px)] -translate-x-1/2 -rotate-[4deg] bg-[#eadcc4]/80 shadow-[0_1px_2px_rgba(20,20,20,0.12)] mix-blend-multiply"
      />
      {selected ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-[5px] hidden border-[1.5px] opacity-0 transition-opacity duration-300 group-hover/sheet:opacity-100 lg:block"
          style={{ borderColor: PRINT }}
        >
          <span
            className="absolute -left-[1.5px] -top-[21px] whitespace-nowrap px-1.5 py-[3px] text-[11px] font-medium leading-none text-white"
            style={{ background: PRINT }}
          >
            {print.name}
          </span>
        </span>
      ) : null}
    </span>
  );
}

/** The client's words, or the headline result, with a stamp landing on it. */
function SignOff({ work, active }: { work: FeaturedWork; active: boolean }) {
  const quote = "quote" in work ? work.quote : undefined;
  const proof = "outcomeNote" in work ? work.outcomeNote : undefined;
  // The cursor is always Studio1 working on the file, never a client person.
  const signer = "studio1";

  return (
    <figure className="relative bg-white p-4 shadow-[0_22px_40px_-24px_rgba(20,20,20,0.55),0_1px_0_rgba(20,20,20,0.05)] ring-1 ring-[#141414]/[0.06] lg:p-5">
      {quote ? null : (
        <p
          className="text-[10.5px] font-semibold uppercase tracking-[0.16em]"
          style={{ color: PRINT }}
        >
          From the case study
        </p>
      )}
      <blockquote
        className={cn(
          "text-[13.5px] font-medium leading-[1.5] tracking-[-0.01em] text-[#141414] lg:text-[14.5px]",
          !quote && "mt-2",
        )}
      >
        {quote ? `“${quote.text}”` : <BrandText text={proof ?? ""} />}
      </blockquote>
      <figcaption className="mt-3 flex items-center gap-2.5 border-t border-dashed border-[#141414]/15 pt-3">
        {quote ? (
          <>
            <Image
              src={quote.avatar}
              alt=""
              width={64}
              height={64}
              sizes="32px"
              className="size-8 shrink-0 rounded-full object-cover ring-2 ring-white"
            />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">
                {quote.author}
              </span>
              <span className="block truncate text-[11.5px] text-[#141414]/50">
                {quote.role}
              </span>
            </span>
          </>
        ) : (
          <span className="text-[11.5px] text-[#141414]/50">
            From the {work.client} case study
          </span>
        )}
      </figcaption>
      <span className="pointer-events-none absolute -right-5 -top-10 lg:-right-8 lg:-top-12">
        <RubberStamp
          text={
            quote
              ? "IN THEIR WORDS · STUDIO1 · "
              : "FROM THE CASE STUDY · STUDIO1 · "
          }
          active={active}
        />
      </span>
      {/* Whoever signed it off, still hovering over the file */}
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-6 right-[14%] flex items-start"
      >
        <Cursor className="size-5" color={PRINT} />
        <span
          className="-ml-0.5 mt-4 px-1.5 py-[3px] text-[11px] font-medium leading-none text-white"
          style={{ background: PRINT }}
        >
          {signer}
        </span>
      </span>
    </figure>
  );
}

/** Sheets stack only on large screens tall enough to pin a whole sheet. */
const STACK_QUERY = "(min-width: 1024px) and (min-height: 720px)";
const STACK_TOP = 96; // px from the viewport top where the first sheet pins, clear of the navbar
const STACK_PEEK = 36; // px of each earlier sheet left showing above the next

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * One featured case as a printer's proof: slug line, crop marks, the headline
 * figure in two inks, and the evidence taped down beside it with the
 * client's sign-off stamped on. On large screens the sheets pin and pile up
 * as you scroll, each leaving its slug line showing above the next.
 */
function ProofSheet({
  work,
  index,
  total,
  progress,
  stacked,
}: {
  work: FeaturedWork;
  index: number;
  total: number;
  progress: MotionValue<number>;
  stacked: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const active = useInView(ref, { once: true, amount: 0.45 });
  // Sheets still to land on this one: each pushes it back a little further.
  const under = total - 1 - index;
  const range = [index / total, 1];
  const scale = useTransform(progress, range, [1, 1 - under * 0.04]);
  const shade = useTransform(progress, range, [0, under * 0.05]);

  const outcome = "outcome" in work ? work.outcome : undefined;
  const metrics = work.metrics as [Icon, string, string][];
  const stat = !outcome
    ? { value: metrics[0][1], suffix: "", label: metrics[0][2] }
    : outcome.kind === "growth"
      ? { value: outcome.to, suffix: "", label: outcome.label }
      : outcome.kind === "ratio"
        ? {
            value: String(outcome.value),
            suffix: `/${outcome.total}`,
            label: outcome.label,
          }
        : { value: outcome.value, suffix: "", label: outcome.label };
  const extras = metrics
    .filter(([, value]) => value !== stat.value)
    .slice(0, 2);
  const { note, prints } = PROOFS[work.client];
  const [lead, second] = prints;
  const titleId = `proof-${index}`;
  const sheetNumber = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;

  return (
    <div
      className="lg:mb-[10vh] lg:[@media(min-height:720px)]:sticky"
      style={{ top: STACK_TOP + index * STACK_PEEK }}
    >
      <motion.article
        ref={ref}
        aria-labelledby={titleId}
        className="group/sheet relative isolate flex flex-col bg-[#fbf9f5] px-5 pb-4 pt-3.5 shadow-[0_1px_0_rgba(20,20,20,0.05),0_30px_60px_-40px_rgba(20,20,20,0.5)] ring-1 ring-[#141414]/[0.07] sm:px-7 lg:h-[clamp(500px,calc(100svh-220px),620px)] lg:px-9"
        style={stacked ? { scale, transformOrigin: "50% 0%" } : undefined}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 opacity-25 mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />
        <CropMarks />

        {/* Slug line: what stays visible once the next sheet lands on top */}
        <div className="flex items-center gap-3 text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#141414]/45">
          <RegMark />
          <span className="shrink-0 tabular-nums" style={{ color: PRINT }}>
            Case {sheetNumber}
          </span>
          <span aria-hidden className="h-px min-w-6 flex-1 bg-[#141414]/12" />
          <span className="min-w-0 truncate">
            {work.client}
            <span className="hidden md:inline"> · {work.tags.join(" · ")}</span>
          </span>
          <RegMark />
        </div>

        <div className="mt-5 grid min-h-0 flex-1 gap-10 lg:mt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-10">
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center gap-3">
              <span className="relative size-9 shrink-0 overflow-hidden rounded-[6px] bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08]">
                <Image
                  src={work.logo}
                  alt=""
                  fill
                  sizes="36px"
                  className="object-cover mix-blend-multiply"
                  style={
                    "logoZoom" in work
                      ? { transform: `scale(${work.logoZoom})` }
                      : undefined
                  }
                />
              </span>
              <h3
                id={titleId}
                className="text-[16px] font-semibold tracking-[-0.01em]"
              >
                {work.href ? (
                  <Link
                    href={work.href}
                    className="transition-colors hover:text-[#f97316]"
                  >
                    {work.client}
                  </Link>
                ) : (
                  work.client
                )}
              </h3>
              {"span" in work && work.span ? (
                <span className="rounded-full bg-[#f97316]/10 px-2.5 py-0.5 text-[11.5px] font-medium text-[#c2410c]">
                  {work.span}
                </span>
              ) : null}
            </div>

            <div className="mt-7 flex flex-wrap items-start gap-x-4 gap-y-2 lg:mt-[clamp(20px,4svh,44px)]">
              <p className="text-[length:clamp(64px,min(8.4vw,15svh),132px)] font-medium leading-[0.84] tracking-[-0.065em]">
                <span className="sr-only">
                  {stat.value}
                  {stat.suffix}
                </span>
                <span aria-hidden>
                  <TwoInkStat
                    value={stat.value}
                    suffix={stat.suffix}
                    active={active}
                  />
                </span>
              </p>
              <MarginNote active={active}>{note}</MarginNote>
            </div>
            <p className="mt-3 max-w-[380px] text-[14px] leading-[1.45] text-[#141414]/60">
              <BrandText text={stat.label} />
            </p>

            <p className="mt-5 max-w-[470px] text-[16px] leading-[1.55] text-[#141414]/80 lg:text-[17px]">
              <MarkedSummary text={work.summary} mark={work.mark} />
            </p>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-t border-dashed border-[#141414]/15 pt-4 lg:mt-auto">
              <ul role="list" className="flex gap-6">
                {extras.map(([, value, label]) => (
                  <li key={label} className="min-w-0 max-w-[150px]">
                    <span className="block text-[20px] font-medium leading-none tracking-[-0.04em]">
                      {value}
                    </span>
                    <span className="mt-1.5 block text-[11.5px] leading-snug text-[#141414]/55">
                      <BrandText text={label} />
                    </span>
                  </li>
                ))}
              </ul>
              {work.href ? (
                <Link
                  href={work.href}
                  aria-label={`Read the ${work.client} case study`}
                  className="group/cta inline-flex shrink-0 items-center gap-2 text-[14px] font-medium transition-colors hover:text-[#f97316]"
                >
                  Read case study
                  <span
                    className="flex size-8 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover/cta:rotate-45"
                    style={{ background: PRINT }}
                  >
                    <ArrowUpRight weight="bold" className="size-3.5" />
                  </span>
                </Link>
              ) : null}
            </div>
          </div>

          {/* The evidence, taped down, with the sign-off on top */}
          <div className="relative h-[clamp(330px,84vw,460px)] lg:h-auto lg:min-h-0">
            <TapedPrint
              print={lead}
              selected
              sizes="(min-width: 1024px) 560px, 90vw"
              className={cn(
                "top-[4%] z-10 max-h-[70%] rotate-[2deg] group-hover/sheet:-translate-y-1 group-hover/sheet:rotate-0",
                lead.ratio < 1 ? "right-[10%] w-[50%]" : "right-[2%] w-[84%]",
              )}
            />
            <TapedPrint
              print={second}
              sizes="(min-width: 1024px) 320px, 55vw"
              className={cn(
                "bottom-[18%] right-0 z-[15] max-h-[40%] -rotate-[5deg] group-hover/sheet:-rotate-2 group-hover/sheet:translate-x-1",
                second.ratio > 3 ? "w-[60%]" : "w-[44%]",
              )}
            />
            <div className="absolute bottom-[4%] left-0 z-20 w-[74%] max-w-[340px] -rotate-[1.5deg] transition-transform duration-700 ease-s1 group-hover/sheet:rotate-0 sm:w-[62%]">
              <SignOff work={work} active={active} />
            </div>
          </div>
        </div>

        {/* Press colour bar along the foot of the sheet */}
        <div
          aria-hidden
          className="mt-5 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.16em] text-[#141414]/40"
        >
          <span className="flex h-2.5 shrink-0">
            {[...SWATCHES, INK].map((color) => (
              <span
                key={color}
                className="w-3.5 sm:w-5"
                style={{ background: color }}
              />
            ))}
          </span>
          <span className="hidden truncate sm:inline">
            Studio1 · {work.client} · case study
          </span>
          <span className="h-px flex-1 bg-[#141414]/12" />
          <RegMark />
        </div>

        {/* Earlier sheets dim slightly as the pile grows */}
        {stacked ? (
          <motion.span
            aria-hidden
            className="pointer-events-none absolute inset-0 z-30 bg-[#141414]"
            style={{ opacity: shade }}
          />
        ) : null}
      </motion.article>
    </div>
  );
}

/**
 * "Check all case studies": a short branded hand-off before /case-studies.
 * The page is prefetched on hover; on click a cream screen rises with the
 * Studio1 mark, then the router moves on.
 */
function AllCaseStudiesLink() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const href = "/case-studies";

  const go = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || reduceMotion)
      return;
    event.preventDefault();
    setLeaving(true);
    window.setTimeout(() => router.push(href), 900);
  };

  return (
    <>
      <Link
        href={href}
        onClick={go}
        onPointerEnter={() => router.prefetch(href)}
        className="group inline-flex h-12 items-center gap-3 rounded-full pl-6 pr-1.5 text-[15px] font-medium text-[#f4efe7] transition-opacity hover:opacity-90"
        style={{ background: INK }}
      >
        Check all case studies
        <span
          className="flex size-9 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
          style={{ background: PRINT }}
        >
          <ArrowUpRight weight="bold" className="size-4" />
        </span>
      </Link>
      <AnimatePresence>
        {leaving ? (
          <motion.div
            aria-hidden
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            style={{ background: PAPER }}
            initial={{ clipPath: "inset(100% 0% 0% 0%)" }}
            animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
            transition={{ duration: 0.55, ease: [0.65, 0, 0.35, 1] }}
          >
            <span
              className="pointer-events-none absolute inset-0 opacity-30 mix-blend-multiply"
              style={{ backgroundImage: GRAIN }}
            />
            <motion.div
              className="relative flex items-center gap-4"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.45,
                ease: [0.16, 1, 0.3, 1],
                delay: 0.3,
              }}
            >
              <Logo className="size-12" />
              <span className="flex flex-col">
                <span className="text-[30px] font-medium leading-none tracking-[-0.045em] text-[#141414]">
                  Studio1
                </span>
                <span
                  className="mt-1.5 text-[12px] font-medium uppercase tracking-[0.16em]"
                  style={{ color: PRINT }}
                >
                  Case studies
                </span>
              </span>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}

export function PaperWork() {
  const reduceMotion = useReducedMotion();
  const stackRef = useRef<HTMLDivElement>(null);
  const canStack = useMediaQuery(STACK_QUERY);
  const { scrollYProgress } = useScroll({
    target: stackRef,
    offset: ["start start", "end end"],
  });
  const featured = FEATURED.map((name) =>
    WORK.find((work) => work.client === name),
  ).filter((work): work is FeaturedWork => Boolean(work));

  return (
    <PaperSection id="results" tone="paper">
      <Container>
        <IndexBar index={4} name="Case studies" aside="Selected work" />
        <SectionHead
          title={
            <>
              Work that moved <Accent>developer adoption</Accent>
            </>
          }
          description="Results from building developer trust at every stage of the journey."
        />

        <div ref={stackRef} className="mt-12 flex flex-col gap-6 lg:block">
          {featured.map((work, index) => (
            <ProofSheet
              key={work.client}
              work={work}
              index={index}
              total={featured.length}
              progress={scrollYProgress}
              stacked={canStack && !reduceMotion}
            />
          ))}
        </div>

        <div className="mt-10 flex justify-center lg:mt-0">
          <AllCaseStudiesLink />
        </div>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 05 — Why us (paper)                                                 */
/* ------------------------------------------------------------------ */

/** One real Studio1 screen per reason, in homeFeatures order. */
const REASON_SHOTS = [
  "/case-studies/brightdata/brightdata-homepage.webp",
  // need-review
  // "/case-studies/nebius/token-factory.webp",
  "/case-studies/openlore/openlore-homepage.webp",
  "/case-studies/tensorlake/tensorlake-home.webp",
  "/case-studies/entelligence-ai/entelligence-homepage.webp",
  "/case-studies/corsair/corsair-homepage.webp",
  "/case-studies/jozu/jozu-platform-overview.webp",
  "/case-studies/tensorlake/model-comparison.webp",
];

/** Full-bleed split panels shared by Why Studio1 and Process. */
const ORANGE_PANEL: CSSProperties = { background: PRINT };
/** Left padding that lines panel content up with the Container's edge. */
const EDGE_PAD = "md:pl-[max(32px,calc((100vw-1300px)/2+32px))]";
const LIGHT_PANEL = "bg-white";

const ROW = 88; // px per pill row in the scroller
const COPIES = 4; // the list is repeated so the column never runs out
const SCROLL_SPEED = 26; // px per second, continuous

const mod = (value: number, size: number) => ((value % size) + size) % size;

/** Screen position by distance from the active one: centre, left, right, hidden. */
/**
 * Screen position by distance from the active one. Cards leaving the left
 * slot drift further left as they fade, and the next card fades in from the
 * right, so the stack turns like a carousel instead of jumping.
 */
function shotStyle(distance: number, size: number) {
  if (distance === 0)
    return { transform: "translateX(0) scale(1)", zIndex: 10, opacity: 1 };
  if (distance === size - 1)
    return { transform: "translateX(-21%) scale(0.82)", zIndex: 5, opacity: 1 };
  if (distance === 1)
    return { transform: "translateX(21%) scale(0.82)", zIndex: 5, opacity: 1 };
  if (distance === size - 2)
    return { transform: "translateX(-44%) scale(0.66)", zIndex: 1, opacity: 0 };
  if (distance === 2)
    return { transform: "translateX(44%) scale(0.66)", zIndex: 1, opacity: 0 };
  return { transform: "translateX(0) scale(0.6)", zIndex: 0, opacity: 0 };
}

export function PaperReasons() {
  const reduceMotion = useReducedMotion();
  const total = homeFeatures.length;
  const loop = total * ROW;
  // Track offset in px; starts one full copy down so rows exist above and below.
  const y = useMotionValue(-loop);
  const [active, setActive] = useState(0);
  const paused = useRef(false);
  const jumping = useRef(false);

  // Continuous scroll; the row nearest the centre is the active one.
  useAnimationFrame((_, delta) => {
    if (!reduceMotion && !paused.current && !jumping.current) {
      let next = y.get() - (SCROLL_SPEED * delta) / 1000;
      if (next <= -2 * loop) next += loop;
      y.set(next);
    }
    const nearest = mod(Math.round(-y.get() / ROW), total);
    if (nearest !== active) setActive(nearest);
  });

  const focus = (row: number) => {
    jumping.current = true;
    animate(y, -row * ROW, { duration: 0.7, ease: EASE }).then(() => {
      // Re-centre into the middle copy so the loop keeps going seamlessly.
      const current = y.get();
      if (current <= -2 * loop) y.set(current + loop);
      if (current > -loop) y.set(current - loop);
      jumping.current = false;
    });
  };

  const feature = homeFeatures[active];
  const rows = Array.from({ length: total * COPIES }, (_, row) => row);

  return (
    <PaperSection id="why-us" tone="paper">
      <Container>
        <IndexBar index={5} name="Why Studio1" aside="Features" />
      </Container>
      <div className="mt-8 grid md:grid-cols-2">
        {/* Rolling column of reasons on orange */}
        <div
          className="relative h-[70vh] max-h-[640px] min-h-[460px] overflow-hidden px-5 md:h-auto md:max-h-none md:pl-[max(32px,calc((100vw-1300px)/2+32px))] md:pr-0"
          style={ORANGE_PANEL}
          onPointerEnter={() => (paused.current = true)}
          onPointerLeave={() => (paused.current = false)}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.14] mix-blend-multiply"
            style={{ backgroundImage: GRAIN }}
          />
          <div className="absolute inset-0 [mask-image:linear-gradient(to_bottom,transparent,black_20%,black_80%,transparent)]">
            <motion.ul
              role="list"
              className="absolute inset-x-0 top-1/2 px-5 md:pl-[max(32px,calc((100vw-1300px)/2+32px))]"
              style={{ y, marginTop: -ROW / 2 }}
            >
              {rows.map((row) => {
                const item = homeFeatures[row % total];
                const isActive = row % total === active;
                const isCopy = row < total || row >= 2 * total;
                return (
                  <li
                    key={row}
                    className="flex items-center"
                    style={{ height: ROW }}
                  >
                    <button
                      type="button"
                      onClick={() => focus(row)}
                      aria-pressed={isActive}
                      aria-hidden={isCopy || undefined}
                      tabIndex={isCopy ? -1 : undefined}
                      className={cn(
                        "whitespace-nowrap rounded-full px-7 py-3.5 text-[26px] font-medium leading-none tracking-[-0.03em] transition-[background-color,color,box-shadow] duration-420 ease-in-out md:text-[34px]",
                        isActive
                          ? "bg-white text-[#141414] ring-1 ring-inset ring-white"
                          : "text-white/90 ring-1 ring-inset ring-white/40 hover:ring-white/80",
                      )}
                    >
                      {item.title}
                    </button>
                  </li>
                );
              })}
            </motion.ul>
          </div>
        </div>

        {/* Headline, the active reason and its screen */}
        <div
          className={cn(
            "flex flex-col justify-start gap-7 overflow-hidden px-5 py-14 md:px-16 md:py-20",
            LIGHT_PANEL,
          )}
        >
          <div className="text-center">
            <h2 className="mb-4 text-[32px] font-medium leading-[1.2] tracking-[-0.045em] sm:text-[40px] lg:text-[46px]">
              Why Tech Companies <Accent>Choose Studio1</Accent>
            </h2>
            <div className="relative mx-auto min-h-[84px] max-w-[520px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={feature.title}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className={cn(
                    "text-[clamp(1rem,1.3vw,1.12rem)] leading-relaxed",
                    MUTED,
                  )}
                >
                  <NumericText>{feature.description}</NumericText>
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
          <div className="relative mx-auto mt-6 aspect-[7/4] w-full max-w-[min(500px,78vw)]">
            {REASON_SHOTS.map((src, index) => (
              <span
                key={src}
                className="absolute inset-0 overflow-hidden rounded-[6px] bg-white shadow-[0_18px_44px_-18px_rgba(20,20,20,0.4)] ring-1 ring-[#141414]/10 transition-[transform,opacity] duration-1100 ease-in-out-cubic will-change-transform"
                style={shotStyle(mod(index - active, total), total)}
              >
                <Image
                  src={src}
                  alt=""
                  fill
                  sizes="560px"
                  className="object-cover object-top"
                />
              </span>
            ))}
          </div>
        </div>
      </div>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 06 — Testimonials (paper)                                           */
/* ------------------------------------------------------------------ */

/** Company marks for the testimonial picker, keyed by the company in each role. */
export function PaperTestimonials() {
  const t = useTranslations("Testimonials");
  const [index, setIndex] = useState(0);
  const total = homeTestimonials.length;
  const current = homeTestimonials[index];
  const go = (next: number) => setIndex(((next % total) + total) % total);

  return (
    <PaperSection id="testimonials" tone="paper">
      <Container>
        <IndexBar index={6} name="Testimonials" aside={t("description")} />
        <SectionHead title={t("title")} />
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
          <figure aria-live="polite" className="relative flex flex-col">
            <SelectionFrame
              label="quote / client"
              labelPosition="top-left"
              className="flex flex-1 items-center p-6 md:p-10"
            >
              <blockquote className="text-[20px] font-medium leading-[1.4] tracking-[-0.035em] sm:text-[22px] lg:text-[24px]">
                <Accent>&ldquo;</Accent>
                <NumericText>{current.content.trim()}</NumericText>
                <Accent>&rdquo;</Accent>
              </blockquote>
            </SelectionFrame>
            <figcaption className="mt-6 flex items-center gap-4">
              <Image
                src={current.avatar}
                alt={`${current.name} portrait`}
                width={112}
                height={112}
                sizes="56px"
                className="size-14 rounded-full object-cover ring-2 ring-white shadow-[0_6px_16px_-8px_rgba(20,20,20,0.5)]"
              />
              <span>
                <cite className="flex items-center gap-1.5 text-[17px] font-medium not-italic">
                  {current.name}
                </cite>
                <span className={cn("text-[14px]", MUTED)}>{current.role}</span>
              </span>
            </figcaption>
          </figure>

          <div
            className={cn(
              "flex flex-col justify-between gap-10 lg:pl-12",
              LINE,
            )}
          >
            <ul role="list" className="grid grid-cols-2 gap-2">
              {homeTestimonials.map((person, personIndex) => {
                const company = companyOf(person.role);
                const mark = COMPANY_MARKS[company];
                const isActive = personIndex === index;
                return (
                  <li key={person.name}>
                    <button
                      type="button"
                      onClick={() => setIndex(personIndex)}
                      aria-label={`Show testimonial from ${person.name}, ${company}`}
                      aria-pressed={isActive}
                      className={cn(
                        "flex h-12 w-full items-center gap-3 rounded-[6px] px-3.5 text-left text-[15px] font-medium tracking-[-0.02em] transition-all duration-300",
                        isActive
                          ? "bg-white text-[#141414] shadow-[0_10px_24px_-16px_rgba(20,20,20,0.45)] ring-2 ring-inset ring-[#f97316]"
                          : "bg-[#f4efe7] ring-1 ring-inset ring-[#141414]/[0.08] text-[#141414]/65 hover:text-[#141414]",
                      )}
                    >
                      {/* Logo lockup: mark + name; marks stay mono until selected */}
                      <span
                        className={cn(
                          "relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-[#141414]/10 transition-[filter,opacity] duration-300",
                          isActive ? "" : "opacity-90",
                          !mark &&
                            "bg-[#141414] text-[12px] font-semibold text-white",
                        )}
                      >
                        {mark ? (
                          <Image
                            src={mark}
                            alt=""
                            fill
                            sizes="28px"
                            className="object-cover"
                          />
                        ) : (
                          company.charAt(0)
                        )}
                      </span>
                      <span className="truncate">
                        {company.replace(/\s*\(.*\)|\.(io|app)$/g, "")}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center gap-3">
              {[
                { label: "Previous testimonial", icon: ArrowLeft, step: -1 },
                { label: "Next testimonial", icon: ArrowRight, step: 1 },
              ].map(({ label, icon: ArrowIcon, step }) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  onClick={() => go(index + step)}
                  className="flex size-12 items-center justify-center rounded-full border-[1.5px] border-[var(--p-fg)] transition-colors hover:bg-[var(--p-fg)] hover:text-[var(--p-bg)]"
                >
                  <ArrowIcon weight="bold" className="size-4" />
                </button>
              ))}
              <span className={cn("ml-3 text-[14px] tabular-nums", MUTED)}>
                {String(index + 1).padStart(2, "0")} /{" "}
                {String(total).padStart(2, "0")}
              </span>
            </div>
          </div>
        </div>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 07 — Process (paper)                                                */
/* ------------------------------------------------------------------ */

const STAGES = [
  { key: "discover", icon: Compass },
  { key: "engage", icon: PenNib },
  { key: "adopt", icon: RocketLaunch },
] as const;

export function PaperProcess() {
  const t = useTranslations("DeveloperJourney");
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  // One rail from the first marker to the last; it fills as the list scrolls
  // through the screen, and each marker lights up as the fill reaches it.
  const listRef = useRef<HTMLOListElement>(null);
  const [rail, setRail] = useState({ top: 0, height: 0 });
  const { scrollYProgress } = useScroll({
    target: listRef,
    offset: ["start 0.7", "end 0.55"],
  });
  const fill = useTransform(scrollYProgress, (value) =>
    reduceMotion ? 1 : value,
  );
  useMotionValueEvent(fill, "change", (value) => {
    const step = Math.min(
      STAGES.length - 1,
      Math.floor(value * (STAGES.length - 1) + 0.02),
    );
    setActive((current) => (current === step ? current : step));
  });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const markers = list.querySelectorAll<HTMLElement>("[data-marker]");
      if (markers.length < 2) return;
      const box = list.getBoundingClientRect();
      const first = markers[0].getBoundingClientRect();
      const last = markers[markers.length - 1].getBoundingClientRect();
      setRail({
        top: first.top - box.top + first.height / 2,
        height: last.top - first.top,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return (
    <PaperSection id="process" tone="paper">
      <Container>
        <IndexBar index={7} name={t("eyebrow")} />
      </Container>
      {/* Same full-bleed split as Why Studio1 */}
      <div className="mt-8 grid md:grid-cols-2">
        <div
          className={cn(
            "relative isolate flex flex-col justify-between gap-10 px-5 py-14 text-white md:py-20 md:pr-16",
            EDGE_PAD,
          )}
          style={ORANGE_PANEL}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
            style={{ backgroundImage: GRAIN }}
          />
          <h2 className="max-w-[520px] text-[32px] font-medium leading-[1.2] tracking-[-0.045em] sm:text-[40px] lg:text-[46px]">
            {t("titlePrefix")} {t("titleHighlight")} {t("titleSuffix")}
          </h2>
          <p className="max-w-[420px] text-[clamp(1rem,1.3vw,1.12rem)] leading-relaxed text-white/90">
            {t("description")}
          </p>
        </div>
        <ol
          ref={listRef}
          className={cn(
            "relative flex flex-col justify-center px-5 py-10 md:px-16 md:py-14",
            LIGHT_PANEL,
          )}
        >
          <li
            aria-hidden
            className="pointer-events-none absolute left-5 w-[2px] bg-[#141414]/10 md:left-16"
            style={{ top: rail.top, height: rail.height, marginLeft: 15 }}
          >
            <motion.span
              className="absolute inset-0 origin-top"
              style={{ background: PRINT, scaleY: fill }}
            />
          </li>
          {STAGES.map((stage, index) => {
            const isActive = index === active;
            return (
              <li key={stage.key} className="relative py-7 pl-12">
                <h3 className="flex min-h-8 items-center gap-3 text-[20px] font-medium tracking-[-0.035em] md:text-[24px]">
                  <span
                    data-marker
                    className={cn(
                      "absolute left-0 z-[1] flex size-8 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums ring-1 transition-[background-color,color,box-shadow] duration-500",
                      index <= active
                        ? "bg-[#f97316] text-white ring-[#f97316] shadow-[0_0_0_5px_rgba(249,115,22,0.15)]"
                        : "bg-[#fbfaf7] text-[#141414]/50 ring-[#141414]/15",
                    )}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span
                    className={cn(
                      "transition-colors duration-500",
                      isActive ? FG : "text-[#141414]/45",
                    )}
                  >
                    {t(`stages.${stage.key}.title`)}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-500",
                      isActive
                        ? "border-[#f97316] bg-[#f97316] text-white"
                        : "border-[#141414]/25 text-[#141414]/45",
                    )}
                  >
                    <ArrowRight weight="bold" className="size-3.5" />
                  </span>
                </h3>
                <p
                  className={cn(
                    "mt-2 max-w-[520px] text-[15px] leading-[1.6] transition-opacity duration-500",
                    MUTED,
                    isActive ? "opacity-100" : "opacity-60",
                  )}
                >
                  {t(`stages.${stage.key}.description`)}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 08 — Global reach (paper)                                           */
/* ------------------------------------------------------------------ */

const COUNTRIES = [
  "India",
  "USA",
  "Brazil",
  "France",
  "Netherlands",
  "Israel",
  "Singapore",
  "Vietnam",
  "Australia",
];

/** The world map's shape (data/world-reach.json is 320 × 161). */
const REACH_MAP_RATIO = "320 / 161";

function ReachMapSpace() {
  return <div aria-hidden style={{ aspectRatio: REACH_MAP_RATIO }} />;
}

// The dotted map is heavy (about 17,600 dots, drawn from a 245 KB data file),
// and server-rendered it made up most of the homepage's HTML, which slowed
// phones' first paint. So it isn't in the HTML: ReachMapSlot loads it.
const WorldReachMap = dynamic(
  () => import("./world-reach-map").then((module) => module.WorldReachMap),
  { ssr: false, loading: ReachMapSpace },
);

/**
 * Where the world map goes. On desktop it loads straight after the page, as
 * it always appeared; on phones only once it's about to scroll into view.
 * The space is held at the map's own shape meanwhile, so nothing shifts.
 */
function ReachMapSlot({
  hq,
  highlight,
  onHighlight,
  className,
}: {
  hq: string;
  highlight: string | null;
  onHighlight: (country: string | null) => void;
  className?: string;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(min-width: 768px)").matches) {
      const frame = requestAnimationFrame(() => setShow(true));
      return () => cancelAnimationFrame(frame);
    }
    const node = slot.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setShow(true);
        observer.disconnect();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // The hover cards' regional maps (1 MB) load ahead only where there's a
  // mouse to hover with; a tap on a phone still loads them when needed.
  useEffect(() => {
    if (show && window.matchMedia("(hover: hover)").matches) preloadLocators();
  }, [show]);

  return (
    <div ref={slot} className={className}>
      {show ? (
        <WorldReachMap hq={hq} highlight={highlight} onHighlight={onHighlight} />
      ) : (
        <ReachMapSpace />
      )}
    </div>
  );
}

export function PaperReach() {
  const t = useTranslations("GlobalReach");
  const [hovered, setHovered] = useState<string | null>(null);
  return (
    <PaperSection id="global-reach" tone="paper">
      <Container>
        <IndexBar
          index={8}
          name={t("eyebrow")}
          aside={`${COUNTRIES.length} countries`}
        />
        <SectionHead
          title={
            <>
              {t("titlePrefix")} <Accent>{t("titleHighlight")}</Accent>
            </>
          }
          description={t("description")}
        />
        <div className={cn("mt-10 px-5 pb-6 pt-8 md:px-10 md:pt-10", CELL)}>
          <ReachMapSlot
            hq={COUNTRIES[0]}
            highlight={hovered}
            onHighlight={setHovered}
            className="mx-auto w-full max-w-[1040px]"
          />
          <ul
            role="list"
            className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[14px] font-medium"
          >
            {COUNTRIES.map((country, index) => (
              <li
                key={country}
                onPointerEnter={() => setHovered(country)}
                onPointerLeave={() => setHovered(null)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 transition-colors",
                  hovered && hovered !== country ? FAINT : FG,
                )}
              >
                <CountryFlag country={country} />
                {country}
                {index === 0 ? (
                  <span
                    className="px-1.5 py-[3px] text-[10px] font-medium leading-none text-white"
                    style={{ background: PRINT }}
                  >
                    HQ
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* 09 — Contact (paper)                                                */
/* ------------------------------------------------------------------ */

/** Orange banner with a soft rising horizon, copy centred. */
export function PrintBanner({ children }: { children: ReactNode }) {
  return (
    <div
      className="relative isolate mt-10 overflow-hidden rounded-[6px] px-6 pb-24 pt-20 text-center text-white md:pb-32 md:pt-24"
      style={{
        background:
          "radial-gradient(60% 70% at 0% 0%, #ff3a00 0%, transparent 70%), radial-gradient(60% 70% at 100% 0%, #ff3a00 0%, transparent 70%), linear-gradient(180deg, #fb8a1e 0%, #f7a54a 38%, #e9b8a6 72%, #f2b38a 100%)",
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-25 mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      {/* Horizon: a large glowing arc rising from the bottom edge */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[68%] -z-10 aspect-square w-[150%] -translate-x-1/2 rounded-full md:top-[62%] md:w-[120%]"
        style={{
          background:
            "radial-gradient(closest-side, #fb8a1e 0%, #f9a53f 55%, #f6c78a 92%, rgba(255,240,215,0.9) 97%, transparent 100%)",
          boxShadow: "0 -20px 60px -10px rgba(255,236,210,0.55)",
        }}
      />
      {children}
    </div>
  );
}

/** The landing's closing banner; pages swap in their own title and line. */
export function PaperCta({
  index = 9,
  title,
  description,
}: {
  index?: number;
  title?: ReactNode;
  description?: ReactNode;
}) {
  const t = useTranslations("CTA");
  const bullets = ["savings", "lockIn", "content", "turnaround"] as const;
  return (
    <PaperSection id="contact" tone="paper">
      <Container>
        <IndexBar index={index} name="Contact" aside="contact@studio1hq.com" />
        <PrintBanner>
          <h2 className="mx-auto max-w-[760px] text-[32px] font-medium leading-[1.15] tracking-[-0.045em] [text-shadow:0_1px_18px_rgba(160,50,0,0.18)] sm:text-[40px] lg:text-[52px]">
            {title ?? `${t("titleLine1")} ${t("titleLine2")}`}
          </h2>
          <p className="mx-auto mt-4 max-w-[480px] text-[16px] leading-[1.6] text-white/85 md:text-[17px]">
            {description ?? `${t("descriptionLine1")} ${t("descriptionLine2")}`}
          </p>
          <a
            href="https://cal.com/studio1/collab"
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-9 inline-flex h-12 items-center gap-3 rounded-full py-1.5 pl-6 pr-1.5 text-[15px] font-medium shadow-[0_14px_30px_-14px_rgba(80,20,0,0.6)] transition-transform duration-300 hover:-translate-y-0.5"
            style={{ background: INK, color: PAPER }}
          >
            {t("button")}
            <span
              className="flex size-9 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
              style={{ background: PRINT }}
            >
              <ArrowUpRight weight="bold" className="size-4" />
            </span>
          </a>
        </PrintBanner>

        <div className={cn("mt-2 sm:grid-cols-2 lg:grid-cols-4", GRID)}>
          {bullets.map((key, index) => (
            <div
              key={key}
              className={cn(
                "flex items-center gap-3 px-6 py-6 text-[15px] font-medium",
                CELL,
              )}
            >
              <span className={cn("text-[12px] tabular-nums", FAINT)}>
                {String(index + 1).padStart(2, "0")}
              </span>
              <span
                aria-hidden
                className="size-2 shrink-0"
                style={{ background: PRINT }}
              />
              {t(`bullets.${key}`)}
            </div>
          ))}
        </div>
      </Container>
    </PaperSection>
  );
}
