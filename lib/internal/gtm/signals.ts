import { addDays, todayKey } from "@/lib/internal/community/schema";
import { oneLineText } from "@/lib/internal/inbound/rules";
import { domainOf } from "@/lib/internal/outreach/rules";

/**
 * Signals: a reason to talk to a watched Outreach prospect now (a funding
 * round, a DevRel role opened, a launch, GitHub stars climbing, a blog gone
 * quiet). The worker and the daily job (app/api/cron/gtm-signals) add rows
 * to agent_signals; people dismiss them on the Outreach pages. Pure: the
 * row mapper, the words, the hiring match against the DevRel jobs board,
 * the bell notices and the lists. Everything in a signal came from outside
 * Studio1, so it is plain text, and its link is a link only when it is
 * https.
 */

export const SIGNAL_KINDS = [
  "funding",
  "hiring",
  "launch",
  "github",
  "blog_quiet",
  "other",
] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

export const SIGNAL_STRENGTHS = ["strong", "normal"] as const;
export type SignalStrength = (typeof SIGNAL_STRENGTHS)[number];

const KIND_WORDS: Record<SignalKind, string> = {
  funding: "Funding",
  hiring: "Hiring",
  launch: "Launch",
  github: "GitHub",
  blog_quiet: "Blog gone quiet",
  other: "Other",
};

export function signalKindLabel(kind: SignalKind) {
  return KIND_WORDS[kind] ?? "Other";
}

export function isSignalKind(value: unknown): value is SignalKind {
  return (SIGNAL_KINDS as readonly unknown[]).includes(value);
}

/** The most a summary holds (the table's own check). */
export const SUMMARY_MAX = 240;

export type AgentSignal = {
  id: string;
  created_at: string;
  org_id: string;
  event_id: string | null;
  kind: SignalKind;
  strength: SignalStrength;
  /** One plain line, from outside: shown as text only. */
  summary: string;
  /** An https link, or null: never anything else. */
  source_url: string | null;
  dedupe_key: string;
  seen_on: string;
  notified_at: string | null;
  dismissed_at: string | null;
  dismissed_by: string | null;
};

/**
 * An https link and nothing else: no other scheme, no name or password in
 * it, at most 1,000 characters (the table's own limit). The row was
 * written by the worker from a page a lookup returned, so the page checks
 * it again before making it a link. Null otherwise.
 */
export function httpsUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 1000 || /\s/.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (!url.hostname || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

const textOr = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback;
const textOrNull = (value: unknown) =>
  typeof value === "string" && value ? value : null;

/** A row of agent_signals as the pages use it; null when it isn't one (no id, company or summary). */
export function toAgentSignal(
  row: Record<string, unknown>,
): AgentSignal | null {
  const summary = oneLineText(row.summary, SUMMARY_MAX);
  if (typeof row.id !== "string" || typeof row.org_id !== "string" || !summary)
    return null;
  return {
    id: row.id,
    created_at: textOr(row.created_at),
    org_id: row.org_id,
    event_id: textOrNull(row.event_id),
    kind: isSignalKind(row.kind) ? row.kind : "other",
    strength: row.strength === "strong" ? "strong" : "normal",
    summary,
    source_url: httpsUrl(row.source_url),
    dedupe_key: textOr(row.dedupe_key),
    seen_on: textOr(row.seen_on),
    notified_at: textOrNull(row.notified_at),
    dismissed_at: textOrNull(row.dismissed_at),
    dismissed_by: textOrNull(row.dismissed_by),
  };
}

/* ---------------------------------------------------------------- hiring */

/** A live listing of the DevRel jobs board (devrel_jobs), as the match reads it. */
export type BoardJob = {
  id: string;
  title: string;
  company: string;
  website: string | null;
  url: string;
  posted_on: string;
  live?: boolean;
};

/** A watched prospect, as the match reads it. */
export type WatchedCompany = {
  id: string;
  name: string;
  domain: string | null;
};

/** The new signal rows the daily job inserts (agent_signals columns). */
export type NewSignal = {
  org_id: string;
  kind: SignalKind;
  strength: SignalStrength;
  summary: string;
  source_url: string | null;
  dedupe_key: string;
  seen_on: string;
};

/** Jobs posted this many days back still count. */
export const HIRING_DAYS = 30;

/** A company name with case and spaces ignored: "Acme Cloud" and "acmecloud" are one. */
function nameKey(name: string) {
  return name.toLowerCase().replace(/\s+/g, "");
}

/**
 * Hiring signals for watched prospects from the DevRel jobs board: every
 * live job posted in the last 30 days (IST) whose website's host is the
 * prospect's domain or, for a job with no website, whose company name is
 * the prospect's name exactly (case and spaces ignored). One strong
 * signal per job and company: "Opened a role: <title>", the job's link
 * when it is https, dedupe key job-<id> (so the same job adds nothing on
 * a later day).
 */
export function hiringSignals(
  companies: readonly WatchedCompany[],
  jobs: readonly BoardJob[],
  today = todayKey(),
): NewSignal[] {
  const since = addDays(today, -HIRING_DAYS);
  const signals: NewSignal[] = [];
  for (const job of jobs) {
    if (job.live === false) continue;
    if (!job.posted_on || job.posted_on < since || job.posted_on > today)
      continue;
    const title = oneLineText(job.title, 200);
    if (!title || !job.id) continue;
    const host = job.website ? domainOf(job.website) : null;
    for (const company of companies) {
      const domain = company.domain?.toLowerCase() ?? null;
      const match = job.website
        ? Boolean(host && domain && host === domain)
        : Boolean(
            nameKey(job.company) &&
            nameKey(job.company) === nameKey(company.name),
          );
      if (!match) continue;
      signals.push({
        org_id: company.id,
        kind: "hiring",
        strength: "strong",
        summary: oneLineText(`Opened a role: ${title}`, SUMMARY_MAX),
        source_url: httpsUrl(job.url),
        dedupe_key: `job-${job.id}`.slice(0, 200),
        seen_on: today,
      });
    }
  }
  return signals;
}

/* --------------------------------------------------------------- notices */

export type SignalNotice = {
  orgId: string;
  title: string;
  body: string;
  href: string;
  /** The signals this notice tells of: their notified_at is set after it goes. */
  signalIds: string[];
  /** The company's owner, told with the founders. */
  owner: string | null;
};

/**
 * The bell notices for strong signals nobody was told of yet: one per
 * company, and none for a company that already had one today (those wait
 * for tomorrow's run). Dismissed signals are left out. Each names the
 * company and its newest signal, plainly.
 */
export function planNotices(
  signals: readonly Pick<
    AgentSignal,
    | "id"
    | "org_id"
    | "strength"
    | "summary"
    | "created_at"
    | "notified_at"
    | "dismissed_at"
  >[],
  companies: ReadonlyMap<string, { name: string; owner: string | null }>,
  toldToday: ReadonlySet<string> = new Set(),
): SignalNotice[] {
  const byOrg = new Map<string, (typeof signals)[number][]>();
  for (const signal of signals) {
    if (
      signal.strength !== "strong" ||
      signal.notified_at ||
      signal.dismissed_at
    )
      continue;
    if (toldToday.has(signal.org_id)) continue;
    const list = byOrg.get(signal.org_id) ?? [];
    list.push(signal);
    byOrg.set(signal.org_id, list);
  }
  const notices: SignalNotice[] = [];
  for (const [orgId, list] of byOrg) {
    const company = companies.get(orgId);
    if (!company) continue;
    const newest = [...list].sort((a, b) =>
      a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
    );
    const name = oneLineText(company.name, 120) || "A watched company";
    const more = newest.length - 1;
    notices.push({
      orgId,
      title:
        newest.length === 1
          ? `New signal for ${name}`
          : `${newest.length} new signals for ${name}`,
      body: more ? `${newest[0].summary}, and ${more} more` : newest[0].summary,
      href: `/outreach/${orgId}`,
      signalIds: newest.map((signal) => signal.id),
      owner: company.owner,
    });
  }
  return notices;
}

/* ----------------------------------------------------------------- lists */

/**
 * The "why now" line for each company: its newest signal nobody has
 * dismissed (strong ones first only when they're as new). Companies with
 * none are left out.
 */
export function whyNowByCompany(
  signals: readonly AgentSignal[],
): Map<string, AgentSignal> {
  const best = new Map<string, AgentSignal>();
  for (const signal of signals) {
    if (signal.dismissed_at) continue;
    const current = best.get(signal.org_id);
    if (
      !current ||
      signal.created_at > current.created_at ||
      (signal.created_at === current.created_at &&
        signal.strength === "strong" &&
        current.strength !== "strong")
    )
      best.set(signal.org_id, signal);
  }
  return best;
}

/** Signals by the day they were found (IST), newest day first, newest first within a day. */
export function signalsByDay(
  signals: readonly AgentSignal[],
): { day: string; signals: AgentSignal[] }[] {
  const sorted = [...signals].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
  );
  const days = new Map<string, AgentSignal[]>();
  for (const signal of sorted) {
    const at = new Date(signal.created_at);
    const day = Number.isNaN(at.getTime()) ? signal.seen_on : todayKey(at);
    const list = days.get(day) ?? [];
    list.push(signal);
    days.set(day, list);
  }
  return [...days].map(([day, list]) => ({ day, signals: list }));
}

/* --------------------------------------------------------------- filters */

export type SignalFilters = {
  kind: SignalKind | "";
  strength: SignalStrength | "";
  /** Dismissed ones too. */
  dismissed: boolean;
};

/** The Signals page's filters from its address; anything unknown is "any". */
export function parseSignalFilters(params: {
  kind?: string;
  strength?: string;
  dismissed?: string;
}): SignalFilters {
  return {
    kind: isSignalKind(params.kind) ? params.kind : "",
    strength:
      params.strength === "strong" || params.strength === "normal"
        ? params.strength
        : "",
    dismissed: params.dismissed === "1",
  };
}
