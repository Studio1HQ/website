"use client";

import { useSyncExternalStore } from "react";
import { isInSeason } from "@/lib/season";

/** Re-check once a minute, so an open tab drops the item when its season ends. */
function everyMinute(onChange: () => void) {
  const id = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(id);
}

/**
 * Whether a seasonal item should show. Pages are prerendered, so the first
 * render always says yes (matching the built HTML) and the date decides after.
 */
export function useInSeason(item: { endsAt: string }) {
  return useSyncExternalStore(
    everyMinute,
    () => isInSeason(item),
    () => true,
  );
}
