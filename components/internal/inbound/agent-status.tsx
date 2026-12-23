import Link from "@/components/internal/link";
import { CircleNotch } from "@/components/internal/icons";
import { shortError } from "@/lib/internal/inbound/wording";
import type { LeadCard } from "@/lib/internal/inbound/schema";
import { cn } from "@/lib/utils";

const Dot = () => (
  <span aria-hidden className="text-[var(--i-faint)]">
    ·
  </span>
);

/**
 * The agent at a glance, at the end of the board's toolbar: working or
 * idle, how much waits in its queue, and the last lead it failed on (a link
 * to that lead, with what went wrong on hover). One quiet line.
 */
export function AgentStatus({
  activity,
  failure,
  className,
}: {
  /** Null when the counts couldn't be read. */
  activity: { queued: number; running: number; failed: number } | null;
  failure: LeadCard | null;
  className?: string;
}) {
  const running = activity ? activity.running > 0 : false;
  const reason = failure?.latest?.error
    ? shortError(failure.latest.error, 200)
    : "";
  return (
    <p
      className={cn(
        "flex min-w-0 items-center gap-x-1.5 whitespace-nowrap text-[12.5px] text-[var(--i-muted)]",
        className,
      )}
    >
      <span className="inline-flex shrink-0 items-center gap-1.5">
        {running ? (
          <CircleNotch
            size={13}
            aria-hidden
            className="text-[var(--i-ink-2)] motion-safe:animate-spin"
          />
        ) : (
          <span
            aria-hidden
            className="mx-[3.5px] size-1.5 rounded-full bg-[var(--i-faint)]"
          />
        )}
        <span className={running ? "text-[var(--i-ink-2)]" : undefined}>
          {activity === null
            ? "Agent status unavailable"
            : running
              ? "Agent is working"
              : "Agent is idle"}
        </span>
      </span>
      {activity ? (
        <>
          <Dot />
          <span className="shrink-0">
            {activity.queued === 0
              ? "Nothing in the queue"
              : `${activity.queued} in the queue`}
          </span>
        </>
      ) : null}
      {failure ? (
        <>
          <Dot />
          <span className="min-w-0 truncate">
            Last failure:{" "}
            <Link
              href={`/inbound/${failure.org.id}`}
              title={reason || undefined}
              className="text-rose-700 hover:underline dark:text-rose-300"
            >
              {failure.org.name}
            </Link>
          </span>
        </>
      ) : null}
    </p>
  );
}
