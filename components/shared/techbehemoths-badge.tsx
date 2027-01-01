"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const BADGE_SRC =
  "https://cdn.techbehemoths.com/public/static/validation/tb-verified-logo.svg";

/**
 * TechBehemoths verified badge. Their verification checks for this exact
 * link: a normal followed link (no nofollow) with the data attribute.
 *
 * Their CDN sometimes answers with a Cloudflare challenge instead of the
 * image. When the image fails to load, a short text label shows in its
 * place, so the footer never shows a broken image.
 */
export function TechBehemothsBadge({
  tone,
  className,
}: {
  tone: "light" | "dark";
  className?: string;
}) {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // The image can fail before React attaches onError; check once on mount.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      linkRef.current?.setAttribute("data-failed", "true");
    }
  }, []);

  return (
    <a
      ref={linkRef}
      href="https://techbehemoths.com/company/studio1"
      target="_blank"
      rel="noopener"
      data-techbehemoths-verification=""
      className={cn("group inline-flex shrink-0 items-center", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- TechBehemoths' own hosted badge image */}
      <img
        ref={imgRef}
        src={BADGE_SRC}
        alt="TechBehemoths Verification"
        loading="lazy"
        className="h-9 w-auto group-data-[failed=true]:hidden"
        onError={() => linkRef.current?.setAttribute("data-failed", "true")}
      />
      <span
        className={cn(
          "hidden text-[13px] underline-offset-4 transition-colors group-hover:underline group-data-[failed=true]:inline",
          tone === "dark"
            ? "text-white/45 group-hover:text-white"
            : "text-[#141414]/55 group-hover:text-[#141414]",
        )}
      >
        Verified on TechBehemoths
      </span>
    </a>
  );
}
