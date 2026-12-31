"use client";

import { useInSeason } from "@/components/use-in-season";
import { SEASON_BANNER } from "@/lib/season";
import { cn } from "@/lib/utils";

/** The printed mountains from the New Year's Hack site, stepping down to the words. */
function Ridge({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/assets/new-years-hack/peaks.webp"
      alt=""
      width={750}
      height={114}
      className={cn(
        "pointer-events-none absolute bottom-0 h-[36px] w-auto max-w-none select-none",
        // up to small tablets: only the main peak, faded out before it reaches
        // the words; the narrowest phones have no room for it
        "max-[359px]:hidden max-lg:h-[21px] max-lg:w-[62px] max-lg:object-cover max-lg:object-left max-lg:[mask-image:linear-gradient(90deg,#000_70%,transparent)] sm:max-lg:h-[30px] sm:max-lg:w-[88px]",
        className,
      )}
    />
  );
}

/**
 * A slim strip above the navbar announcing the New Year's Hack, in that site's
 * blue and white: when it runs, and a link to its registration form. It
 * disappears on its own when the hack starts (see lib/season.ts).
 */
export function SeasonBanner() {
  const show = useInSeason(SEASON_BANNER);
  if (!show) return null;

  const { name, dates, datesShort, action, href } = SEASON_BANNER;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      // No outline on the strip itself: the browser's own would run under it as
      // a white line across the page. Keyboard focus shows on the chip instead.
      className="s1-season-banner group fixed inset-x-0 top-0 z-[560] flex h-[var(--s1-banner-h)] items-center justify-center gap-2 overflow-hidden bg-[#174a9c] px-4 text-white outline-none sm:gap-3.5"
    >
      {/* On phones the peaks move a little off the edge, out of the way of the words. */}
      <Ridge className="left-0 max-[419px]:-left-4" />
      <Ridge className="right-0 -scale-x-100 max-[419px]:-right-4" />
      <span className="relative whitespace-nowrap text-[16px] font-medium leading-none tracking-[-0.05em] sm:text-[19px]">
        {name}
      </span>
      <span className="relative whitespace-nowrap text-[12px] font-medium leading-none text-white/85 sm:text-[14.5px]">
        <span className="sm:hidden">{datesShort}</span>
        <span className="max-sm:hidden">{dates}</span>
      </span>
      <span className="relative shrink-0 whitespace-nowrap rounded-[3px] bg-white px-2 py-[5px] text-[11px] font-medium leading-none text-[#123f8c] transition-colors group-hover:bg-[#dfe9fb] group-focus-visible:ring-2 group-focus-visible:ring-white group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#174a9c] sm:px-2.5 sm:text-[12.5px]">
        {action}
      </span>
    </a>
  );
}
