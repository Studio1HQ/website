import "server-only";
import { isMissingTable } from "@/lib/internal/community/data";
import type { GtmLoad } from "@/lib/internal/gtm/drafts";
import { GTM_MIGRATION_HINT } from "@/lib/internal/gtm/drafts-shared";
import { isProspect } from "@/lib/internal/gtm/overview";
import {
  closedLeads,
  draftDecisions,
  proposalsSent,
  leadsBySource,
  monthWindow,
  researchMedian,
  signalsByKind,
  spendSummary,
  stagesReached,
  type ClosedLead,
  type SpendSummary,
} from "@/lib/internal/gtm/reports";
import { isInboundSource } from "@/lib/internal/inbound/rules";
import {
  INBOUND_SOURCES,
  INBOUND_MIGRATION_HINT,
} from "@/lib/internal/inbound/schema";
import type { StageCount, UsageRow } from "@/lib/internal/inbound/stats-math";
import { canSeeMoney, type Staff } from "@/lib/internal/session";
import { inList, selectRows } from "@/lib/supabase-server";

/**
 * The Reports page's reads, for one month (IST). The founders only: every
 * function here takes the signed-in person and reads nothing for anyone
 * else, on top of the page's own check, so nobody else's page holds the
 * numbers. Each part is read on its own and fails on its own: a missing
 * GTM table shows its hint in that card, the rest of the page carries on.
 * No deal values, no mail text.
 */

const SOURCES = `in.(${INBOUND_SOURCES.join(",")})`;
const PAGE = 1000;

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

function failed<T>(
  what: string,
  message: string,
  hint = GTM_MIGRATION_HINT,
): GtmLoad<T> {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[gtm] reading ${what} failed: ${message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? hint
      : "Couldn't load this just now. Reload in a minute.",
  };
}

/** Rows between two moments on `column`, with the filters given. */
function within(
  column: string,
  since: string,
  until: string,
  filters: Record<string, string>,
) {
  const query = new URLSearchParams(filters);
  query.append(column, `gte.${since}`);
  query.append(column, `lt.${until}`);
  return query;
}

/** Every row of a query, a page at a time by id, up to 20 pages; `truncated` past that. */
async function allRows<T extends { id: string }>(
  table: string,
  query: URLSearchParams,
) {
  const rows: T[] = [];
  let after = "";
  for (let page = 0; page < 20; page += 1) {
    const paged = new URLSearchParams(query);
    paged.set("order", "id.asc");
    paged.set("limit", String(PAGE));
    if (after) paged.set("id", `gt.${after}`);
    const result = await selectRows<T>(table, paged);
    if (!result.ok) return result;
    rows.push(...result.rows);
    if (result.rows.length < PAGE)
      return { ok: true as const, rows, truncated: false };
    after = result.rows[result.rows.length - 1].id;
  }
  return { ok: true as const, rows, truncated: true };
}

/* ------------------------------------------------------------------ leads */

export type LeadReport = {
  bySource: { call: number; mail: number; total: number };
  stages: StageCount[];
  research: { medianMs: number | null; timed: number };
  closed: ClosedLead[];
  proposals: number;
};

async function loadLeadReport(month: string): Promise<GtmLoad<LeadReport>> {
  const { from, to, since, until } = monthWindow(month);
  const [arrived, closed, proposals] = await Promise.all([
    selectRows<{
      id: string;
      source: string;
      stage: string;
      created_at: string;
    }>(
      "outreach_orgs",
      within("created_at", since, until, {
        select: "id,source,stage,created_at",
        source: SOURCES,
        limit: "5000",
      }),
    ),
    selectRows<{
      id: string;
      name: string;
      stage: string;
      closed_on: string | null;
      lost_reason: string | null;
    }>(
      "outreach_orgs",
      (() => {
        const query = new URLSearchParams({
          select: "id,name,stage,closed_on,lost_reason",
          source: SOURCES,
          stage: "in.(won,lost)",
          limit: "1000",
        });
        query.append("closed_on", `gte.${from}`);
        query.append("closed_on", `lte.${to}`);
        return query;
      })(),
    ),
    selectRows<{ org_id: string; status: string }>(
      "agent_events",
      within("created_at", since, until, {
        select: "org_id,status",
        kind: "eq.proposal_sent",
        status: "neq.cancelled",
        limit: "5000",
      }),
    ),
  ]);
  if (!arrived.ok)
    return failed("the month's leads", arrived.message, INBOUND_MIGRATION_HINT);
  if (!closed.ok)
    return failed(
      "the month's closed leads",
      closed.message,
      INBOUND_MIGRATION_HINT,
    );
  if (!proposals.ok)
    return failed(
      "the month's proposals",
      proposals.message,
      INBOUND_MIGRATION_HINT,
    );

  // The first finished research of the month's new leads, and the won and
  // lost runs of its closed ones: each read by those leads' ids.
  const research: { org_id: string; finished_at: string | null }[] = [];
  for (const part of chunks(
    arrived.rows.map((lead) => lead.id),
    100,
  )) {
    const result = await selectRows<{
      org_id: string;
      finished_at: string | null;
    }>(
      "agent_events",
      new URLSearchParams({
        select: "org_id,finished_at",
        kind: "eq.lead_created",
        status: "eq.done",
        org_id: inList(part),
        limit: "5000",
      }),
    );
    if (!result.ok)
      return failed("research times", result.message, INBOUND_MIGRATION_HINT);
    research.push(...result.rows);
  }
  const closing: {
    org_id: string;
    kind: string;
    status: string;
    created_at: string;
    report: string | null;
    payload: unknown;
  }[] = [];
  for (const part of chunks(
    closed.rows.map((lead) => lead.id),
    100,
  )) {
    const result = await selectRows<(typeof closing)[number]>(
      "agent_events",
      new URLSearchParams({
        select: "org_id,kind,status,created_at,report,payload",
        kind: "in.(won,lost)",
        org_id: inList(part),
        order: "created_at.desc",
        limit: "1000",
      }),
    );
    if (!result.ok)
      return failed("why leads closed", result.message, INBOUND_MIGRATION_HINT);
    closing.push(...result.rows);
  }
  // Proposals: leads' own events only, by company.
  const proposalOrgs = [...new Set(proposals.rows.map((row) => row.org_id))];
  const leadIds = new Set<string>();
  for (const part of chunks(proposalOrgs, 100)) {
    const result = await selectRows<{ id: string; source: string }>(
      "outreach_orgs",
      new URLSearchParams({
        select: "id,source",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!result.ok)
      return failed(
        "the month's proposals",
        result.message,
        INBOUND_MIGRATION_HINT,
      );
    for (const org of result.rows)
      if (isInboundSource(org.source)) leadIds.add(org.id);
  }

  return {
    ok: true,
    value: {
      bySource: leadsBySource(arrived.rows),
      stages: stagesReached(arrived.rows.map((lead) => lead.stage)),
      research: researchMedian(arrived.rows, research),
      closed: closedLeads(closed.rows, closing),
      proposals: proposalsSent(proposals.rows, (id) => leadIds.has(id)),
    },
  };
}

/* ------------------------------------------------------------------ spend */

async function loadSpend(month: string): Promise<SpendSummary | null> {
  const { since, until } = monthWindow(month);
  const usage = await allRows<UsageRow & { id: string; org_id: string | null }>(
    "agent_usage",
    within("created_at", since, until, {
      select: "id,org_id,source,provider,calls,usd",
    }),
  );
  if (!usage.ok) {
    if (isMissingTable(usage.message)) return spendSummary([], new Map());
    console.error(`[gtm] reading the month's spend failed: ${usage.message}`);
    return null;
  }
  const companies = new Map<string, { name: string; lead: boolean }>();
  const ids = [
    ...new Set(
      usage.rows
        .map((row) => row.org_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  for (const part of chunks(ids, 100)) {
    const result = await selectRows<{
      id: string;
      name: string;
      source: string;
      kind: string | null;
      client_id: string | null;
    }>(
      "outreach_orgs",
      new URLSearchParams({
        select: "id,name,source,kind,client_id",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!result.ok) {
      console.error(
        `[gtm] reading the spend's companies failed: ${result.message}`,
      );
      return null;
    }
    for (const org of result.rows) {
      if (isInboundSource(org.source))
        companies.set(org.id, { name: org.name, lead: true });
      else if (isProspect(org))
        companies.set(org.id, { name: org.name, lead: false });
    }
  }
  return spendSummary(usage.rows, companies, usage.truncated);
}

/* -------------------------------------------------------------- prospects */

export type ProspectReport = {
  /** Companies on the watch list now; null when it can't be read. */
  watched: GtmLoad<number>;
  signals: GtmLoad<{ kind: string; label: string; count: number }[]>;
  kits: GtmLoad<number>;
  drafts: GtmLoad<{ approved: number; dropped: number }>;
};

async function loadProspectReport(month: string): Promise<ProspectReport> {
  const { since, until } = monthWindow(month);
  const [watched, signals, kits, drafts] = await Promise.all([
    selectRows(
      "outreach_orgs",
      new URLSearchParams({ select: "id", watch: "is.true", limit: "1" }),
      { count: true },
    ),
    selectRows<{ kind: string }>(
      "agent_signals",
      within("created_at", since, until, { select: "kind", limit: "5000" }),
    ),
    selectRows(
      "agent_events",
      within("created_at", since, until, {
        select: "id",
        kind: "eq.prospect_kit",
        status: "eq.done",
        limit: "1",
      }),
      { count: true },
    ),
    selectRows<{ org_id: string; status: string }>(
      "agent_drafts",
      within("decided_at", since, until, {
        select: "org_id,status",
        status: "in.(approved,dropped)",
        limit: "5000",
      }),
    ),
  ]);

  let draftLoad: ProspectReport["drafts"];
  if (!drafts.ok) draftLoad = failed("decided drafts", drafts.message);
  else {
    // A prospect's drafts only: the companies are read to tell.
    const prospects = new Set<string>();
    let problem: string | null = null;
    for (const part of chunks(
      [...new Set(drafts.rows.map((row) => row.org_id))],
      100,
    )) {
      const result = await selectRows<{
        id: string;
        source: string;
        kind: string | null;
        client_id: string | null;
      }>(
        "outreach_orgs",
        new URLSearchParams({
          select: "id,source,kind,client_id",
          id: inList(part),
          limit: "1000",
        }),
      );
      if (!result.ok) {
        problem = result.message;
        break;
      }
      for (const org of result.rows) if (isProspect(org)) prospects.add(org.id);
    }
    draftLoad = problem
      ? failed("decided drafts' companies", problem)
      : {
          ok: true,
          value: draftDecisions(
            drafts.rows.filter((row) => prospects.has(row.org_id)),
          ),
        };
  }

  return {
    watched: watched.ok
      ? { ok: true, value: watched.total ?? watched.rows.length }
      : failed("the watch list", watched.message),
    signals: signals.ok
      ? { ok: true, value: signalsByKind(signals.rows) }
      : failed("signals", signals.message),
    kits: kits.ok
      ? { ok: true, value: kits.total ?? kits.rows.length }
      : failed("prospect kits", kits.message),
    drafts: draftLoad,
  };
}

/* -------------------------------------------------------------- the page */

export type GtmReport = {
  month: string;
  leads: GtmLoad<LeadReport>;
  /** Null when it couldn't be read. */
  spend: SpendSummary | null;
  prospects: ProspectReport;
};

/** One month's report; null for anyone but the founders. */
export async function loadGtmReport(
  staff: Staff,
  month: string,
): Promise<GtmReport | null> {
  if (!canSeeMoney(staff)) return null;
  const [leads, spend, prospects] = await Promise.all([
    loadLeadReport(month),
    loadSpend(month),
    loadProspectReport(month),
  ]);
  return { month, leads, spend, prospects };
}
