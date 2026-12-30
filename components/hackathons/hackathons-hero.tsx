"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUpRight, Pause, Play } from "@phosphor-icons/react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { Container } from "@/components/home/ui";
import {
  PARTNER_CALL,
  RULED_LINES,
  Underlined,
} from "@/components/hackathons/hackathon-ui";
import { PIXEL_CORNERS } from "@/components/hackathons/pixel-photo";
import { useLineup } from "@/components/hackathons/use-lineup";
import { CELL } from "@/components/paper/paper-sections";
import { SO_FAR } from "@/data/hackathon-lineup";
import { GRAIN, INK, PAPER, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

/** The words rise in one after another. Plain CSS, so they show before any script runs. */
const RISE =
  "motion-safe:animate-fade-in [animation-duration:700ms] [animation-fill-mode:backwards]";

/* ------------------------------------------------------------------ */
/* The photos                                                          */
/* ------------------------------------------------------------------ */

/** A hackathon from start to finish, in the order it happens. All are 5:4. */
const PHOTOS = [
  {
    src: "/assets/hackathons/hero/building.webp",
    alt: "Rows of teams building on their laptops at the Buildathon final",
    event: "Buildathon 2026",
    moment: "Teams building",
  },
  {
    src: "/assets/hackathons/hero/mentoring.webp",
    alt: "Mentors listening to a team with a robot on the table at Hackspire",
    event: "Hackspire",
    moment: "Mentoring a team",
  },
  {
    src: "/assets/hackathons/hero/trophy.webp",
    alt: "A Buildathon trophy being handed over, with the Buildathon screen behind",
    event: "Buildathon 2026",
    moment: "Prize giving",
  },
  {
    src: "/assets/events/aki-hacks/03.webp",
    alt: "Builders and mentors at AKI Hacks, all in one photo between the sponsor banners",
    event: "AKI Hacks",
    moment: "Everyone, at the end",
  },
];

/** The next photo climbs in as pixel stairs on this grid, in this many ms. */
const COLS = 20;
const ROWS = 16;
const CLIMB = 900;
/** How many columns each row is behind the bottom one, a little unevenly. */
const BEHIND = Array.from(
  { length: ROWS },
  (_, row) =>
    Math.floor((ROWS - 1 - row) / 2) + [0, 1, 0, 2, 1, 0, 2, 0][row % 8],
);
/** The orange edge in front of the photo: colour, and columns ahead of it. */
const EDGES: [string, number][] = [
  ["#fdba74", 3],
  [PRINT, 2],
];
const AHEAD = 3;

/** The part that shows once the bottom row has come in by `column` columns. */
function stairs(column: number) {
  const points = BEHIND.flatMap((behind, row) => {
    const x = Math.min(COLS + 1, Math.max(-1, column - behind)) * (100 / COLS);
    // a touch past the top and bottom, so no line is left there
    const top = row === 0 ? -1 : (row * 100) / ROWS;
    const bottom = row === ROWS - 1 ? 101 : ((row + 1) * 100) / ROWS;
    return [`${x}% ${top}%`, `${x}% ${bottom}%`];
  });
  return `polygon(-5% -1%, ${points.join(", ")}, -5% 101%)`;
}

/** The stairs column by column: slow, fast, slow. */
function climb(ahead: number): Keyframe[] {
  const last = COLS + Math.max(...BEHIND) + AHEAD;
  return Array.from({ length: last + 1 }, (_, index) => {
    const part = index / last;
    return {
      clipPath: stairs(index - AHEAD + ahead),
      offset: part < 0.5 ? Math.sqrt(part / 2) : 1 - Math.sqrt((1 - part) / 2),
      easing: "steps(1, end)",
    };
  });
}

function HeroPhotos() {
  const frame = useRef<HTMLElement>(null);
  const photos = useRef<(HTMLImageElement | null)[]>([]);
  const edges = useRef<(HTMLSpanElement | null)[]>([]);
  const wanted = useRef(0);
  const reduceMotion = useReducedMotion();
  const inView = useInView(frame, { amount: 0.35 });
  const [paused, setPaused] = useState(false);
  // The other photos wait for the first one, so it never competes with them
  const [firstIn, setFirstIn] = useState(false);
  const [{ now, before }, setView] = useState<{
    now: number;
    /** The photo underneath while the next one climbs in. */
    before: number | null;
  }>({ now: 0, before: null });

  /** Switches once the photo is ready to be drawn, so it never comes in half loaded. */
  const show = async (next: number) => {
    wanted.current = next;
    try {
      await photos.current[next]?.decode();
    } catch {
      return;
    }
    if (wanted.current !== next) return;
    setView((view) =>
      view.now === next
        ? view
        : { now: next, before: reduceMotion ? null : view.now },
    );
  };

  useLayoutEffect(() => {
    if (before === null) return;
    const timing: KeyframeAnimationOptions = { duration: CLIMB, fill: "both" };
    const photo = photos.current[now]?.animate(climb(0), timing);
    const runs = [
      photo,
      ...EDGES.map(([, ahead], index) =>
        edges.current[index]?.animate(climb(ahead), timing),
      ),
    ];
    photo?.finished.then(
      () =>
        setView((view) =>
          view.now === now ? { now: view.now, before: null } : view,
        ),
      () => undefined, // stopped halfway: another photo was picked
    );
    return () => runs.forEach((run) => run?.cancel());
  }, [now, before]);

  const playing = firstIn && inView && !paused;

  return (
    <figure
      ref={frame}
      aria-label="Photos from our hackathons"
      className={cn(
        "relative min-w-0 self-center [--step:8px] sm:[--step:12px]",
        RISE,
      )}
      style={{ animationDelay: "120ms" }}
    >
      <div
        className="relative isolate aspect-[5/4] overflow-hidden bg-[#141414]"
        style={PIXEL_CORNERS}
      >
        {PHOTOS.map(({ src, alt }, index) =>
          index === 0 || firstIn ? (
            <Image
              key={src}
              ref={(image) => {
                photos.current[index] = image;
              }}
              src={src}
              alt={alt}
              fill
              {...(index === 0
                ? { preload: true, onLoad: () => setFirstIn(true) }
                : { loading: "eager" as const })}
              sizes="(min-width: 1024px) 46vw, 100vw"
              aria-hidden={index !== now}
              className={cn(
                "object-cover",
                index === now ? "z-[2]" : index !== before && "invisible",
              )}
            />
          ) : null,
        )}
        {before === null
          ? null
          : EDGES.map(([colour], index) => (
              <span
                key={colour}
                ref={(edge) => {
                  edges.current[index] = edge;
                }}
                aria-hidden
                className="absolute inset-0 z-[1]"
                style={{ background: colour }}
              />
            ))}

        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 z-[3] h-2/5 bg-[linear-gradient(to_top,rgba(13,13,13,0.78)_0%,rgba(13,13,13,0.45)_42%,rgba(13,13,13,0)_100%)]"
        />
        <figcaption className="absolute inset-x-6 bottom-4 z-[4] flex items-end justify-between gap-4 text-white sm:inset-x-9 sm:bottom-7">
          <span
            key={now}
            className="min-w-0 text-[13px] leading-snug motion-safe:animate-fade-in sm:text-[14.5px]"
          >
            <span className="block font-medium">{PHOTOS[now].event}</span>
            <span className="block text-white/75">{PHOTOS[now].moment}</span>
          </span>
          <span className="-mb-2 flex shrink-0 items-center">
            {PHOTOS.map(({ src, event }, index) => (
              <button
                key={src}
                type="button"
                onClick={() => void show(index)}
                aria-label={`Photo ${index + 1} of ${PHOTOS.length}: ${event}`}
                aria-current={index === now || undefined}
                className="group/tick flex h-8 w-[26px] items-center px-[3px] sm:w-9"
              >
                <span className="block h-[3px] w-full bg-white/35 transition-colors group-hover/tick:bg-white/60">
                  {index === now ? (
                    <span
                      className={cn(
                        "block h-full origin-left bg-white",
                        !paused &&
                          "motion-safe:[animation:s1-fill_5s_linear_both]",
                      )}
                      style={{
                        animationPlayState: playing ? "running" : "paused",
                      }}
                      onAnimationEnd={() =>
                        void show((now + 1) % PHOTOS.length)
                      }
                    />
                  ) : null}
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPaused((was) => !was)}
              aria-label={paused ? "Play the photos" : "Pause the photos"}
              className="ml-1 flex size-8 items-center justify-center text-white/80 transition-colors hover:text-white motion-reduce:hidden"
            >
              {paused ? (
                <Play weight="fill" className="size-3.5" />
              ) : (
                <Pause weight="fill" className="size-3.5" />
              )}
            </button>
          </span>
        </figcaption>
      </div>

      {/* A few pixels coming loose at two opposite corners */}
      {["right-0 top-0", "bottom-0 left-0"].map((corner) => (
        <span
          key={corner}
          aria-hidden
          className={cn("absolute size-[var(--step)]", corner)}
          style={{ background: PRINT }}
        />
      ))}
      {[
        "right-[var(--step)] top-[var(--step)]",
        "bottom-[var(--step)] left-[var(--step)]",
      ].map((corner) => (
        <span
          key={corner}
          aria-hidden
          className={cn("absolute size-[var(--step)] bg-[#fdba74]", corner)}
        />
      ))}
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* The words                                                           */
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

/** All our hackathons so far in four numbers, so the claim above has proof. */
function SoFar() {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 content-center gap-y-6 py-5 pl-7 pr-4 sm:grid-cols-[repeat(4,auto)] sm:justify-between lg:py-2.5",
        CELL,
      )}
    >
      {SO_FAR.map(({ atLeast, label }) => (
        <div key={label} className="flex flex-col">
          {/* Narrow enough that every label takes two lines */}
          <dt className="order-2 mt-1.5 max-w-[78px] text-[13px] leading-tight text-[#141414]/60">
            {label}
          </dt>
          <dd className="text-[32px] font-medium leading-none tracking-[-0.055em]">
            {atLeast}
            <span style={{ color: PRINT }}>+</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The next hackathon in one row, so builders find it without scrolling. */
function NextUp() {
  const next = useLineup().upcoming[0];
  if (!next) return null;
  return (
    <a
      href={next.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group flex min-w-0 items-center gap-4 p-2 pr-4 sm:gap-5",
        CELL,
      )}
    >
      <span className="relative block aspect-[8/5] w-[92px] shrink-0 overflow-hidden rounded-[3px] sm:w-[124px]">
        <Image
          src={next.cover.src}
          alt=""
          fill
          sizes="124px"
          className="object-cover"
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-snug text-[#141414]/60">
          {next.startDate ? `Next up, ${next.dates}` : "Coming up"}
        </span>
        <span className="mt-1 block text-[17px] font-medium leading-tight tracking-[-0.03em] sm:text-[20px] lg:max-xl:text-[17px]">
          {next.name}
        </span>
      </span>
      <span
        className="flex h-10 shrink-0 items-center gap-2.5 rounded-full text-[14.5px] font-medium max-sm:w-10 max-sm:justify-center sm:pl-5 sm:pr-4"
        style={{ background: INK, color: PAPER }}
      >
        <span className="max-sm:sr-only">{next.action}</span>
        <ArrowUpRight
          weight="bold"
          className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          style={{ color: PRINT }}
        />
      </span>
    </a>
  );
}

/**
 * For teams who want to host a hackathon: the promise, real photos, our
 * numbers, and a way in for builders. Two columns that share their edges with
 * the sections below.
 */
export function HackathonsHero() {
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

      {/* The space on top follows the window, so the last row still fits on a laptop */}
      <Container className="grid gap-x-16 gap-y-8 pb-14 pt-32 md:pb-16 md:pt-36 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-x-12 lg:gap-y-6 lg:pt-[clamp(108px,calc(14.5svh/var(--s1-zoom,1)),168px)] xl:gap-x-16">
        <div className={cn("max-w-[680px] self-center max-lg:pb-4", RISE)}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium">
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
            <h1>Hackathon Agency for DevTools</h1>
            <span aria-hidden className="text-[#141414]/30 max-sm:hidden">
              —
            </span>
            <span className="text-[#141414]/60 max-sm:hidden">
              Online, in person or both
            </span>
          </div>
          <p className="mt-6 text-balance text-[44px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[64px] lg:text-[56px] xl:text-[80px]">
            Get developers <br className="hidden lg:block" />
            <Underlined>building</Underlined> with{" "}
            <br className="hidden lg:block" />
            your product<span style={{ color: PRINT }}>.</span>
          </p>
          <p className="mt-5 max-w-[540px] text-pretty text-[16px] leading-[1.65] text-[#141414]/70 sm:text-[17px]">
            We design the challenge around your product, bring in the builders,
            and run the mentoring and judging. You get the projects, the
            sign-ups and a report on who really used it.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-5">
            <HostButton />
            <a
              href={PARTNER_CALL}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 text-[15px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              or book a call
              <ArrowUpRight
                weight="bold"
                className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
          </div>
        </div>

        <HeroPhotos />
        <SoFar />
        <NextUp />
      </Container>
    </section>
  );
}
