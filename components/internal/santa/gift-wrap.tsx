"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { DotArt } from "@/components/internal/santa/dot-art";
import styles from "@/components/internal/santa/santa.module.css";
import { cn } from "@/lib/utils";

const never = () => () => {};

function read(key: string) {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

/** A present to click open the first time, which this browser remembers. */
export function GiftWrap({ id, children }: { id: string; children: ReactNode }) {
  const key = `s1-santa-opened-${id}`;
  // Wrapped on the server and first paint, so a name never flashes by.
  const before = useSyncExternalStore(never, () => read(key), () => false);
  const [state, setState] = useState<"wrapped" | "opening" | "open">("wrapped");

  if (state === "open" || (before && state === "wrapped"))
    return <div className={cn("space-y-4", state === "open" && styles.reveal)}>{children}</div>;

  const open = () => {
    if (state !== "wrapped") return;
    setState("opening");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(
      () => {
        try {
          localStorage.setItem(key, "1");
        } catch {
          // Private window: it's simply wrapped again next time.
        }
        setState("open");
      },
      still ? 0 : 750,
    );
  };

  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        styles.night,
        "flex w-full flex-col items-center rounded-2xl px-6 pb-9 pt-5 text-center text-[#f7eee0]",
      )}
    >
      <DotArt picture="present" scatter={state === "opening"} className="w-52" />
      <span className="mt-2 text-[17px] font-medium">Open it to see who you got</span>
      <span className="mt-1 text-[13px] opacity-70">Make sure nobody&apos;s looking</span>
    </button>
  );
}
