import type { CSSProperties, ReactNode } from "react";
import { DotArt } from "@/components/internal/santa/dot-art";
import styles from "@/components/internal/santa/santa.module.css";
import { cn } from "@/lib/utils";

/** Snow at fixed places, so the server and the browser draw the same. */
const FLAKES = Array.from({ length: 34 }, (_, index) => {
  const size = 1 + ((index * 7) % 4) / 2;
  const seconds = 11 + ((index * 5) % 12);
  return {
    left: `${(index * 37 + 4) % 100}%`,
    width: size,
    height: size,
    opacity: 0.2 + ((index * 3) % 5) / 10,
    animationDuration: `${seconds}s`,
    animationDelay: `-${(index * 1.7) % seconds}s`,
    "--drift": `${((index * 13) % 50) - 25}px`,
  } as CSSProperties;
});

/** The dark banner on top: Santa in dots, falling snow and what to do now. */
export function SantaBanner({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      className={cn(
        styles.night,
        "relative flex items-center gap-4 overflow-hidden rounded-2xl px-4 py-4 text-[#f7eee0] sm:gap-8 sm:px-8",
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {FLAKES.map((style, index) => (
          <span key={index} className={styles.flake} style={style} />
        ))}
      </div>
      <DotArt picture="santa" className="relative w-28 shrink-0 sm:w-48" />
      <div className="relative min-w-0">
        <h2 className="text-[20px] font-medium leading-tight tracking-[-0.02em] sm:text-[28px]">{title}</h2>
        <p className="mt-2 max-w-xl text-[13.5px] leading-relaxed opacity-75 sm:text-[14.5px]">{children}</p>
      </div>
    </section>
  );
}
