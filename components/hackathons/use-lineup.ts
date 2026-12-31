"use client";

import { useMemo, useSyncExternalStore } from "react";
import { LINEUP } from "@/data/hackathon-lineup";
import { countdown, splitLineup } from "@/lib/hackathon-lineup";

const MINUTE = 60_000;

/** What the built HTML shows until the visitor's own clock takes over. */
const BUILT_AS_OF = Date.parse("2026-12-30T00:00:00+05:30");

function everyMinute(onChange: () => void) {
  const id = window.setInterval(onChange, MINUTE);
  return () => window.clearInterval(id);
}

/**
 * The hackathons still to come and the ones that are over, as of today. The
 * page is prerendered, so `countdownTo` stays empty until it runs in the browser.
 */
export function useLineup() {
  const now = useSyncExternalStore(
    everyMinute,
    () => Math.floor(Date.now() / MINUTE) * MINUTE,
    () => null,
  );
  return useMemo(
    () => ({
      ...splitLineup(LINEUP, now ?? BUILT_AS_OF),
      countdownTo: (event: (typeof LINEUP)[number]) =>
        now === null ? null : countdown(event, now),
    }),
    [now],
  );
}
