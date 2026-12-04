import type { ReactNode } from "react";
import { formatDate, relativeDate } from "@/components/internal/ui";
import { mailLabel } from "@/lib/internal/inbound/wording";
import type { ReviewMail } from "@/lib/internal/inbound/review";
import { cn } from "@/lib/utils";

/** How the sorter came to its label, in words: "55% sure", "Set by a rule", or "". */
function howSure(mail: ReviewMail) {
  if (mail.decided_by === "rules") return "Set by a rule";
  if (mail.confidence === null) return "";
  return `${Math.round(Math.min(1, Math.max(0, mail.confidence)) * 100)}% sure`;
}

/**
 * One mail on the Review page: who sent it and when, the subject and the
 * start of the mail, then the sorter's label and reason in a quiet box of
 * their own (so the stranger's words and ours never run together), then
 * the buttons. `compact` (the skipped list) clamps the text sooner and puts
 * the button beside the sorter's box.
 *
 * Everything from the mail was written by a stranger, so it goes out as
 * plain text (React escapes it): never HTML, never a link.
 */
export function ReviewMailItem({
  mail,
  actions,
  compact = false,
  busy = false,
}: {
  mail: ReviewMail;
  actions?: ReactNode;
  compact?: boolean;
  /** A decision on it is on its way. */
  busy?: boolean;
}) {
  const name = mail.from_name.trim();
  const showAddress =
    Boolean(name) && name.toLowerCase() !== mail.from_address.toLowerCase();
  const sure = howSure(mail);

  // In the compact row the box keeps at least 15rem, so on a narrow card the
  // button drops under it instead of squeezing it.
  const verdict = (
    <div
      className={cn(
        "min-w-0 flex-1 rounded-lg bg-[var(--i-sunken)] px-3 py-2 ring-1 ring-inset ring-[var(--i-line)]",
        compact && "min-w-[15rem]",
      )}
    >
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--i-muted)]">
        <span>Sorter</span>
        <span className="inline-flex max-w-full items-center truncate rounded-md bg-[var(--i-panel)] px-1.5 py-0.5 font-medium text-[var(--i-ink)] ring-1 ring-inset ring-[var(--i-line)] dark:bg-white/[0.06]">
          {mailLabel(mail.label)}
        </span>
        {sure ? <span className="tabular-nums">{sure}</span> : null}
      </p>
      {mail.reason ? (
        <p className="mt-1 break-words text-[12.5px] leading-snug text-[var(--i-ink-2)]">
          {mail.reason}
        </p>
      ) : null}
      {mail.correction === "not_lead" ? (
        <p className="mt-1 text-[12px] text-[var(--i-muted)]">
          A person said this is not a lead.
        </p>
      ) : null}
    </div>
  );

  return (
    <li
      aria-busy={busy || undefined}
      className={cn(
        "px-5 transition-opacity",
        compact ? "py-3.5" : "py-4",
        busy && "opacity-60",
      )}
    >
      <div className="flex items-baseline gap-3">
        <p className="min-w-0 flex-1 truncate text-[13px]">
          <span className="font-medium text-[var(--i-ink)]">
            {name || mail.from_address}
          </span>
          {showAddress ? (
            <span className="ml-1.5 text-[12.5px] text-[var(--i-muted)]">
              {mail.from_address}
            </span>
          ) : null}
        </p>
        <time
          dateTime={mail.received_at}
          title={formatDate(mail.received_at)}
          className="shrink-0 text-[12px] tabular-nums text-[var(--i-faint)]"
        >
          {relativeDate(mail.received_at)}
        </time>
      </div>
      <p className="mt-1 break-words text-[14px] font-medium leading-snug">
        {mail.subject || (
          <span className="font-normal text-[var(--i-muted)]">No subject</span>
        )}
      </p>
      {mail.excerpt ? (
        <p
          className={cn(
            "mt-1 whitespace-pre-line break-words text-[13px] leading-relaxed text-[var(--i-ink-2)]",
            compact ? "line-clamp-2" : "line-clamp-3",
          )}
        >
          {mail.excerpt}
        </p>
      ) : null}
      {compact ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {verdict}
          {actions}
        </div>
      ) : (
        <>
          <div className="mt-2.5 flex">{verdict}</div>
          {actions ? <div className="mt-3">{actions}</div> : null}
        </>
      )}
    </li>
  );
}
