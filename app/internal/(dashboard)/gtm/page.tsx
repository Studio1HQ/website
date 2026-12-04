import type { Metadata } from "next";
import {
  ReviewCard,
  SignalsBlock,
  ThisWeekBlock,
  WaitingBlock,
} from "@/components/internal/gtm/overview-blocks";
import { PageHeader } from "@/components/internal/ui";
import { loadGtmOverview, requireGtm } from "@/lib/internal/gtm/overview";
import { canSeeMoney } from "@/lib/internal/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "GTM" };

/**
 * GTM at a glance, on one screen from lg: this week, what waits on you and
 * fresh signals side by side, one line per item, and the pipeline review
 * under them. People with Inbound see the lead blocks, people with
 * Outreach the signals, the founders both and what waits for their
 * approval. Short windows get a floor and the page scrolls instead; on a
 * phone the cards stack.
 */
export default async function GtmOverviewPage() {
  const staff = await requireGtm();
  const founder = canSeeMoney(staff);
  const data = await loadGtmOverview(staff);
  const { leads, signals } = data;

  const blocks = [
    leads ? (
      <ThisWeekBlock key="week" week={leads.week} agent={leads.agent} />
    ) : null,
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
      <div className="flex min-w-0 flex-col gap-4 lg:h-[clamp(30rem,calc(100dvh-11.5rem),54rem)]">
        <div
          className={cn(
            "grid min-h-0 gap-4 lg:flex-1 lg:grid-rows-[minmax(0,1fr)]",
            blocks.length === 3
              ? "md:grid-cols-2 lg:grid-cols-3"
              : blocks.length === 2
                ? "md:grid-cols-2"
                : null,
          )}
        >
          {blocks}
        </div>
        {leads ? (
          <ReviewCard
            review={leads.review}
            founder={founder}
            lastPost={leads.lastPost}
            className="shrink-0"
          />
        ) : null}
      </div>
    </>
  );
}
