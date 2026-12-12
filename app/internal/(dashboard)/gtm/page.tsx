import type { Metadata } from "next";
import {
  ReviewCard,
  SignalsBlock,
  WaitingBlock,
  WeekTiles,
} from "@/components/internal/gtm/overview-blocks";
import { PageHeader } from "@/components/internal/ui";
import { loadGtmOverview, requireGtm } from "@/lib/internal/gtm/overview";
import { canSeeMoney } from "@/lib/internal/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "GTM" };

/**
 * GTM at a glance: this week as four tiles, then what waits on you beside
 * fresh signals, then the pipeline review. Each card is as tall as what it
 * holds, so a quiet week is a short page. People with Inbound see the lead
 * blocks, people with Outreach the signals, the founders both and what
 * waits for their approval. On a phone the cards stack.
 */
export default async function GtmOverviewPage() {
  const staff = await requireGtm();
  const founder = canSeeMoney(staff);
  const data = await loadGtmOverview(staff);
  const { leads, signals } = data;

  const cards = [
    leads ? (
      <WaitingBlock
        key="waiting"
        approvals={data.approvals}
        held={leads.held}
        waiting={leads.waiting}
        followUps={leads.followUps}
        error={leads.error}
      />
    ) : null,
    signals ? (
      <SignalsBlock
        key="signals"
        load={signals}
        // Someone with Outreach only sees the agent's prospect work here.
        {...(leads ? {} : { agent: data.agentProspects })}
      />
    ) : null,
  ].filter(Boolean);

  return (
    <>
      <PageHeader
        title="GTM"
        description={
          leads && signals
            ? "Leads and prospects at a glance: this week, what is waiting on you, and fresh signals."
            : leads
              ? "Leads at a glance: this week, what is waiting on you, and the pipeline review."
              : "Prospects at a glance: fresh signals from the companies you watch."
        }
      />
      <div className="flex min-w-0 flex-col gap-4">
        {leads ? <WeekTiles week={leads.week} agent={leads.agent} /> : null}
        {cards.length ? (
          <div
            className={cn(
              "grid gap-4",
              cards.length === 2 &&
                "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
            )}
          >
            {cards}
          </div>
        ) : null}
        {leads ? (
          <ReviewCard
            review={leads.review}
            founder={founder}
            lastPost={leads.lastPost}
          />
        ) : null}
      </div>
    </>
  );
}
