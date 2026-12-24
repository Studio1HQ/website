"use client";

import { useEffect, useRef, useState } from "react";
import { Music, Pause } from "lucide-react";
import { playMusic } from "@/components/internal/santa/music";
import { cn } from "@/lib/utils";

/** Remembers that someone turned the music off, so it stays off for them. */
const OFF_KEY = "santa-music-off";

function turnedOff() {
  try {
    return window.localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
}

function remember(off: boolean) {
  try {
    if (off) window.localStorage.setItem(OFF_KEY, "1");
    else window.localStorage.removeItem(OFF_KEY);
  } catch {
    // Private windows: it just isn't remembered.
  }
}

/**
 * Turns the music on and off: in the page's top-right corner, left of reload
 * and the bell (app/internal/(dashboard)/layout.tsx); on phones, beside the
 * title. The music plays as soon as the page opens, unless this person has
 * turned it off before, and stops on leaving the page. The button shows
 * whether there's sound: a browser that holds it back until the first click
 * shows it as off until then.
 */
export function MusicButton() {
  const [playing, setPlaying] = useState(false);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!turnedOff()) stop.current = playMusic(setPlaying, "[data-santa-music]");
    return () => {
      stop.current?.();
      stop.current = null;
    };
  }, []);
  const Icon = playing ? Pause : Music;
  const label = playing ? "Stop music" : "Play music";
  return (
    <button
      type="button"
      data-santa-music
      aria-label={label}
      title={label}
      onClick={() => {
        stop.current?.();
        // Started from the click itself, which every browser allows.
        stop.current = playing ? null : playMusic(setPlaying, "[data-santa-music]");
        if (playing) setPlaying(false);
        remember(playing);
      }}
      className={cn(
        "flex size-9 items-center justify-center rounded-full shadow-[var(--i-shadow-sm)] ring-1 transition-colors md:absolute md:right-[104px] md:top-4 md:z-40",
        playing
          ? "bg-[#a3211f] text-white ring-[#a3211f] hover:bg-[#8a1b1a]"
          : "bg-[var(--i-panel)] text-[var(--i-muted)] ring-[var(--i-line)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]",
      )}
    >
      <Icon size={16} aria-hidden />
    </button>
  );
}
