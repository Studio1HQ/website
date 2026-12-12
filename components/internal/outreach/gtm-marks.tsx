import { Eye, Lightning } from "@/components/internal/icons";
import { fitLabel } from "@/lib/internal/gtm/fit";
import type { AgentSignal } from "@/lib/internal/gtm/signals";
import type { CompanyFit } from "@/lib/internal/inbound/schema";
import { cn } from "@/lib/utils";

/**
 * The agent's small marks on an Outreach company: how well it fits, that
 * it is watched, and why to talk to it now. One quiet colour each, words
 * as text only (the reasons and the signal came from outside).
 */

/** "Strong fit" as a small neutral tag; the reasons on hover. Nothing without a fit. */
export function FitTag({
  fit,
  className,
}: {
  fit: Pick<CompanyFit, "level" | "reasons"> | null | undefined;
  className?: string;
}) {
  if (!fit) return null;
  return (
    <span
      title={fit.reasons.join(". ") || undefined}
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--i-sunken)] px-2 py-0.5 text-[11.5px] leading-4 text-[var(--i-ink-2)] ring-1 ring-inset ring-[var(--i-line)]",
        className,
      )}
    >
      {fitLabel(fit.level)}
    </span>
  );
}

/** A small eye for a company on the agent's watch list. */
export function WatchedMark({
  watched,
  label = false,
  className,
}: {
  watched: boolean | undefined;
  /** Say "Watched" beside the eye (the eye alone has it for screen readers). */
  label?: boolean;
  className?: string;
}) {
  if (!watched) return null;
  return (
    <span
      title="On the agent's watch list"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-[12px] text-[var(--i-muted)]",
        className,
      )}
    >
      <Eye size={13} aria-hidden />
      <span className={label ? undefined : "sr-only"}>Watched</span>
    </span>
  );
}

/** The newest signal nobody dismissed, on one line: the reason to talk now. */
export function WhyNowLine({
  signal,
  className,
}: {
  signal: Pick<AgentSignal, "summary" | "strength"> | null | undefined;
  className?: string;
}) {
  if (!signal) return null;
  return (
    <span
      title={signal.summary}
      className={cn(
        "flex min-w-0 items-center gap-1 text-[12px] text-[var(--i-ink-2)]",
        className,
      )}
    >
      <Lightning
        size={12}
        aria-hidden
        weight={signal.strength === "strong" ? "fill" : "regular"}
        className="shrink-0 text-[var(--i-muted)]"
      />
      <span className="sr-only">Why now: </span>
      <span className="truncate">{signal.summary}</span>
    </span>
  );
}
