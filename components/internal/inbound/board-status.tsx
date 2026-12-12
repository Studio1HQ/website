import {
  CircleNotch,
  Hourglass,
  WarningCircle,
} from "@/components/internal/icons";
import { whoHasTheBall, type BallTone } from "@/lib/internal/inbound/board";
import type { LeadCard } from "@/lib/internal/inbound/schema";
import { cn } from "@/lib/utils";

const TONE: Record<BallTone, string> = {
  // The one a person must act on: the orange accent is for this.
  you: "bg-[var(--i-accent-soft)] px-2 font-medium text-[var(--i-accent-text)]",
  failed: "bg-rose-500/10 px-2 text-rose-700 dark:text-rose-300",
  working: "text-[var(--i-ink-2)]",
  queued: "text-[var(--i-muted)]",
  quiet: "text-[var(--i-muted)]",
};

/** The two on a tint; the rest are plain words. */
const tinted = (tone: BallTone) => tone === "you" || tone === "failed";

function Mark({ tone }: { tone: BallTone }) {
  if (tone === "working")
    return (
      <CircleNotch
        size={13}
        aria-hidden
        className="shrink-0 motion-safe:animate-spin"
      />
    );
  if (tone === "queued")
    return <Hourglass size={13} aria-hidden className="shrink-0" />;
  if (tone === "failed")
    return <WarningCircle size={13} aria-hidden className="shrink-0" />;
  return (
    <span
      aria-hidden
      className={cn(
        "mx-[3.5px] size-1.5 shrink-0 rounded-full",
        tone === "you" ? "bg-[var(--i-accent)]" : "bg-[var(--i-faint)]",
      )}
    />
  );
}

/**
 * Who has the ball on a lead, as one line: the agent is working, waiting
 * for the agent, waiting on you, failed, or nothing to do. "Waiting on you"
 * and a failure sit on a tint; the rest are quiet words. A failure's reason
 * is cut to the line and shown whole on hover. The same on a card and in
 * the table; `inline` (the table) pulls a tint left so every row's words
 * start in one column.
 */
export function BoardStatus({
  card,
  inline = false,
  className,
}: {
  card: LeadCard;
  inline?: boolean;
  className?: string;
}) {
  const ball = whoHasTheBall(card.latest, card.org.stage);
  const words =
    ball.tone === "failed" && ball.detail
      ? `${ball.text}: ${ball.detail}`
      : ball.text;
  return (
    <span
      title={ball.detail || undefined}
      className={cn(
        "min-w-0 items-center gap-1.5 rounded-md py-1 text-[12px] leading-4",
        TONE[ball.tone],
        inline
          ? cn(
              "inline-flex",
              tinted(ball.tone)
                ? "-ml-2 max-w-[calc(100%+0.5rem)]"
                : "max-w-full",
            )
          : "flex",
        className,
      )}
    >
      <Mark tone={ball.tone} />
      <span className="min-w-0 truncate">{words}</span>
    </span>
  );
}
