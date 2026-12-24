"use client";

import { useInSeason } from "@/components/use-in-season";
import { SANTA_HAT } from "@/lib/season";
import { cn } from "@/lib/utils";

/**
 * A Santa hat made for the Studio1 mark: drawn to the mark's proportions, pulled
 * down over its top left corner. Put it beside the logo inside a
 * `relative` box the size of the mark and it lines up at any size; it takes
 * itself off after the holidays (see lib/season.ts).
 */
export function SantaHat({ className }: { className?: string }) {
  if (!useInSeason(SANTA_HAT)) return null;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/assets/site/santa-hat-classic.webp"
      alt=""
      width={184}
      height={206}
      className={cn(
        "pointer-events-none absolute left-[-38.75%] top-[-76.25%] h-auto w-[115%] max-w-none select-none",
        className,
      )}
    />
  );
}
