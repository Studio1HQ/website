"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import {
  BUILDATHON_BANNER,
  isBuildathonBannerLive,
} from "@/lib/buildathon-banner";

/** Small pixel bricks in the Buildathon colours, drawn as crisp SVG squares. */
const BRICKS: [number, number, string][] = [
  [0, 1, "#2f8cff"],
  [1, 0, "#ffc72c"],
  [1, 1, "#f26a1b"],
  [2, 1, "#2fbf4a"],
  [3, 0, "#ff6fa8"],
  [3, 1, "#5b4bdb"],
];

function PixelBricks({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 4 2"
      className="h-3.5 w-7 shrink-0"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      shapeRendering="crispEdges"
      aria-hidden
    >
      {BRICKS.map(([x, y, fill]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={0.92} height={0.92} fill={fill} />
      ))}
    </svg>
  );
}

/**
 * A slim strip above the navbar that sends visitors to the Buildathon site.
 * It disappears on its own after the event ends (see lib/buildathon-banner.ts).
 */
export function BuildathonBanner() {
  const [live, setLive] = useState(() => isBuildathonBannerLive());

  // Re-check once a minute so an open tab drops the banner when the event ends.
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setLive(isBuildathonBannerLive()), 60_000);
    return () => window.clearInterval(id);
  }, [live]);

  if (!live) return null;

  return (
    <a
      href={BUILDATHON_BANNER.href}
      target="_blank"
      rel="noopener"
      className="s1-buildathon-banner group fixed inset-x-0 top-0 z-[560] flex h-[var(--s1-banner-h)] items-center justify-center gap-3 overflow-hidden bg-[#0f0f0f] px-4 text-white"
      aria-label={`${BUILDATHON_BANNER.label}: ${BUILDATHON_BANNER.detail}. Open the Buildathon site`}
    >
      {/* faint pixel grid, the Buildathon texture */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:12px_12px]"
      />
      <PixelBricks />
      <span className="relative flex min-w-0 items-center gap-2 text-[13px] leading-none sm:text-sm">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/buildathon-wordmark-white.png"
          alt="Buildathon"
          width={562}
          height={96}
          className="h-[15px] w-auto sm:h-[16px]"
        />
        <span className="hidden text-white/35 sm:inline">/</span>
        <span className="hidden truncate text-white/70 sm:inline">
          {BUILDATHON_BANNER.detail}
        </span>
      </span>
      <span className="relative inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-[12px] font-medium leading-none text-[#0f0f0f] transition-transform duration-200 group-hover:-translate-y-px sm:text-[13px]">
        {BUILDATHON_BANNER.cta}
        <ArrowUpRight
          weight="bold"
          className="size-3 transition-transform duration-200 group-hover:-translate-y-px group-hover:translate-x-px"
        />
      </span>
      <PixelBricks flip />
    </a>
  );
}
