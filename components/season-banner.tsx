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
        // phones: only the main peak, faded out before it reaches the words
        "max-sm:h-[21px] max-sm:w-[62px] max-sm:object-cover max-sm:object-left max-sm:[mask-image:linear-gradient(90deg,#000_70%,transparent)]",
        className,
      )}
    />
  );
}

/**
 * A slim strip above the navbar announcing the New Year's Hack, in that site's
 * blue and white. It is plain text until `SEASON_BANNER.href` is set, and
 * disappears on its own when the hack starts (see lib/season.ts).
 */
export function SeasonBanner() {
  const show = useInSeason(SEASON_BANNER);
  if (!show) return null;

  const { name, status, href } = SEASON_BANNER;
  const className =
    "s1-season-banner fixed inset-x-0 top-0 z-[560] flex h-[var(--s1-banner-h)] items-center justify-center gap-2.5 overflow-hidden bg-[#174a9c] px-4 text-white sm:gap-3";
  const content = (
    <>
      <Ridge className="left-0" />
      <Ridge className="right-0 -scale-x-100" />
      <span className="relative whitespace-nowrap text-[16px] font-medium leading-none tracking-[-0.05em] sm:text-[19px]">
        {name}
      </span>
      <span className="relative shrink-0 whitespace-nowrap rounded-[3px] bg-white px-2 py-[5px] text-[11px] font-medium leading-none text-[#123f8c] sm:px-2.5 sm:text-[12.5px]">
        {status}
      </span>
    </>
  );

  return href ? (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {content}
    </a>
  ) : (
    <div role="region" aria-label="Announcement" className={className}>
      {content}
    </div>
  );
}
