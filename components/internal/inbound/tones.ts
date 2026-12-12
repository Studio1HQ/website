import type { Tone } from "@/lib/internal/community/schema";
import type { BoardColumn, FitLevel } from "@/lib/internal/inbound/schema";

/**
 * Inbound's colours, so a lead's stage and fit read at a glance. They use
 * the community pills' tones, which carry their own dark-mode shades.
 */
export const STAGE_TONES: Record<BoardColumn, Tone> = {
  new: "orange",
  brief_ready: "sky",
  call_done: "violet",
  proposal: "amber",
  won: "emerald",
  lost: "rose",
};

export const FIT_TONES: Record<FitLevel, Tone> = {
  strong: "emerald",
  good: "sky",
  weak: "amber",
  unclear: "stone",
};
