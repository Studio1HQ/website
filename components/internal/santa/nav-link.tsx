"use client";

import type { CSSProperties } from "react";
import { HoverLink } from "@/components/internal/nav-progress";
import styles from "@/components/internal/santa/santa.module.css";
import { SIDEBAR_FADE } from "@/lib/internal/sidebar";
import { cn } from "@/lib/utils";

const FLAKES = Array.from({ length: 9 }, (_, index) => {
  const seconds = 3.5 + ((index * 3) % 5) * 0.7;
  return {
    left: `${(index * 29 + 8) % 100}%`,
    width: 1.5 + (index % 3) * 0.5,
    height: 1.5 + (index % 3) * 0.5,
    opacity: 0.4 + (index % 3) * 0.15,
    animationDuration: `${seconds}s`,
    animationDelay: `-${(index * 0.9) % seconds}s`,
    "--drift": `${((index * 11) % 16) - 8}px`,
    "--drop": "52px",
  } as CSSProperties;
});

/**
 * Secret Santa's sidebar row, dressed up for its ten days: snow, a sweep of
 * light and a present whose lid pops. On the page itself only the snow stays.
 */
export function SantaNavLink({ active }: { active: boolean }) {
  return (
    <HoverLink
      href="/secret-santa"
      aria-current={active ? "page" : undefined}
      data-tip="Secret Santa"
      className={cn(
        styles.row,
        !active && styles.calling,
        "relative flex h-10 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-[9px] text-[15px] font-medium text-[#fff4e6] transition-[filter] hover:brightness-110 md:h-9 md:text-[14.5px]",
      )}
    >
      <span aria-hidden className="pointer-events-none absolute inset-0">
        {FLAKES.map((style, index) => (
          <span key={index} className={styles.flake} style={style} />
        ))}
        <span className={styles.sweep} />
      </span>
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="relative size-[18px] shrink-0 overflow-visible"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M12 12v9" />
        <g className={styles.lid}>
          <rect x="3" y="8" width="18" height="4" rx="1" />
          <path d="M12 8v4M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" />
        </g>
        <g className={styles.sparks} stroke="#ffd27a">
          <path d="M12 7V4M7 8 5 6M17 8l2-2" />
        </g>
      </svg>
      <span className={cn("relative flex-1", SIDEBAR_FADE)}>Secret Santa</span>
    </HoverLink>
  );
}
