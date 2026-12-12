import type { Metadata } from "next";
import { Card, CardTitle, Notice, PageHeader } from "@/components/internal/ui";
import { ReviewHeldList } from "@/components/internal/inbound/review-held-list";
import { requireInbound } from "@/lib/internal/inbound/access";
import {
  listHeldForReview,
  listSkippedMail,
} from "@/lib/internal/inbound/review";
import { MAIL_KEEP_DAYS } from "@/lib/internal/inbound/rules";
import { INBOUND_MIGRATION_HINT } from "@/lib/internal/inbound/schema";

export const metadata: Metadata = { title: "Review mail" };

/**
 * Mail the sorter wasn't sure about, and the mail it skipped. From lg the
 * two cards fill the screen's height and each list scrolls inside its card;
 * "Waiting for you" is the wider one, because it needs a person. All of the
 * text is from strangers and is shown as plain text.
 */
export default async function InboundReviewPage() {
  await requireInbound();
  const [held, skipped] = await Promise.all([
    listHeldForReview(),
    listSkippedMail(),
  ]);

  const header = (
    <PageHeader
      title="Review mail"
      description="Mail to the leads mailbox that the sorter was not sure about, and what it skipped."
    />
  );
  const problem = [held, skipped].find((load) => !load.ok);
  if (problem && !problem.ok) {
    return (
      <>
        {header}
        <Notice tone="error">
          {problem.missing ? INBOUND_MIGRATION_HINT : problem.message}
        </Notice>
      </>
    );
  }
  if (!held.ok || !skipped.ok) return null;
  const waiting = held.value.length;

  return (
    <>
      {header}
      <div className="grid gap-4 lg:h-[clamp(28rem,calc(100dvh-11.5rem),56rem)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardTitle
            action={
              waiting ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--i-accent)] px-1.5 text-[11.5px] font-semibold tabular-nums text-white">
                  {waiting}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : (
                <span className="text-[12.5px] tabular-nums text-[var(--i-muted)]">
                  0
                </span>
              )
            }
          >
            Waiting for you
          </CardTitle>
          <p className="px-5 pb-3 text-[12.5px] text-[var(--i-muted)]">
            The sorter wasn&rsquo;t sure about these. Is each one a lead?
          </p>
          <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--i-line)]">
            <ReviewHeldList mail={held.value} keepDays={MAIL_KEEP_DAYS} />
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardTitle
            action={
              <span className="text-[12.5px] tabular-nums text-[var(--i-muted)]">
                {skipped.value.length}
              </span>
            }
          >
            Skipped
          </CardTitle>
          <p className="px-5 pb-3 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            Sorted in the last {MAIL_KEEP_DAYS} days and not made into a lead.
            If one was wrong, add it to the board from here. Mail is deleted
            after {MAIL_KEEP_DAYS} days.
          </p>
          <div className="max-h-[28rem] min-h-0 flex-1 overflow-y-auto border-t border-[var(--i-line)] lg:max-h-none">
            <ReviewHeldList
              mail={skipped.value}
              skipped
              keepDays={MAIL_KEEP_DAYS}
            />
          </div>
        </Card>
      </div>
    </>
  );
}
