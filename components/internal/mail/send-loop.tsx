"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { sendCampaignStep as stepAction } from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";

const sendCampaignStep = guarded(stepAction);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type SendState = {
  running: boolean;
  /** Emails handed over so far in this run. */
  sent: number;
  /** Still to go after the last step, or null before the first answer. */
  remaining: number | null;
  skipped: number;
  done: boolean;
  error: string | null;
};

const IDLE: SendState = {
  running: false,
  sent: 0,
  remaining: null,
  skipped: 0,
  done: false,
  error: null,
};

/**
 * Drives sendCampaignStep until it says done. `sendAt` only goes with the
 * first step; after a stop, `run()` again resumes where it left off (and,
 * if the very first step never succeeded, still carries the schedule).
 */
export function useCampaignSend(id: string) {
  const router = useRouter();
  const [state, setState] = useState<SendState>(IDLE);
  const alive = useRef(true);
  const started = useRef(false);
  const busy = useRef(false);
  const pendingAt = useRef<string | undefined>(undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(
    async (sendAt?: string) => {
      if (busy.current) return;
      busy.current = true;
      if (sendAt !== undefined) pendingAt.current = sendAt;
      setState((current) => ({ ...current, running: true, error: null }));
      try {
        for (;;) {
          const at = started.current ? undefined : pendingAt.current;
          const step = await sendCampaignStep(id, at);
          if (!alive.current) return;
          if (!step.ok) {
            setState((current) => ({
              ...current,
              running: false,
              error: step.message,
            }));
            return;
          }
          started.current = true;
          setState((current) => ({
            running: !step.done,
            sent: current.sent + step.sent,
            remaining: step.remaining,
            // Each step reports the plan's whole count, not just its own.
            skipped: step.skipped,
            done: step.done,
            error: null,
          }));
          if (step.done) {
            router.refresh();
            return;
          }
          if (step.waitMs) await sleep(step.waitMs);
          if (!alive.current) return;
        }
      } finally {
        busy.current = false;
      }
    },
    [id, router],
  );

  return { state, run };
}

/** 0–1, or 0 before the first answer. */
export function sendFraction(state: SendState) {
  if (state.done) return 1;
  if (state.remaining === null) return 0;
  const total = state.sent + state.remaining;
  return total ? state.sent / total : 0;
}
