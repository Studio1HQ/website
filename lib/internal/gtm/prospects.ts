import "server-only";
import { cache } from "react";
import { isUuid } from "@/lib/internal/community/clean";
import { isMissingTable } from "@/lib/internal/community/data";
import { addDays, todayKey } from "@/lib/internal/community/schema";
import { toCompanyFit } from "@/lib/internal/gtm/fit";
import {
  hiringSignals,
  planNotices,
  toAgentSignal,
  whyNowByCompany,
  type AgentSignal,
  type BoardJob,
  type NewSignal,
  type SignalFilters,
  type WatchedCompany,
} from "@/lib/internal/gtm/signals";
import {
  SIGNALS_CRON,
  WATCH_FULL,
  istDayStart,
  planSignalChecks,
  prospectEventProblem,
  sentence,
  watchProblem,
  type WatchedProspect,
} from "@/lib/internal/gtm/watch";
import {
  TABLES as INBOUND_TABLES,
  getAgentSettings,
  insertAgentEvent,
  prospectFileIds,
  selectPaged,
} from "@/lib/internal/inbound/data";
import {
  isProspect,
  oneLineText,
  plainText,
  validatePayload,
  withAsker,
} from "@/lib/internal/inbound/rules";
import {
  GTM_MIGRATION_HINT,
  INBOUND_MIGRATION_HINT,
  PROSPECT_EVENT_KINDS,
  WATCH_LIMITS,
  toAgentEvent,
  toAgentFile,
  type AgentEvent,
  type AgentFile,
  type CompanyFit,
  type InboundResult,
} from "@/lib/internal/inbound/schema";
import { looksLikeSecret } from "@/lib/internal/outreach/clean";
import { addressee } from "@/lib/internal/outreach/rules";
import { notify } from "@/lib/internal/notifications/data";
import { OWNERS } from "@/lib/internal/roles";
import { audit } from "@/lib/internal/team/audit";
import {
  inList,
  selectRows,
  updateRows,
  upsertRows,
} from "@/lib/supabase-server";

/**
 * The agent's GTM work on Outreach prospects: reads and writes. Server
 * only, with the service client, so nothing here checks who is asking:
 *   - the Outreach pages call requireOutreach() and the actions check
 *     canSeeOutreach (app/internal/(dashboard)/outreach/actions.ts) before
 *     using anything here that takes a `staff` person;
 *   - the daily job (app/api/cron/gtm-signals) checks its secret.
 *
 * Until supabase/migrations/20261201100000_agent_gtm.sql has run, the
 * tables agent_fit and agent_signals and the column outreach_orgs.watch
 * are missing: every read here fails soft (a part says it is missing and
 * the page shows GTM_MIGRATION_HINT for it) and the rest of Outreach works
 * as before. Nothing here reads est_value, currency or notes: deal values
 * never go to the agent. Changes people make go on the audit trail under
 * the agent's area, "inbound" (team_audit has no Outreach area).
 */

export const GTM_TABLES = {
  orgs: INBOUND_TABLES.orgs,
  contacts: INBOUND_TABLES.contacts,
  events: INBOUND_TABLES.events,
  files: INBOUND_TABLES.files,
  fit: "agent_fit",
  signals: "agent_signals",
  jobs: "devrel_jobs",
} as const;

/** One part of a page: its value, or why it isn't there (`missing`: a migration hasn't run). */
export type Part<T> =
  { ok: true; value: T } | { ok: false; missing: boolean; message: string };

function failedPart<T>(
  what: string,
  message: string,
  hint = GTM_MIGRATION_HINT,
): Part<T> {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[gtm] reading ${what} failed: ${message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? hint
      : `Couldn't load ${what} just now. Reload in a minute.`,
  };
}

const GONE: InboundResult = {
  ok: false,
  message: "That isn't there any more. Reload the page.",
};
const TRY_AGAIN: InboundResult = {
  ok: false,
  message: "Couldn't save. Try again in a minute.",
};

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

/* ------------------------------------------------------------ companies */

/** What the GTM work reads of a company: never est_value, currency or notes. */
export type ProspectOrg = {
  id: string;
  name: string;
  stage: string;
  source: string | null;
  kind: string | null;
  client_id: string | null;
  owner: string | null;
  domain: string | null;
  /** Undefined before the migration added the column. */
  watch?: boolean;
};

const ORG_COLUMNS = "id,name,stage,source,kind,client_id,owner,domain";

/**
 * One company with its watch mark. `watchReady` is false before the
 * migration added the column: the company is then read without it.
 */
async function readCompany(
  orgId: string,
): Promise<
  | { ok: true; org: ProspectOrg | null; watchReady: boolean }
  | { ok: false; message: string }
> {
  const query = (columns: string) =>
    selectRows<ProspectOrg>(
      GTM_TABLES.orgs,
      new URLSearchParams({ select: columns, id: `eq.${orgId}`, limit: "1" }),
    );
  const withWatch = await query(`${ORG_COLUMNS},watch`);
  if (withWatch.ok) {
    const org = withWatch.rows[0];
    return {
      ok: true,
      org: org ? { ...org, watch: org.watch === true } : null,
      watchReady: true,
    };
  }
  if (!isMissingTable(withWatch.message)) return withWatch;
  const without = await query(ORG_COLUMNS);
  if (!without.ok) return without;
  const org = without.rows[0];
  return {
    ok: true,
    org: org ? { ...org, watch: undefined } : null,
    watchReady: false,
  };
}

/**
 * The companies on the watch list that are prospects now (isProspect): a
 * company that became a client or a lead, or another kind, after it was
 * watched keeps its mark but no slot. Read a page at a time. Null when it
 * can't be read (the migration not run included).
 */
async function watchedProspects(): Promise<
  (ProspectOrg & { watch: boolean })[] | null
> {
  const result = await selectPaged<ProspectOrg & { watch: boolean }>(
    GTM_TABLES.orgs,
    new URLSearchParams({ select: `${ORG_COLUMNS},watch`, watch: "is.true" }),
    { maxPages: 5 },
  );
  if (!result.ok) {
    if (!isMissingTable(result.message))
      console.error(
        `[gtm] reading watched companies failed: ${result.message}`,
      );
    return null;
  }
  return result.rows.filter((org) => isProspect(org));
}

/** How many prospects are on the watch list now (the 100 limit counts these); null when it can't be read. */
export async function watchedCount(): Promise<number | null> {
  const watched = await watchedProspects();
  return watched ? watched.length : null;
}

/* ---------------------------------------------------------- list marks */

export type ProspectMarks = {
  /** agent_fit by company. */
  fits: Map<string, CompanyFit>;
  /** Each company's newest signal nobody dismissed (the "why now" line). */
  whyNow: Map<string, AgentSignal>;
  /** Whether each part could be read (false before the migration). */
  ready: { fit: boolean; signals: boolean };
};

/** At most this many pages of 1,000 signals feed the list's "why now" lines. */
const WHY_NOW_PAGES = 10;

/**
 * The fit labels and "why now" lines for the Outreach list. Cached for the
 * request. Each part is empty, never an error, when it can't be read.
 */
export const loadProspectMarks = cache(async (): Promise<ProspectMarks> => {
  const marks: ProspectMarks = {
    fits: new Map(),
    whyNow: new Map(),
    ready: { fit: true, signals: true },
  };
  const [fit, signals] = await Promise.all([
    (async () => {
      const rows: Record<string, unknown>[] = [];
      for (let offset = 0; offset < 10_000; offset += 1000) {
        const page = await selectRows<Record<string, unknown>>(
          GTM_TABLES.fit,
          new URLSearchParams({
            select: "org_id,level,reasons,checked_at",
            order: "org_id.asc",
            limit: "1000",
            offset: String(offset),
          }),
        );
        if (!page.ok) return page;
        rows.push(...page.rows);
        if (page.rows.length < 1000) break;
      }
      return { ok: true as const, rows };
    })(),
    // Every signal nobody dismissed, a page at a time (one read stops at
    // 1,000 rows); whyNowByCompany takes each company's newest.
    selectPaged<Record<string, unknown> & { id: string }>(
      GTM_TABLES.signals,
      new URLSearchParams({ select: "*", dismissed_at: "is.null" }),
      { maxPages: WHY_NOW_PAGES },
    ),
  ]);
  if (fit.ok) {
    for (const row of fit.rows) {
      const found = toCompanyFit(row);
      if (found)
        marks.fits.set(found.org_id, {
          level: found.level,
          reasons: found.reasons,
          checked_at: found.checked_at,
        });
    }
  } else {
    failedPart("fit labels", fit.message);
    marks.ready.fit = false;
  }
  if (signals.ok) {
    marks.whyNow = whyNowByCompany(
      signals.rows
        .map(toAgentSignal)
        .filter((signal): signal is AgentSignal => signal !== null),
    );
  } else {
    failedPart("signals", signals.message);
    marks.ready.signals = false;
  }
  return marks;
});

/** Signals nobody dismissed, found in the last 7 days: the Signals tab's count. Null when it can't be read. */
export async function newSignalCount(now = new Date()): Promise<number | null> {
  const result = await selectRows(
    GTM_TABLES.signals,
    new URLSearchParams({
      select: "id",
      dismissed_at: "is.null",
      created_at: `gte.${new Date(now.getTime() - 7 * 86_400_000).toISOString()}`,
      limit: "1",
    }),
    { count: true },
  );
  return result.ok ? (result.total ?? result.rows.length) : null;
}

/* ---------------------------------------------------------- company page */

export type ProspectPanel = {
  /** Null when the company has no agent_fit row. */
  fit: Part<CompanyFit | null>;
  /** This company's signals, newest first, dismissed ones too. */
  signals: Part<AgentSignal[]>;
  /** The agent's work for this company: its prospect kinds only, newest first. */
  events: Part<AgentEvent[]>;
  files: Part<AgentFile[]>;
  /** Whether outreach_orgs.watch is there yet. */
  watchReady: boolean;
  /** Companies on the watch list now; null when it can't be read. */
  watched: number | null;
};

/**
 * What a prospect's Outreach page shows of the agent. Each part fails on
 * its own: a missing table hides only that part. Call after
 * requireOutreach(), for a company read through getOrg.
 */
export async function loadProspectPanel(
  orgId: string,
  watchReady: boolean,
): Promise<ProspectPanel> {
  const empty = (message: string): Part<never> => ({
    ok: false,
    missing: false,
    message,
  });
  if (!isUuid(orgId)) {
    const gone = empty("That company isn't there.");
    return {
      fit: gone,
      signals: gone,
      events: gone,
      files: gone,
      watchReady,
      watched: null,
    };
  }
  const [fit, signals, events, files, watched] = await Promise.all([
    selectRows<Record<string, unknown>>(
      GTM_TABLES.fit,
      new URLSearchParams({
        select: "org_id,level,reasons,checked_at",
        org_id: `eq.${orgId}`,
        limit: "1",
      }),
    ),
    selectRows<Record<string, unknown>>(
      GTM_TABLES.signals,
      new URLSearchParams({
        select: "*",
        org_id: `eq.${orgId}`,
        order: "created_at.desc",
        limit: "50",
      }),
    ),
    // Filter by the company and by the kinds that are a prospect's: a
    // company whose source was changed by hand keeps its lead events, and
    // those aren't this panel's.
    selectRows<Record<string, unknown>>(
      GTM_TABLES.events,
      new URLSearchParams({
        select: "*",
        org_id: `eq.${orgId}`,
        kind: inList([...PROSPECT_EVENT_KINDS]),
        order: "created_at.desc",
        limit: "100",
      }),
    ),
    selectRows<Record<string, unknown>>(
      GTM_TABLES.files,
      new URLSearchParams({
        select: "*",
        org_id: `eq.${orgId}`,
        order: "created_at.desc",
        limit: "200",
      }),
    ),
    watchReady ? watchedCount() : Promise.resolve(null),
  ]);
  const fitRow = fit.ok && fit.rows[0] ? toCompanyFit(fit.rows[0]) : null;
  // Only files this company's own prospect runs made (by event_id): never
  // what the agent made for it as a lead, whatever its row says now.
  const allFiles = files.ok ? files.rows.map(toAgentFile) : [];
  const mine = files.ok ? await prospectFileIds(orgId, allFiles) : null;
  return {
    fit: fit.ok
      ? {
          ok: true,
          value: fitRow
            ? {
                level: fitRow.level,
                reasons: fitRow.reasons,
                checked_at: fitRow.checked_at,
              }
            : null,
        }
      : failedPart("the fit", fit.message),
    signals: signals.ok
      ? {
          ok: true,
          value: signals.rows
            .map(toAgentSignal)
            .filter((signal): signal is AgentSignal => signal !== null),
        }
      : failedPart("signals", signals.message),
    events: events.ok
      ? { ok: true, value: events.rows.map(toAgentEvent) }
      : failedPart("the agent's work", events.message, INBOUND_MIGRATION_HINT),
    files: !files.ok
      ? failedPart("the agent's files", files.message, INBOUND_MIGRATION_HINT)
      : mine
        ? { ok: true, value: allFiles.filter((file) => mine.has(file.id)) }
        : {
            ok: false,
            missing: false,
            message:
              "Couldn't load the agent's files just now. Reload in a minute.",
          },
    watchReady,
    watched,
  };
}

/** A company's watch mark and whether the column is there, for its page. */
export async function companyWatch(
  orgId: string,
): Promise<{ watch: boolean; ready: boolean }> {
  if (!isUuid(orgId)) return { watch: false, ready: false };
  const found = await readCompany(orgId);
  if (!found.ok || !found.org) return { watch: false, ready: false };
  return { watch: found.org.watch === true, ready: found.watchReady };
}

/* ---------------------------------------------------------------- writes */

/**
 * Puts a prospect on the watch list, or takes it off. On: only a prospect
 * at lead, contacted, replied or not now, and at most 100 at once
 * (watchProblem). Off: always. Only while the mark is still what the page
 * saw. Call after checking canSeeOutreach. Writes an audit entry.
 */
export async function setWatch(
  orgId: string,
  on: boolean,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isUuid(orgId)) return GONE;
  const found = await readCompany(orgId);
  if (!found.ok) {
    console.error(`[gtm] reading a company to watch failed: ${found.message}`);
    return TRY_AGAIN;
  }
  const org = found.org;
  if (!org) return GONE;
  if (!found.watchReady) return { ok: false, message: GTM_MIGRATION_HINT };
  if (org.watch === on)
    return {
      ok: true,
      id: org.id,
      message: on ? "It's already watched" : "It's already off the watch list",
    };
  if (on) {
    const count = await watchedCount();
    if (count === null) return TRY_AGAIN;
    const problem = watchProblem(org, count);
    if (problem) return { ok: false, message: problem };
  }
  const by = staff.email.toLowerCase();
  const saved = await updateRows(
    GTM_TABLES.orgs,
    new URLSearchParams({
      id: `eq.${org.id}`,
      watch: on ? "is.false" : "is.true",
    }),
    { watch: on, updated_by: by, updated_at: new Date().toISOString() },
  );
  if (!saved.ok) {
    if (isMissingTable(saved.message))
      return { ok: false, message: GTM_MIGRATION_HINT };
    console.error(`[gtm] saving a watch mark failed: ${saved.message}`);
    return TRY_AGAIN;
  }
  if (!saved.count)
    return {
      ok: false,
      message: "It changed while you were looking. Reload the page.",
    };
  if (on) {
    // Two people adding at once could pass the count together: count again
    // and take this one back off when the list went over.
    const after = await watchedCount();
    const full = WATCH_LIMITS.watchedMax;
    if (after !== null && after > full) {
      const undone = await updateRows(
        GTM_TABLES.orgs,
        new URLSearchParams({ id: `eq.${org.id}`, watch: "is.true" }),
        { watch: false, updated_by: by, updated_at: new Date().toISOString() },
      );
      if (!undone.ok)
        console.error(
          `[gtm] taking back a watch mark failed: ${undone.message}`,
        );
      return {
        ok: false,
        message: `${sentence(WATCH_FULL)} Take one off first.`,
      };
    }
  }
  await audit({
    actor: staff.email,
    area: "inbound",
    action: on ? "watched" : "unwatched",
    subject: org.id,
    detail: { name: org.name, from: "outreach" },
  });
  return {
    ok: true,
    id: org.id,
    message: on ? `Watching ${org.name}` : `${org.name} is off the watch list`,
  };
}

/** The most an "anything to focus on" note holds (the payload's own limit). */
export const KIT_ASK_MAX = 2_000;

/**
 * Queues a prospect kit or a signal check for a prospect, for a person on
 * its Outreach page. Refused, with a plain reason, when the company isn't
 * a prospect at the right stage, the agent already has something queued
 * or running for it, or (a check) it isn't watched or was checked twice
 * today (prospectEventProblem). A kit carries the focus typed in (at most
 * 2,000 characters), who asked ("founder" or "team", from the signed-in
 * person, never the form) and the main contact's name and role, so the
 * first message can be addressed: never an email, a deal value or notes.
 * A check carries nothing. Call after checking canSeeOutreach. Writes an
 * audit entry.
 */
export async function queueProspectEvent(
  orgId: string,
  kind: "prospect_kit" | "signal_check",
  input: { ask?: unknown },
  staff: { email: string },
  isFounder: boolean,
  now = new Date(),
): Promise<InboundResult> {
  if (!isUuid(orgId)) return GONE;
  const found = await readCompany(orgId);
  if (!found.ok) {
    console.error(`[gtm] reading a company failed: ${found.message}`);
    return TRY_AGAIN;
  }
  const org = found.org;
  if (!org) return GONE;
  if (kind === "signal_check" && !found.watchReady)
    return { ok: false, message: GTM_MIGRATION_HINT };

  type Line = Pick<
    AgentEvent,
    "id" | "org_id" | "kind" | "status" | "created_at"
  >;
  const [busy, today] = await Promise.all([
    selectRows<Line>(
      GTM_TABLES.events,
      new URLSearchParams({
        select: "id,org_id,kind,status,created_at",
        org_id: `eq.${org.id}`,
        status: "in.(queued,running)",
        limit: "50",
      }),
    ),
    selectRows<Line>(
      GTM_TABLES.events,
      new URLSearchParams({
        select: "id,org_id,kind,status,created_at",
        org_id: `eq.${org.id}`,
        kind: "eq.signal_check",
        created_at: `gte.${istDayStart(todayKey(now))}`,
        limit: "50",
      }),
    ),
  ]);
  if (!busy.ok || !today.ok) {
    const failure = !busy.ok ? busy.message : !today.ok ? today.message : "";
    if (isMissingTable(failure))
      return { ok: false, message: INBOUND_MIGRATION_HINT };
    console.error(`[gtm] reading a company's events failed: ${failure}`);
    return TRY_AGAIN;
  }
  // The two reads can hold the same event (a check queued today): once each.
  const lines = new Map<string, Line>();
  for (const row of [...busy.rows, ...today.rows]) lines.set(row.id, row);
  const problem = prospectEventProblem(kind, org, [...lines.values()], now);
  if (problem) return { ok: false, message: problem };

  let given: Record<string, string> = {};
  if (kind === "prospect_kit") {
    const ask = plainText(input.ask, KIT_ASK_MAX * 4);
    if (ask.length > KIT_ASK_MAX)
      return {
        ok: false,
        message: `Keep what to focus on to ${KIT_ASK_MAX.toLocaleString("en-US")} characters.`,
      };
    if (looksLikeSecret(ask))
      return {
        ok: false,
        message:
          "That looks like a password or a key. Don't send those to the agent.",
      };
    // Who the message is addressed to (addressee: the main contact, never
    // one who asked not to be contacted; the drafts' "Open in mail" picks
    // the same person): name and role only.
    const contacts = await selectRows<{
      name: string;
      title: string | null;
      is_primary: boolean | null;
      do_not_contact: boolean | null;
      created_at: string | null;
    }>(
      GTM_TABLES.contacts,
      new URLSearchParams({
        select: "name,title,is_primary,do_not_contact,created_at",
        org_id: `eq.${org.id}`,
        order: "is_primary.desc,created_at.asc",
        limit: "200",
      }),
    );
    const main = contacts.ok ? addressee(contacts.rows) : null;
    given = {
      ...(ask ? { ask } : {}),
      ...(main?.name ? { contact_name: oneLineText(main.name, 120) } : {}),
      ...(main?.title ? { contact_role: oneLineText(main.title, 120) } : {}),
    };
  }
  const checked = validatePayload(kind, given);
  if (!checked.ok) return checked;
  const inserted = await insertAgentEvent(
    org.id,
    kind,
    withAsker(kind, checked.payload, isFounder),
    staff.email,
  );
  if (!inserted.ok) return inserted;
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "queued",
    subject: org.id,
    detail: {
      kind,
      event_id: inserted.id,
      stage_before: org.stage,
      from: "outreach",
    },
  });
  return {
    ok: true,
    id: inserted.id,
    message:
      kind === "prospect_kit"
        ? "The agent will make the prospect kit"
        : "The agent will check for signals",
  };
}

/** Puts a signal away. Only one nobody dismissed yet. Call after checking canSeeOutreach. Writes an audit entry. */
export async function dismissSignal(
  signalId: string,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isUuid(signalId)) return GONE;
  const found = await selectRows<{
    id: string;
    org_id: string;
    kind: string;
    dismissed_at: string | null;
  }>(
    GTM_TABLES.signals,
    new URLSearchParams({
      select: "id,org_id,kind,dismissed_at",
      id: `eq.${signalId}`,
      limit: "1",
    }),
  );
  if (!found.ok) {
    if (isMissingTable(found.message))
      return { ok: false, message: GTM_MIGRATION_HINT };
    console.error(`[gtm] reading a signal failed: ${found.message}`);
    return TRY_AGAIN;
  }
  const signal = found.rows[0];
  if (!signal) return GONE;
  if (signal.dismissed_at)
    return { ok: true, id: signal.id, message: "It was already dismissed" };
  const saved = await updateRows(
    GTM_TABLES.signals,
    new URLSearchParams({ id: `eq.${signal.id}`, dismissed_at: "is.null" }),
    {
      dismissed_at: new Date().toISOString(),
      dismissed_by: staff.email.toLowerCase().slice(0, 254),
    },
  );
  if (!saved.ok) {
    console.error(`[gtm] dismissing a signal failed: ${saved.message}`);
    return TRY_AGAIN;
  }
  if (!saved.count)
    return { ok: true, id: signal.id, message: "It was already dismissed" };
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "dismissed signal",
    subject: signal.org_id,
    detail: { signal_id: signal.id, kind: signal.kind, from: "outreach" },
  });
  return { ok: true, id: signal.id, message: "Dismissed" };
}

/* ---------------------------------------------------------- signals page */

/** The most the Signals page lists at once, newest first. */
export const SIGNALS_PAGE_ROWS = 500;

export type SignalList = {
  signals: AgentSignal[];
  /** The companies they belong to, by id: name and website (for the logo). */
  companies: Map<string, { name: string; website: string | null }>;
  /** More signals matched than were read. */
  truncated: boolean;
};

/** Signals for the Signals page, newest first, by its filters. Call after requireOutreach(). */
export async function loadSignals(
  filters: SignalFilters,
): Promise<Part<SignalList>> {
  const query = new URLSearchParams({
    select: "*",
    order: "created_at.desc",
    limit: String(SIGNALS_PAGE_ROWS + 1),
  });
  if (filters.kind) query.set("kind", `eq.${filters.kind}`);
  if (filters.strength) query.set("strength", `eq.${filters.strength}`);
  if (!filters.dismissed) query.set("dismissed_at", "is.null");
  const result = await selectRows<Record<string, unknown>>(
    GTM_TABLES.signals,
    query,
  );
  if (!result.ok) return failedPart("signals", result.message);
  const signals = result.rows
    .slice(0, SIGNALS_PAGE_ROWS)
    .map(toAgentSignal)
    .filter((signal): signal is AgentSignal => signal !== null);
  const companies = new Map<string, { name: string; website: string | null }>();
  for (const part of chunks([...new Set(signals.map((s) => s.org_id))], 100)) {
    const orgs = await selectRows<{
      id: string;
      name: string;
      website: string | null;
    }>(
      GTM_TABLES.orgs,
      new URLSearchParams({
        select: "id,name,website",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!orgs.ok) return failedPart("companies", orgs.message);
    for (const org of orgs.rows)
      companies.set(org.id, { name: org.name, website: org.website });
  }
  return {
    ok: true,
    value: {
      signals,
      companies,
      truncated: result.rows.length > SIGNALS_PAGE_ROWS,
    },
  };
}

/* ------------------------------------------------------------- daily job */

export type SignalsRun =
  | {
      ok: true;
      /** False before the migration: nothing was done. */
      ready: boolean;
      /** New hiring signals added. */
      hiring: number;
      /** Bell notices sent (one per company). */
      notices: number;
      /** Signal checks queued for the agent. */
      queued: number;
      /** Whether the watch setting let the job queue checks at all. */
      watchOn: boolean;
    }
  | { ok: false; message: string };

const NOT_READY: SignalsRun = {
  ok: true,
  ready: false,
  hiring: 0,
  notices: 0,
  queued: 0,
  watchOn: false,
};

/**
 * The daily GTM signals job (app/api/cron/gtm-signals, after its secret
 * check). In order:
 *   1. hiring signals: every watched prospect against the DevRel jobs
 *      board's live jobs of the last 30 days (hiringSignals), each job
 *      once per company (the table's unique key, and a read first);
 *   2. bell notices for strong signals nobody was told of: one per company
 *      a day, to the founders and the company's owner (planNotices), then
 *      notified_at is set. In the bell only, never an email;
 *   3. while the watch setting is on: signal_check for watched prospects
 *      whose last check is `every_days` old or missing, oldest first, at
 *      most `per_day`, never one with something queued or running
 *      (planSignalChecks), created_by "cron:signals", empty payload.
 * Before the migration (no watch column or no agent_signals) it does
 * nothing and says so (`ready` false).
 */
export async function runSignalsJob(now = new Date()): Promise<SignalsRun> {
  const today = todayKey(now);

  // Watched companies that are prospects now; the column missing means the
  // migration hasn't run.
  const watched = await selectPaged<ProspectOrg & { watch: boolean }>(
    GTM_TABLES.orgs,
    new URLSearchParams({ select: `${ORG_COLUMNS},watch`, watch: "is.true" }),
    { maxPages: 5 },
  );
  if (!watched.ok) {
    if (isMissingTable(watched.message)) return NOT_READY;
    return { ok: false, message: watched.message };
  }
  const prospects = watched.rows.filter((org) => isProspect(org));

  // 1. Hiring signals.
  let hiring = 0;
  if (prospects.length) {
    const jobs = await selectRows<BoardJob>(
      GTM_TABLES.jobs,
      new URLSearchParams({
        select: "id,title,company,website,url,posted_on,live",
        live: "is.true",
        posted_on: `gte.${addDays(today, -30)}`,
        order: "posted_on.desc",
        limit: "1000",
      }),
    );
    if (!jobs.ok && !isMissingTable(jobs.message))
      console.error(`[gtm] reading the jobs board failed: ${jobs.message}`);
    const companies: WatchedCompany[] = prospects.map((org) => ({
      id: org.id,
      name: org.name,
      domain: org.domain,
    }));
    const found = jobs.ok ? hiringSignals(companies, jobs.rows, today) : [];
    if (found.length) {
      const known = new Set<string>();
      for (const part of chunks(
        [...new Set(found.map((s) => s.org_id))],
        100,
      )) {
        const existing = await selectPaged<{
          id: string;
          org_id: string;
          dedupe_key: string;
        }>(
          GTM_TABLES.signals,
          new URLSearchParams({
            select: "id,org_id,dedupe_key",
            org_id: inList(part),
            kind: "eq.hiring",
          }),
        );
        if (!existing.ok) {
          if (isMissingTable(existing.message)) return NOT_READY;
          return { ok: false, message: existing.message };
        }
        for (const row of existing.rows)
          known.add(`${row.org_id} ${row.dedupe_key}`);
      }
      const fresh: NewSignal[] = found.filter(
        (signal) => !known.has(`${signal.org_id} ${signal.dedupe_key}`),
      );
      if (fresh.length) {
        const saved = await upsertRows(
          GTM_TABLES.signals,
          fresh.map((signal) => ({ ...signal })),
          { onConflict: "org_id,kind,dedupe_key", keepExisting: true },
        );
        if (!saved.ok) {
          if (isMissingTable(saved.message)) return NOT_READY;
          return { ok: false, message: saved.message };
        }
        hiring = fresh.length;
      }
    }
  }

  // 2. Bell notices for strong signals nobody was told of.
  const [waiting, toldToday] = await Promise.all([
    selectRows<Record<string, unknown>>(
      GTM_TABLES.signals,
      new URLSearchParams({
        select: "*",
        strength: "eq.strong",
        notified_at: "is.null",
        dismissed_at: "is.null",
        order: "created_at.desc",
        limit: "500",
      }),
    ),
    selectRows<{ org_id: string }>(
      GTM_TABLES.signals,
      new URLSearchParams({
        select: "org_id",
        notified_at: `gte.${istDayStart(today)}`,
        limit: "1000",
      }),
    ),
  ]);
  if (!waiting.ok) {
    if (isMissingTable(waiting.message)) return NOT_READY;
    return { ok: false, message: waiting.message };
  }
  let notices = 0;
  const signals = waiting.rows
    .map(toAgentSignal)
    .filter((signal): signal is AgentSignal => signal !== null);
  if (signals.length) {
    const names = new Map<string, { name: string; owner: string | null }>();
    for (const part of chunks(
      [...new Set(signals.map((s) => s.org_id))],
      100,
    )) {
      const orgs = await selectRows<{
        id: string;
        name: string;
        owner: string | null;
      }>(
        GTM_TABLES.orgs,
        new URLSearchParams({
          select: "id,name,owner",
          id: inList(part),
          limit: "1000",
        }),
      );
      if (!orgs.ok) return { ok: false, message: orgs.message };
      for (const org of orgs.rows)
        names.set(org.id, { name: org.name, owner: org.owner });
    }
    const told = new Set(
      toldToday.ok ? toldToday.rows.map((row) => row.org_id) : [],
    );
    for (const notice of planNotices(signals, names, told)) {
      await notify([...OWNERS, notice.owner], SIGNALS_CRON, {
        kind: "other",
        title: notice.title,
        body: notice.body,
        href: notice.href,
      });
      const marked = await updateRows(
        GTM_TABLES.signals,
        new URLSearchParams({
          id: inList(notice.signalIds),
          notified_at: "is.null",
        }),
        { notified_at: new Date().toISOString() },
      );
      if (!marked.ok)
        console.error(
          `[gtm] marking signals as told failed: ${marked.message}`,
        );
      notices += 1;
    }
  }

  // 3. Signal checks for the agent, while the founders have it on.
  const settings = (await getAgentSettings()).watch;
  let queued = 0;
  if (settings.enabled && prospects.length) {
    const events: Pick<
      AgentEvent,
      "org_id" | "kind" | "status" | "created_at"
    >[] = [];
    for (const part of chunks(
      prospects.map((org) => org.id),
      100,
    )) {
      const found = await selectPaged<
        Pick<AgentEvent, "org_id" | "kind" | "status" | "created_at"> & {
          id: string;
        }
      >(
        GTM_TABLES.events,
        new URLSearchParams({
          select: "id,org_id,kind,status,created_at",
          org_id: inList(part),
          or: "(kind.eq.signal_check,status.eq.queued,status.eq.running)",
        }),
      );
      if (!found.ok) return { ok: false, message: found.message };
      events.push(...found.rows);
    }
    const companies: WatchedProspect[] = prospects.map((org) => ({
      ...org,
      watch: org.watch === true,
    }));
    for (const orgId of planSignalChecks(companies, events, settings, now)) {
      const result = await insertAgentEvent(
        orgId,
        "signal_check",
        {},
        SIGNALS_CRON,
      );
      if (result.ok) queued += 1;
      else
        console.error(
          `[gtm] queueing a signal check failed: ${result.message}`,
        );
    }
  }
  return {
    ok: true,
    ready: true,
    hiring,
    notices,
    queued,
    watchOn: settings.enabled,
  };
}
