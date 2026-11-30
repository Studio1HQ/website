"use client";

import type { MouseEvent } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import PixelPlanet from "@/components/community/builder-house/pixel-planet";
import PixelStars from "@/components/community/builder-house/pixel-stars";

const PIXELATED = "[image-rendering:pixelated]";

/**
 * Builder House 2027, Studio1's own hackathon, before its dates are out: a
 * wide strip in the hackathon site's own pixel art (a twinkling pixel
 * starfield on black, dithered pixel planets) with its pixel wordmark.
 */
type LenisLike = { scrollTo: (target: Element, opts?: { offset?: number; onComplete?: () => void }) => void };

/** Bring the email box on this page to the middle of the screen and put the cursor in it. */
function goToEmail(event: MouseEvent<HTMLAnchorElement>) {
  const input = document.getElementById("community-email");
  if (!input) return; // no signup on this page: let the link do its default
  event.preventDefault();
  // Lenis handles "#" links on its own and would jump to the box's top edge instead
  event.stopPropagation();
  const focus = () => input.focus({ preventScroll: true });
  const offset = -Math.round(window.innerHeight / 2 - input.getBoundingClientRect().height / 2);
  const lenis = (window as Window & { __lenis?: LenisLike }).__lenis;
  if (lenis) {
    lenis.scrollTo(input, { offset, onComplete: focus });
  } else {
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(focus, 700);
  }
  history.replaceState(null, "", "#join");
}

export function BuilderHouseCard() {
  return (
    <a
      href="#community-email"
      onClick={goToEmail}
      className="group relative isolate flex min-h-[180px] w-full flex-col justify-between gap-6 overflow-hidden rounded-[14px] bg-black p-6 text-white ring-1 ring-inset ring-white/10 sm:flex-row sm:items-center md:min-h-[200px] md:px-10"
    >
      <div aria-hidden className="absolute inset-0 -z-10 [&_canvas]:block [&_canvas]:h-full [&_canvas]:w-full [&_canvas]:[image-rendering:pixelated]">
        <PixelStars density={1.2} />
      </div>
      <PixelPlanet kind="saturn" cells={34} speed={0.15} tilt={-0.24} className={`absolute right-[34%] top-3 -z-10 hidden w-[170px] lg:block ${PIXELATED}`} />
      <PixelPlanet kind="moon" cells={26} speed={0.05} className={`absolute right-[24%] top-6 -z-10 hidden w-[44px] sm:block ${PIXELATED}`} />
      <PixelPlanet kind="jupiter" cells={46} speed={0.16} tilt={0.06} className={`absolute bottom-3 right-[49%] -z-10 hidden w-[104px] lg:block ${PIXELATED}`} />
      <PixelPlanet kind="uranus" cells={16} speed={0.16} tilt={1.4} className={`absolute right-[63%] top-5 -z-10 hidden w-[46px] lg:block ${PIXELATED}`} />
      <PixelPlanet kind="mars" cells={16} speed={0.25} className={`absolute right-[46%] top-5 -z-10 hidden w-[40px] lg:block ${PIXELATED}`} />
      <PixelPlanet kind="neptune" cells={14} speed={0.2} className={`absolute bottom-6 right-[31%] -z-10 hidden w-[44px] md:block ${PIXELATED}`} />
      <PixelPlanet kind="venus" cells={14} speed={0.12} className={`absolute bottom-5 right-[21%] -z-10 hidden w-[36px] md:block ${PIXELATED}`} />
      <PixelPlanet kind="mercury" cells={10} speed={0.3} className={`absolute right-[17%] top-4 -z-10 hidden w-[24px] md:block ${PIXELATED}`} />
      <PixelPlanet kind="pluto" cells={8} speed={0.1} className={`absolute bottom-[42%] right-[58%] -z-10 hidden w-[18px] lg:block ${PIXELATED}`} />
      <PixelPlanet
        kind="earth"
        cells={64}
        speed={0.045}
        viewLat={22}
        startLon={-15}
        light={[-0.25, 0.93, 0.27]}
        label="Pixel art Earth"
        className={`absolute -bottom-[120px] -right-[70px] -z-10 w-[180px] sm:-bottom-[120px] sm:-right-[30px] sm:w-[220px] md:-bottom-[110px] md:w-[260px] ${PIXELATED}`}
      />

      <div className="min-w-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/logos/events/builder-house-2027.svg" alt="Builder House 2027" className="h-[44px] w-auto md:h-[56px]" />
        <p className="mt-4 text-[15px] font-medium text-white/80">
          <span className="mr-2 inline-flex h-6 items-center rounded-full bg-[#f97316] px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white">Coming soon</span>
          A hackathon by Studio1.
        </p>
      </div>

      <span className="inline-flex h-11 w-fit shrink-0 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-medium text-[#141414] transition-colors duration-300 group-hover:bg-[#f97316] group-hover:text-white">
        Get notified
        <ArrowUpRight weight="bold" className="size-4 transition-transform duration-300 group-hover:rotate-45" />
      </span>
    </a>
  );
}
