import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DraftsPanel } from "@/components/internal/gtm/drafts-panel";
import {
  ArrowLeft,
  ArrowSquareOut,
  MagnifyingGlass,
} from "@/components/internal/icons";
import { SiteLogo } from "@/components/internal/site-logo";
import { ConvertButton } from "@/components/internal/outreach/convert-button";
import { LeadMoreMenu } from "@/components/internal/inbound/lead-controls";
import {
  LeadFacts,
  LeadFiles,
  LeadNext,
  LeadProfile,
  LeadTimeline,
} from "@/components/internal/inbound/lead-panels";
import { Notice, buttonClass } from "@/components/internal/ui";
import { requireInbound } from "@/lib/internal/inbound/access";
import {
  agentSpend,
  followUpFacts,
  getInboundLead,
} from "@/lib/internal/inbound/data";
import {
  nextStep,
  pendingFollowUp,
  researchFiles,
  wasResearched,
} from "@/lib/internal/inbound/lead-page";
import { httpUrl } from "@/lib/internal/inbound/wording";
import { getClientById } from "@/lib/internal/outreach/client-link";
import { canSeeMoney, canSeeOutreach } from "@/lib/internal/session";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // The title is data too: check who's asking before reading the record.
  const [, { id }] = await Promise.all([requireInbound(), params]);
  const lead = await getInboundLead(id.toLowerCase());
  return { title: lead && lead !== "error" ? lead.org.name : "Inbound" };
}

/**
 * One lead, in the order a person needs it: what is waiting on them and the
 * one button for it, then the files the agent made and what it has done,
 * with the company's details beside them for reference. Every other action
 * this stage allows is in the More menu.
 */
export default async function InboundLeadPage({ params }: Props) {
  const [staff, { id }] = await Promise.all([requireInbound(), params]);
  const lead = await getInboundLead(id.toLowerCase());
  if (lead === "error")
    return (
      <Notice tone="warning">
        Couldn&apos;t load this lead. Reload in a minute.
      </Notice>
    );
  if (!lead) notFound();

  const { org, column, contacts, events, files } = lead;
  const isFounder = canSeeMoney(staff);
  const client = org.client_id ? await getClientById(org.client_id) : null;
  const website = httpUrl(org.website);
  const primary = contacts.find((contact) => contact.is_primary) ?? contacts[0];
  // The hand-off is Outreach's own action, unchanged: it needs both areas.
  const canConvert =
    org.stage === "won" &&
    !org.client_id &&
    staff.clients === "manager" &&
    canSeeOutreach(staff);
  const step = nextStep({ stage: org.stage, column, events, isFounder });
  // The follow-up date by the daily job's own rules: a reply (an event,
  // or mail tied to the lead) since it was set, or no proposal behind it,
  // means nothing will be drafted, so nothing is shown. Only read at
  // Proposal with a date set; if it can't be read, the date is shown.
  let followUpOn: string | null = null;
  if (org.stage === "proposal" && org.follow_up_on) {
    const facts = await followUpFacts(org.id);
    followUpOn = facts
      ? pendingFollowUp(org, [...events, ...facts.replies], facts.setAt)
      : org.follow_up_on;
  }
  const research = researchFiles(files);
  const hasResearch = research.documents.length > 0 || research.runs.length > 0;
  // Spend is the founders' only: nobody else's page reads it at all.
  const spend = isFounder ? await agentSpend({ orgId: org.id }) : null;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <header className="min-w-0">
        <Link
          href="/inbound"
          className="mb-1.5 inline-flex items-center gap-1 text-[13px] text-[var(--i-muted)] hover:text-[var(--i-ink)]"
        >
          <ArrowLeft size={13} /> Inbound
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 className="flex min-w-0 items-center gap-3 text-[22px] font-medium leading-tight tracking-[-0.02em] md:text-[26px]">
            <SiteLogo
              path={`/inbound/${org.id}/logo`}
              name={org.name}
              website={website}
              size={30}
            />
            <span className="min-w-0 truncate">{org.name}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {hasResearch ? (
              <Link
                href={`/inbound/${org.id}/research`}
                className={buttonClass("secondary", "sm")}
              >
                <MagnifyingGlass size={14} /> Research
              </Link>
            ) : null}
            {client ? (
              <Link
                href={`/clients/${client.slug}`}
                className={buttonClass("secondary", "sm")}
              >
                <ArrowSquareOut size={14} /> Open the client
              </Link>
            ) : canConvert ? (
              <ConvertButton id={org.id} name={org.name} />
            ) : null}
            <LeadMoreMenu
              orgId={org.id}
              stage={org.stage}
              isFounder={isFounder}
              researched={wasResearched(events)}
              except={step?.type === "ask" ? step.kind : null}
              followUpOn={followUpOn}
            />
          </div>
        </div>
        <LeadFacts org={org} column={column} contact={primary} />
      </header>

      {/* The page grows with what the agent wrote, so nothing is cut off;
          the company stays in view beside it on wide screens. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <LeadNext
            org={org}
            events={events}
            step={step}
            isFounder={isFounder}
            followUpOn={followUpOn}
          />
          <LeadFiles files={files} isFounder={isFounder} />
          <LeadTimeline
            org={org}
            events={events}
            isFounder={isFounder}
            retryElsewhere={step?.type === "retry" ? step.event.id : null}
            {...(spend
              ? { spent: spend.leadUsd, spentPartial: spend.leadPartial }
              : {})}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-6">
          {/* The agent's drafts for this lead: nothing at all when there
              are none (or before the GTM migration has run). */}
          <Suspense fallback={null}>
            <DraftsPanel
              orgId={org.id}
              canDecide={isFounder}
              contactEmail={primary?.email ?? null}
            />
          </Suspense>
          <LeadProfile org={org} />
        </div>
      </div>
    </div>
  );
}
