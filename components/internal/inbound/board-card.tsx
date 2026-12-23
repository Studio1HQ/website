import Link from "@/components/internal/link";
import { SiteLogo } from "@/components/internal/site-logo";
import { Pill } from "@/components/internal/community/ui";
import { BoardStatus } from "@/components/internal/inbound/board-status";
import { FIT_TONES } from "@/components/internal/inbound/tones";
import { ageLabel } from "@/lib/internal/inbound/board";
import type { LeadCard } from "@/lib/internal/inbound/schema";
import { fitToShow, sourceLabel } from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

/** A lead's mark: its website's icon in the house style (Outreach's, but for Inbound people). */
export function LeadLogo({
  lead,
  size = 28,
}: {
  lead: LeadCard["org"];
  size?: number;
}) {
  return (
    <SiteLogo
      path={`/inbound/${lead.id}/logo`}
      name={lead.name}
      website={lead.website}
      size={size}
    />
  );
}

/**
 * A small neutral tag with the lead's fit: the worker's own (agent_fit)
 * when it has one, else the line the research wrote on why_fit (see
 * fitToShow). Nothing when neither says.
 */
export function FitTag({
  card,
  className,
}: {
  card: Pick<LeadCard, "fit"> & { org: Pick<LeadCard["org"], "why_fit"> };
  className?: string;
}) {
  const fit = fitToShow(card.fit, card.org.why_fit);
  if (!fit) return null;
  return (
    <span title={fit.reasons || undefined} className="inline-flex shrink-0">
      <Pill
        tone={FIT_TONES[fit.level]}
        className={cn("text-[11.5px] leading-4", className)}
      >
        {fit.label}
      </Pill>
    </span>
  );
}

/** The lead's contact, by name or else address; empty when there's none. */
export function contactOf(card: LeadCard) {
  return card.primaryContact
    ? card.primaryContact.name || card.primaryContact.email || ""
    : "";
}

/** "Call · 3 days ago". */
export function sourceAndAge(card: LeadCard, now: Date) {
  return [sourceLabel(card.org.source), ageLabel(card.org.created_at, now)]
    .filter(Boolean)
    .join(" · ");
}

/**
 * One lead on the board, the whole card a link to its page. Always in this
 * order: logo and name; one quiet line of how and when they came in and who
 * wrote; the fit, when the research gave one; then who has the ball.
 */
export function BoardCard({ card, now }: { card: LeadCard; now: Date }) {
  const quiet = [sourceAndAge(card, now), contactOf(card)]
    .filter(Boolean)
    .join(" · ");
  return (
    <Link
      href={`/inbound/${card.org.id}`}
      className="group block rounded-xl border border-[var(--i-line)] bg-[var(--i-panel)] p-2.5 shadow-[var(--i-shadow-sm)] outline-none transition-colors hover:border-[var(--i-line-strong)] focus-visible:ring-2 focus-visible:ring-[var(--i-ring)] dark:border-transparent dark:shadow-none dark:hover:border-[var(--i-line-strong)]"
    >
      <span className="flex min-w-0 items-center gap-2">
        <LeadLogo lead={card.org} size={20} />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium leading-5 group-hover:text-[var(--i-accent-text)]">
          {card.org.name}
        </span>
        {/* Stacked lanes (phones, tablets) are wide: the fit sits by the name. */}
        <FitTag card={card} className="lg:hidden" />
      </span>
      <span
        className="mt-1 block truncate text-[12px] leading-4 text-[var(--i-muted)]"
        title={quiet}
      >
        {quiet}
      </span>
      {/* Side by side, a lane is too narrow for the name and the fit on one
          line (six lanes leave a name a few letters), so it gets its own. */}
      <FitTag card={card} className="mt-1.5 hidden lg:inline-flex" />
      <BoardStatus card={card} className="mt-2" />
    </Link>
  );
}
