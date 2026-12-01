import "server-only";
import { redirect } from "next/navigation";
import { weekStart } from "@/lib/internal/clients/schema";
import { isMissingTable } from "@/lib/internal/community/data";
import { addDays, todayKey } from "@/lib/internal/community/schema";
import type { GtmLoad } from "@/lib/internal/gtm/drafts";
import { GTM_MIGRATION_HINT } from "@/lib/internal/gtm/drafts-shared";
import { proposalsSent } from "@/lib/internal/gtm/reports";
import {
  leadEvents,
  pipelineReview,
  type PipelineReview,
  type ReviewLead,
} from "@/lib/internal/gtm/review";
import {
  approvalCounts,
  loadOpenLeads,
  POSTS_TABLE,
} from "@/lib/internal/gtm/review-data";
import { heldMailCount } from "@/lib/internal/inbound/data";
import { latestDone, waitingItems } from "@/lib/internal/inbound/lead-page";
import { isInboundSource } from "@/lib/internal/inbound/rules";
import {
  INBOUND_SOURCES,
  PROSPECT_EVENT_KINDS,
} from "@/lib/internal/inbound/schema";
import {
  canSeeInbound,
  canSeeMoney,
  canSeeOutreach,
  homeFor,
  requireMember,
  type Staff,
} from "@/lib/internal/session";
import { inList, selectRows } from "@/lib/supabase-server";

/**
 * The GTM Overview: this week, what waits on you, fresh signals and the
 * pipeline review, on one screen. Each block is read only for people with
 * its area: the lead blocks with Inbound, the signals with Outreach, and
 * what waits for approval for the founders, so nobody's page holds what it
 * doesn't show. Signals are read here with their own small row type (the
 * Outreach pages have theirs). Every read of a GTM table fails soft: its
 * block says to run the migration and the rest of the page carries on.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Anyone with Inbound or Outreach (the founders have both); anyone else goes home. */
export async function requireGtm(): Promise<Staff> {
  const staff = await requireMember();
  if (!canSeeInbound(staff) && !canSeeOutreach(staff)) redirect(homeFor(staff));
  return staff;
}

/** Midnight IST at the start of an IST day, as an ISO time. */
function istMidnight(day: string) {
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

function failed<T>(what: string, message: string): GtmLoad<T> {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[gtm] reading ${what} failed: ${message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? GTM_MIGRATION_HINT
      : "Couldn't load this just now. Reload in a minute.",
  };
}

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

/* ------------------------------------------------------------ this week */

export type ThisWeek = {
  newLeads: { call: number; mail: number };
  proposals: number;
  won: number;
  lost: number;
};

/** New leads by how they came. */
export function countNewLeads(rows: readonly { source: string }[]) {
  return {
    call: rows.filter((row) => row.source === "inbound_call").length,
    mail: rows.filter((row) => row.source === "inbound_email").length,
  };
}

/** This week (from Monday, IST) for the leads: new ones, proposals out, won and lost. */
export async function loadThisWeek(
  now = new Date(),
): Promise<GtmLoad<ThisWeek>> {
  const monday = weekStart(todayKey(now));
  const since = istMidnight(monday);
  const sources = `in.(${INBOUND_SOURCES.join(",")})`;
  const [created, closed, proposals] = await Promise.all([
    selectRows<{ source: string }>(
      "outreach_orgs",
      new URLSearchParams({
        select: "source",
        source: sources,
        created_at: `gte.${since}`,
        limit: "1000",
      }),
    ),
    selectRows<{ stage: string }>(
      "outreach_orgs",
      new URLSearchParams({
        select: "stage",
        source: sources,
        stage: "in.(won,lost)",
        closed_on: `gte.${monday}`,
        limit: "1000",
      }),
    ),
    selectRows<{ org_id: string; status: string }>(
      "agent_events",
      new URLSearchParams({
        select: "org_id,status",
        kind: "eq.proposal_sent",
        status: "neq.cancelled",
        created_at: `gte.${since}`,
        limit: "1000",
      }),
    ),
  ]);
  if (!created.ok) return failed("this week's leads", created.message);
  if (!closed.ok) return failed("this week's closed leads", closed.message);
  if (!proposals.ok) return failed("this week's proposals", proposals.message);
  // Only leads' own events count (a prospect never has one, but by company, not by luck).
  const leadIds = await leadIdsAmong(proposals.rows.map((row) => row.org_id));
  if (!leadIds)
    return {
      ok: false,
      missing: false,
      message: "Couldn't load this just now. Reload in a minute.",
    };
  return {
    ok: true,
    value: {
      newLeads: countNewLeads(created.rows),
      proposals: proposalsSent(proposals.rows, (id) => leadIds.has(id)),
      won: closed.rows.filter((row) => row.stage === "won").length,
      lost: closed.rows.filter((row) => row.stage === "lost").length,
    },
  };
}

type OrgKindRow = {
  id: string;
  source: string;
  kind: string | null;
  client_id: string | null;
};

async function orgKinds(
  ids: readonly string[],
): Promise<Map<string, OrgKindRow> | null> {
  const found = new Map<string, OrgKindRow>();
  for (const part of chunks([...new Set(ids)], 100)) {
    const result = await selectRows<OrgKindRow>(
      "outreach_orgs",
      new URLSearchParams({
        select: "id,source,kind,client_id",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!result.ok) {
      failed("companies", result.message);
      return null;
    }
    for (const row of result.rows) found.set(row.id, row);
  }
  return found;
}

async function leadIdsAmong(
  ids: readonly string[],
): Promise<Set<string> | null> {
  if (!ids.length) return new Set();
  const kinds = await orgKinds(ids);
  if (!kinds) return null;
  return new Set(
    [...kinds.values()]
      .filter((org) => isInboundSource(org.source))
      .map((org) => org.id),
  );
}

/** A prospect, in the contract's words: a client prospect that came any way but inbound, not yet a client. */
export function isProspect(
  org: Pick<OrgKindRow, "source" | "kind" | "client_id">,
) {
  return (
    org.kind === "client" && !isInboundSource(org.source) && !org.client_id
  );
}

export type AgentNow = { running: number; queued: number; failed: number };

/** The agent's runs in the last 7 days, counting only companies of the areas asked for. */
export function countAgentRuns(
  events: readonly { org_id: string; status: string; kind: string }[],
  orgs: ReadonlyMap<string, Pick<OrgKindRow, "source" | "kind" | "client_id">>,
  scope: { leads: boolean; prospects: boolean },
): AgentNow {
  // A lead's runs are the lead kinds on a lead; a prospect's are its own
  // kinds on a prospect (a company that moved keeps neither side's runs
  // in the other's count).
  const prospectKinds = PROSPECT_EVENT_KINDS as readonly string[];
  const counted = events.filter((event) => {
    const org = orgs.get(event.org_id);
    if (!org) return false;
    return (
      (scope.leads &&
        isInboundSource(org.source) &&
        !prospectKinds.includes(event.kind)) ||
      (scope.prospects && isProspect(org) && prospectKinds.includes(event.kind))
    );
  });
  const count = (status: string) =>
    counted.filter((event) => event.status === status).length;
  return {
    running: count("running"),
    queued: count("queued"),
    failed: count("failed"),
  };
}

export async function loadAgentNow(
  scope: { leads: boolean; prospects: boolean },
  now = new Date(),
): Promise<AgentNow | null> {
  const events = await selectRows<{
    org_id: string;
    status: string;
    kind: string;
  }>(
    "agent_events",
    new URLSearchParams({
      select: "org_id,status,kind",
      status: "in.(queued,running,failed)",
      created_at: `gte.${new Date(now.getTime() - 7 * DAY_MS).toISOString()}`,
      limit: "2000",
    }),
  );
  if (!events.ok) {
    failed("agent activity", events.message);
    return null;
  }
  const orgs = await orgKinds(events.rows.map((event) => event.org_id));
  return orgs ? countAgentRuns(events.rows, orgs, scope) : null;
}

/* --------------------------------------------------------- waiting on you */

export type WaitingLead = {
  id: string;
  name: string;
  first: string;
  more: number;
  days: number;
};
export type DueFollowUp = { id: string; name: string; day: string };

/** Open leads whose newest finished run lists something for a founder, longest waiting first. */
export function leadsWaiting(
  leads: readonly ReviewLead[],
  now: Date,
): WaitingLead[] {
  const today = todayKey(now);
  return leads
    .flatMap((lead) => {
      const events = leadEvents(lead.events);
      const asks = waitingItems(events).filter((item) => item.trim());
      const done = latestDone(events);
      if (!asks.length || !done) return [];
      const at = Date.parse(done.finished_at ?? done.created_at);
      const days = Number.isNaN(at)
        ? 0
        : Math.max(
            0,
            Math.round(
              (Date.parse(`${today}T00:00:00Z`) -
                Date.parse(`${todayKey(new Date(at))}T00:00:00Z`)) /
                DAY_MS,
            ),
          );
      return [
        {
          id: lead.id,
          name: lead.name,
          first: asks[0],
          more: asks.length - 1,
          days,
        },
      ];
    })
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
}

/** Leads at Proposal with a follow-up date on or before this Sunday (IST), soonest first. */
export function followUpsDue(
  leads: readonly ReviewLead[],
  now: Date,
): DueFollowUp[] {
  const sunday = addDays(weekStart(todayKey(now)), 6);
  return leads
    .filter(
      (lead) =>
        lead.stage === "proposal" &&
        lead.follow_up_on &&
        lead.follow_up_on <= sunday,
    )
    .map((lead) => ({
      id: lead.id,
      name: lead.name,
      day: lead.follow_up_on as string,
    }))
    .sort((a, b) => a.day.localeCompare(b.day) || a.name.localeCompare(b.name));
}

/* --------------------------------------------------------- fresh signals */

export const SIGNAL_KIND_LABELS: Record<string, string> = {
  funding: "Funding",
  hiring: "Hiring",
  launch: "Launch",
  github: "GitHub",
  blog_quiet: "Blog gone quiet",
  other: "Other",
};

/** One signal as the Overview shows it (its own small type; Outreach has its own). */
export type FreshSignal = {
  id: string;
  created_at: string;
  org_id: string;
  company: string;
  kind: string;
  strong: boolean;
  summary: string;
  /** Only an https link, else null. */
  source_url: string | null;
};

function httpsOnly(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/** Strong first, then newest. */
export function orderSignals<
  T extends Pick<FreshSignal, "strong" | "created_at" | "id">,
>(signals: readonly T[]): T[] {
  return [...signals].sort(
    (a, b) =>
      Number(b.strong) - Number(a.strong) ||
      b.created_at.localeCompare(a.created_at) ||
      a.id.localeCompare(b.id),
  );
}

/** Signals from the last 7 days not put away, strong first. Call only for people with Outreach. */
export async function loadFreshSignals(
  now = new Date(),
  limit = 60,
): Promise<GtmLoad<FreshSignal[]>> {
  const rows = await selectRows<Record<string, unknown>>(
    "agent_signals",
    new URLSearchParams({
      select: "id,created_at,org_id,kind,strength,summary,source_url",
      created_at: `gte.${new Date(now.getTime() - 7 * DAY_MS).toISOString()}`,
      dismissed_at: "is.null",
      order: "created_at.desc,id.asc",
      limit: String(limit),
    }),
  );
  if (!rows.ok) return failed("signals", rows.message);
  const ids = [
    ...new Set(rows.rows.map((row) => String(row.org_id ?? ""))),
  ].filter(Boolean);
  const names = new Map<string, string>();
  for (const part of chunks(ids, 100)) {
    const orgs = await selectRows<{ id: string; name: string }>(
      "outreach_orgs",
      new URLSearchParams({
        select: "id,name",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!orgs.ok) return failed("signals' companies", orgs.message);
    for (const org of orgs.rows) names.set(org.id, org.name);
  }
  return {
    ok: true,
    value: orderSignals(
      rows.rows.flatMap((row) => {
        const orgId = String(row.org_id ?? "");
        if (!names.has(orgId)) return [];
        return [
          {
            id: String(row.id ?? ""),
            created_at: String(row.created_at ?? ""),
            org_id: orgId,
            company: names.get(orgId) || "Unnamed company",
            kind:
              typeof row.kind === "string" && row.kind in SIGNAL_KIND_LABELS
                ? row.kind
                : "other",
            strong: row.strength === "strong",
            summary: typeof row.summary === "string" ? row.summary : "",
            source_url: httpsOnly(row.source_url),
          },
        ];
      }),
    ),
  };
}

/* ------------------------------------------------------------ last post */

export type LastPost = { status: string; created_at: string; error: string };

/** The newest pipeline review post and what became of it; null when there is none or it can't be read. */
export async function loadLastPost(): Promise<LastPost | null> {
  const result = await selectRows<LastPost>(
    POSTS_TABLE,
    new URLSearchParams({
      select: "status,created_at,error",
      kind: "eq.pipeline_review",
      order: "created_at.desc",
      limit: "1",
    }),
  );
  if (!result.ok) {
    failed("posts", result.message);
    return null;
  }
  return result.rows[0] ?? null;
}

/* -------------------------------------------------------------- the page */

export type GtmOverview = {
  /** Lead blocks: null without Inbound. */
  leads: {
    week: GtmLoad<ThisWeek>;
    agent: AgentNow | null;
    /** Open leads and their events failed to load: the message to show. */
    error: string | null;
    waiting: WaitingLead[];
    followUps: DueFollowUp[];
    held: number;
    review: PipelineReview | null;
    lastPost: LastPost | null;
  } | null;
  /** The founders' approvals: null for anyone else. */
  approvals: {
    drafts: number | null;
    files: number | null;
    missing: boolean;
  } | null;
  /** Signals: null without Outreach. */
  signals: GtmLoad<FreshSignal[]> | null;
  /** Agent runs for prospects, for someone with Outreach and not Inbound. */
  agentProspects: AgentNow | null;
};

/** Everything on the Overview this person may see, read once. */
export async function loadGtmOverview(
  staff: Staff,
  now = new Date(),
): Promise<GtmOverview> {
  const inbound = canSeeInbound(staff);
  const outreach = canSeeOutreach(staff);
  const founder = canSeeMoney(staff);
  const [week, agent, open, held, lastPost, approvals, signals] =
    await Promise.all([
      inbound ? loadThisWeek(now) : null,
      loadAgentNow({ leads: inbound, prospects: outreach }, now),
      inbound ? loadOpenLeads() : null,
      inbound ? heldMailCount() : 0,
      inbound ? loadLastPost() : null,
      founder ? approvalCounts() : null,
      outreach ? loadFreshSignals(now) : null,
    ]);
  const leads = open?.ok ? open.value : [];
  return {
    leads:
      inbound && week
        ? {
            week,
            agent,
            error: open && !open.ok ? open.message : null,
            waiting: leadsWaiting(leads, now),
            followUps: followUpsDue(leads, now),
            held,
            review:
              open && open.ok
                ? pipelineReview({
                    leads,
                    drafts: approvals?.drafts ?? null,
                    files: approvals?.files ?? null,
                    now,
                  })
                : null,
            lastPost,
          }
        : null,
    approvals,
    signals,
    agentProspects: !inbound && outreach ? agent : null,
  };
}
