import { lastDay, monthLabel, shiftMonth } from "@/lib/internal/clients/schema";
import { INBOUND_STAGES } from "@/lib/internal/inbound/schema";
import {
  firstLeadTimes,
  median,
  stageCounts,
  sumKnownUsd,
  type StageCount,
  type UsageRow,
} from "@/lib/internal/inbound/stats-math";
import { oneLineText } from "@/lib/internal/inbound/rules";

/**
 * The arithmetic behind the GTM Reports page (founders only): one month in
 * IST at a time. Pure, so it is tested beside it (reports.test.ts); the
 * reads are in reports-data.ts. No deal values: Inbound never reads them.
 */

/* ----------------------------------------------------------------- months */

export type ReportMonth = { key: string; label: string };

/** This month and the eleven before it (IST), newest first, for the dropdown. */
export function reportMonths(today: string, count = 12): ReportMonth[] {
  const current = today.slice(0, 7);
  return Array.from({ length: count }, (_, index) => {
    const key = shiftMonth(current, -index);
    return { key, label: monthLabel(key) };
  });
}

/** The month asked for when it is one of the dropdown's, else this month. */
export function pickReportMonth(value: unknown, today: string): string {
  const months = reportMonths(today);
  return months.find((month) => month.key === value)?.key ?? months[0].key;
}

/**
 * A month's bounds: its first and last day ("YYYY-MM-DD"), and the moments
 * it starts and the next one starts (midnight IST), as ISO times for filters.
 */
export function monthWindow(month: string): {
  from: string;
  to: string;
  since: string;
  until: string;
} {
  const istStart = (day: string) =>
    new Date(`${day}T00:00:00+05:30`).toISOString();
  return {
    from: `${month}-01`,
    to: lastDay(month),
    since: istStart(`${month}-01`),
    until: istStart(`${shiftMonth(month, 1)}-01`),
  };
}

/* ------------------------------------------------------------------ leads */

/** New leads by how they came. */
export function leadsBySource(leads: readonly { source: string }[]) {
  const call = leads.filter((lead) => lead.source === "inbound_call").length;
  const mail = leads.filter((lead) => lead.source === "inbound_email").length;
  return { call, mail, total: call + mail };
}

/**
 * Proposals sent in a period: how many leads had one, not how many
 * "Proposal sent" events there were. A run that failed and was tried again
 * is two events for one proposal, and so is a second "Proposal sent" for
 * the same lead. A cancelled one doesn't count; `isLead` keeps only the
 * leads' own events, by company. The one count for the Overview, the
 * Reports page and the monthly report.
 */
export function proposalsSent(
  events: readonly { org_id: string | null; status?: string | null }[],
  isLead: (orgId: string) => boolean = () => true,
): number {
  const leads = new Set<string>();
  for (const event of events)
    if (event.org_id && event.status !== "cancelled" && isLead(event.org_id))
      leads.add(event.org_id);
  return leads.size;
}

/** Of the month's new leads, how many are at each stage and how many got that far. */
export function stagesReached(stages: readonly string[]): StageCount[] {
  return stageCounts(stages, INBOUND_STAGES);
}

/** The middle time from a lead arriving to its first finished research, and how many leads it is over. */
export function researchMedian(
  leads: readonly { id: string; created_at: string }[],
  research: readonly { org_id: string; finished_at: string | null }[],
): { medianMs: number | null; timed: number } {
  const times = firstLeadTimes(leads, research);
  return { medianMs: median(times), timed: times.length };
}

/* ------------------------------------------------------------ why it closed */

const HEADING = /^why it closed$/i;

/** A line with its markdown marks taken off: heading hashes, bold, bullets and numbers. */
function bare(line: string) {
  return line
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .trim();
}

/** Whether a line starts another part of the report (a heading or a bold title on its own). */
function startsSection(line: string) {
  const trimmed = line.trim();
  return (
    /^#{1,6}\s/.test(trimmed) ||
    /^\*\*[^*]+\*\*:?$/.test(trimmed) ||
    /^[A-Z][A-Za-z ]{1,40}:$/.test(trimmed)
  );
}

/**
 * The "Why it closed" section the agent starts a won or lost report with:
 * the lines under that heading (or after it on the same line, past a
 * colon), until a blank line after some text or the next heading. At most
 * four plain lines of at most 300 characters; none when there is no such
 * section. Outside text: the page shows it as plain text.
 */
export function whyItClosed(report: string): string[] {
  const lines = (report ?? "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((line) => {
    const [head] = bare(line).split(":");
    return HEADING.test(head.trim());
  });
  if (start === -1) return [];
  const found: string[] = [];
  const sameLine = bare(lines[start]).split(":").slice(1).join(":").trim();
  if (sameLine) found.push(sameLine);
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) {
      if (found.length) break;
      continue;
    }
    if (startsSection(line)) break;
    const text = bare(line);
    if (text) found.push(text);
    if (found.length >= 4) break;
  }
  return found.map((line) => oneLineText(line, 300)).filter(Boolean);
}

export type ClosedLead = {
  id: string;
  name: string;
  outcome: "won" | "lost";
  closedOn: string | null;
  /** From the won or lost run's report; empty when it has none. */
  why: string[];
  /** The lost reason a person typed, if any. */
  reason: string;
};

/**
 * The month's won and lost leads with why they closed: the newest finished
 * won (or lost) run's report, and for a lost lead the reason typed with it.
 * Newest first.
 */
export function closedLeads(
  orgs: readonly {
    id: string;
    name: string;
    stage: string;
    closed_on: string | null;
    lost_reason?: string | null;
  }[],
  events: readonly {
    org_id: string;
    kind: string;
    status: string;
    created_at: string;
    report: string | null;
    payload?: unknown;
  }[],
): ClosedLead[] {
  return orgs
    .filter((org) => org.stage === "won" || org.stage === "lost")
    .map((org) => {
      const outcome = org.stage as "won" | "lost";
      const runs = events
        .filter((event) => event.org_id === org.id && event.kind === outcome)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const done = runs.find(
        (event) => event.status === "done" && event.report,
      );
      const typed = runs
        .map((event) =>
          event.payload &&
          typeof event.payload === "object" &&
          !Array.isArray(event.payload)
            ? (event.payload as Record<string, unknown>).reason
            : undefined,
        )
        .find(
          (reason): reason is string =>
            typeof reason === "string" && Boolean(reason.trim()),
        );
      return {
        id: org.id,
        name: org.name,
        outcome,
        closedOn: org.closed_on,
        why: done?.report ? whyItClosed(done.report) : [],
        reason:
          outcome === "lost"
            ? oneLineText(org.lost_reason || typed || "", 300)
            : "",
      };
    })
    .sort(
      (a, b) =>
        (b.closedOn ?? "").localeCompare(a.closedOn ?? "") ||
        a.name.localeCompare(b.name),
    );
}

/* ------------------------------------------------------------------ spend */

export type SpendSummary = {
  /** Known dollars in the month; null when none is recorded. */
  totalUsd: number | null;
  leadsUsd: number | null;
  prospectsUsd: number | null;
  /** Leads that had known spend in the month, and the average over them. */
  leadsWithSpend: number;
  perLeadUsd: number | null;
  /** The leads that cost the most, at most five. */
  top: { id: string; name: string; usd: number }[];
  /** More rows than were read: the totals are "at least". */
  partial: boolean;
};

/**
 * The month's spend from agent_usage, split by the kind of company it was
 * for (rows with no company, such as the mail sorter, count only in the
 * total). Rows with no known price count as nothing.
 */
export function spendSummary(
  rows: readonly (Pick<UsageRow, "usd"> & { org_id: string | null })[],
  companies: ReadonlyMap<string, { name: string; lead: boolean }>,
  partial = false,
): SpendSummary {
  const perLead = new Map<string, Pick<UsageRow, "usd">[]>();
  const prospects: Pick<UsageRow, "usd">[] = [];
  for (const row of rows) {
    const company = row.org_id ? companies.get(row.org_id) : undefined;
    if (!company || !row.org_id) continue;
    if (company.lead)
      perLead.set(row.org_id, [...(perLead.get(row.org_id) ?? []), row]);
    else prospects.push(row);
  }
  const leadTotals = [...perLead]
    .map(([id, usage]) => ({
      id,
      name: companies.get(id)?.name ?? "",
      usd: sumKnownUsd(usage),
    }))
    .filter(
      (lead): lead is { id: string; name: string; usd: number } =>
        lead.usd !== null,
    );
  const leadsUsd = sumKnownUsd([...perLead.values()].flat());
  return {
    totalUsd: sumKnownUsd(rows),
    leadsUsd,
    prospectsUsd: sumKnownUsd(prospects),
    leadsWithSpend: leadTotals.length,
    perLeadUsd:
      leadsUsd !== null && leadTotals.length
        ? Math.round((leadsUsd / leadTotals.length) * 10_000) / 10_000
        : null,
    top: leadTotals
      .sort((a, b) => b.usd - a.usd || a.name.localeCompare(b.name))
      .slice(0, 5),
    partial,
  };
}

/* -------------------------------------------------------------- prospects */

export const SIGNAL_KINDS = [
  { kind: "funding", label: "Funding" },
  { kind: "hiring", label: "Hiring" },
  { kind: "launch", label: "Launch" },
  { kind: "github", label: "GitHub" },
  { kind: "blog_quiet", label: "Blog gone quiet" },
  { kind: "other", label: "Other" },
] as const;

/** Signals found in the month, by kind, in a fixed order (unknown kinds count as Other). */
export function signalsByKind(rows: readonly { kind: string }[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const kind = SIGNAL_KINDS.some((item) => item.kind === row.kind)
      ? row.kind
      : "other";
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  return SIGNAL_KINDS.map((item) => ({
    ...item,
    count: counts.get(item.kind) ?? 0,
  }));
}

/** Drafts decided in the month, approved and dropped. */
export function draftDecisions(rows: readonly { status: string }[]) {
  return {
    approved: rows.filter((row) => row.status === "approved").length,
    dropped: rows.filter((row) => row.status === "dropped").length,
  };
}
