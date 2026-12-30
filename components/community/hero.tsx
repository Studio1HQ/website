"use client";

import Image from "next/image";
import { PixelPortrait } from "@/components/about-us/pixel-portrait";
import { motion } from "motion/react";
import { ArrowUpRight } from "@phosphor-icons/react";
import type { CommunityItem } from "@/lib/community";
import { DiscordIcon } from "@/components/community/discord-icon";
import { DISCORD_URL, LUMA_URL } from "@/components/community/join";
import { LumaLogo } from "@/components/community/luma-logo";
import { PhotoGrid } from "@/components/community/photo-grid";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

type Totals = {
  events: number;
  cities: number;
  meetups: number;
  hackathons: number;
};

/** The Buildathon by Studio1 page, on the Buildathon's own site. */
const BUILDATHON_URL = "https://www.buildathon.studio1hq.com/buildathon-2026";

/** The words rise in one after another. Plain CSS, so they show before any script runs. */
const RISE =
  "motion-safe:animate-fade-in [animation-duration:700ms] [animation-fill-mode:backwards]";

/** Dark behind the words, gone before the first head (42% down the photo), dark again under everyone's feet. */
const SHADE =
  "linear-gradient(to bottom, rgba(18,19,18,0.88) 0%, rgba(18,19,18,0.84) 28%, rgba(18,19,18,0.66) 34%, rgba(18,19,18,0.24) 39.5%, rgba(18,19,18,0) 43%, rgba(18,19,18,0) 78%, rgba(18,19,18,0.8) 94%, #121312 100%)";

/**
 * The background: everyone at the Buildathon final. The photo is always shown
 * whole (3:2), so nobody is cut off, and its top slides up under the words by
 * exactly as much as its empty ceiling allows: the first head is 28% of the
 * photo's width from its top, and stays 44px clear of the buttons (36px on
 * phones). Percentages, not vw: the page is zoomed on large screens. Phones
 * zoom in to the main group, between the pillar and the wall.
 */
function Background() {
  return (
    <div className="relative z-0 mx-auto mt-[calc(36px-36.3%)] aspect-[1.16] w-full max-w-[1920px] sm:mt-[calc(44px-min(28%,538px))] sm:aspect-[3/2]">
      <div className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent_0,#000_18%)] lg:[mask-image:linear-gradient(to_bottom,transparent_-4%,#000_10%)]">
        <Image
          src="/assets/community/hero/buildathon-2026-everyone.webp"
          alt="Everyone at the Buildathon 2026 final: the builders, the judges and the team, in front of a screen that says Buildathon"
          fill
          preload
          sizes="(min-width: 640px) 100vw, 130vw"
          className="object-cover object-[89.4%_0%] sm:object-center"
        />
        <div className="absolute inset-0" style={{ background: SHADE }} />
        {/* On screens wider than the photo, its sides melt into the panel */}
        <div className="absolute inset-0 hidden shadow-[inset_140px_0_110px_-60px_#121312,inset_-140px_0_110px_-60px_#121312] min-[1921px]:block" />
      </div>
      <p className="absolute inset-x-0 bottom-0 mx-auto max-w-[1440px] px-4 pb-4 text-left text-[13.5px] leading-snug sm:px-6 sm:pb-5 sm:text-[15px]">
        <span className="block font-medium">Buildathon 2026, the final</span>
        <span className="hidden text-white/70 sm:block">RERF, Barrackpore</span>
      </p>
    </div>
  );
}

/**
 * The top of /community. The people who came to our events fill the screen,
 * with the headline above their heads, then the counts, then photos of them
 * at work on the same columns. `data-nav-dark` tells the navbar to float over the photo in white.
 */
export function CommunityHero({
  totals,
}: {
  totals: Totals;
  next?: CommunityItem[];
}) {
  const stats = [
    {
      value: `${totals.events}+`,
      label: "Events so far",
      href: "#past-events",
      artwork: "events",
    },
    {
      value: totals.cities,
      label: "Cities connected",
      href: "#cities",
      artwork: "cities",
    },
    {
      value: totals.hackathons,
      label: "Hackathons",
      href: "#up-next",
      artwork: "hackathons",
    },
    {
      value: totals.meetups,
      label: "Meetups",
      href: "#meetups",
      artwork: "meetups",
    },
  ];
  return (
    <section
      data-nav-dark
      className="relative isolate overflow-hidden bg-[#121312] text-white"
    >
      <div className="relative z-10 flex flex-col items-center px-5 pt-[5.75rem] text-center sm:px-8 lg:pt-24">
        <a
          href={BUILDATHON_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            RISE,
            "group inline-flex min-h-9 items-center gap-2.5 rounded-full border border-white/20 bg-white/[0.08] py-1.5 pl-4 pr-3.5 text-[13px] font-medium backdrop-blur-md transition hover:border-white/40 hover:bg-white/[0.14] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 sm:text-sm",
          )}
        >
          Buildathon 2026, hosted by Studio1
          <ArrowUpRight
            weight="bold"
            className="size-3.5 text-[#ffa061] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </a>
        <h1
          className={cn(
            RISE,
            "mt-5 text-[clamp(2rem,10.4vw,2.75rem)] font-medium leading-none tracking-[-0.055em] [animation-delay:80ms] sm:text-[8vw] lg:mt-6 lg:text-[clamp(3.25rem,5vw,5.25rem)]",
          )}
        >
          Where developers{" "}
          <span className="block">
            <span style={{ color: PRINT }}>show up</span> and build.
          </span>
        </h1>
        <p
          className={cn(
            RISE,
            "mt-4 max-w-[34ch] text-balance text-[15.5px] leading-[1.55] text-white/90 [animation-delay:160ms] sm:max-w-none sm:text-[17px] lg:mt-5",
          )}
        >
          Hackathons and meetups with student and developer communities, in{" "}
          {totals.cities} cities and online.
        </p>
        <div
          className={cn(
            RISE,
            "mt-6 grid w-full max-w-[400px] grid-cols-2 gap-2.5 [animation-delay:240ms] sm:flex sm:max-w-none sm:justify-center sm:gap-3",
          )}
        >
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 text-[13.5px] font-semibold text-[#171918] transition hover:bg-orange-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 sm:gap-2.5 sm:px-6 sm:text-[15px]"
          >
            <DiscordIcon className="size-5 shrink-0 text-[#5865F2]" /> Join the
            Discord
          </a>
          <a
            href={LUMA_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow on Luma"
            className="inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/30 bg-black/25 px-3 text-[13.5px] font-medium backdrop-blur-md transition hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-400 sm:px-6 sm:text-[15px]"
          >
            Follow on <LumaLogo className="h-4 w-auto" />
          </a>
        </div>
      </div>

      <Background />

      <nav
        aria-label="Explore the community"
        className="relative z-10 mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-2.5 px-4 sm:gap-3 sm:px-6 md:grid-cols-4"
      >
        {stats.map(({ value, label, href, artwork }, index) => (
          <motion.a
            key={label}
            href={href}
            style={{ animationDelay: `${300 + index * 70}ms` }}
            whileHover={{
              y: -3,
              scale: 1.015,
              transition: { duration: 0.25, ease: "easeOut" },
            }}
            className={cn(
              RISE,
              "group relative isolate flex flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[linear-gradient(145deg,#1d201e,#242725)] px-5 py-5 text-left shadow-[inset_0_2px_5px_rgba(0,0,0,0.5),inset_0_-1px_0_rgba(255,255,255,0.08)] transition-[border-color,box-shadow] duration-200 hover:border-white/[0.18] hover:shadow-[inset_0_2px_5px_rgba(0,0,0,0.5),inset_0_-1px_0_rgba(255,255,255,0.08),0_8px_24px_-6px_rgba(0,0,0,0.5)] focus-visible:border-white/[0.18] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white/70 sm:px-6",
            )}
          >
            {/* Film grain overlay */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 z-[1] opacity-[0.035] mix-blend-overlay"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E")`,
                backgroundRepeat: "repeat",
              }}
            />
            <div
              aria-hidden
              className="absolute bottom-2 right-2 size-16 opacity-35 transition-opacity duration-300 group-hover:opacity-60 group-focus-visible:opacity-60 sm:size-20"
            >
              <PixelPortrait
                src={`/assets/community/stats-${artwork}.svg`}
                alt=""
                trackCardPointer
              />
            </div>
            <span className="relative z-[2] text-sm text-white/75 transition-colors group-hover:text-white">
              {label}
            </span>
            <span className="relative z-[2] mt-3 text-3xl font-medium leading-none tracking-tight tabular-nums sm:text-4xl">
              {value}
            </span>
          </motion.a>
        ))}
      </nav>

      <PhotoGrid className="mt-2.5 pb-4 sm:mt-3 sm:pb-6" />
    </section>
  );
}
