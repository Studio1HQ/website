import { rollingCounts } from "@/lib/internal/trend";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { HACKATHONS, getHackathon } from "@/data/hackathons";
import { selectRows, signedFileUrl, updateRows } from "@/lib/supabase-server";
import { todayKey } from "@/lib/internal/community/schema";
import { PLAN_TEMPLATES, emailPlan, planSendTime, type PlanStep } from "@/lib/internal/hackathon-plan";
import { blockedAddresses, deliveriesFor, type Delivery } from "@/lib/email-delivery";
import { programOf } from "@/lib/internal/program";
import { dropRejectedResumes } from "@/lib/internal/retention";
import { SECTIONS_KEEP_SECONDS, SECTIONS_TAG, sectionsChanged } from "@/lib/internal/section-cache";
import { isAdmin, requireMember, requireSection } from "@/lib/internal/session";
import {
  facetOptions,
  filterRows,
  isOverdue,
  repeats,
  rowTags,
  sortRows,
  statusCounts,
  tagOptions,
  type FacetOptions,
  type Option,
  type Row,
} from "@/lib/internal/query";
import {
  FORM_SECTION,
  PAGE_SIZE,
  PIPELINES,
  SECTIONS,
  UUID_PATTERN,
  cleanTag,
  readableSections,
  sectionAccess,
  statusLabel,
  type Filters,
  type Section,
  type SectionKey,
  EMAIL_ALL_LIMIT,
  type ListRecipient,
  type SentEmail,
} from "@/lib/internal/sections";

/**
 * Data reads and writes for the internal dashboard. Each one checks the
 * session first, so nothing here runs for a signed-out visitor, whatever
 * page, action or route calls it.
 */

export type { Row };

const MAX_ROWS = 10_000;
const BATCH = 1000;

/** True when Supabase rejected a query because `column` doesn't exist yet. */
function missingColumn(message: string, column: string) {
  return (
    message.includes(column) &&
    /42703|PGRST204|does not exist|Could not find/.test(message)
  );
}

type AllRows = { ok: true; rows: Row[]; truncated: boolean } | { ok: false; message: string };

/**
 * Every row of a table, read a page at a time, up to MAX_ROWS. `order` ends
 * with a unique column, so rows that share a timestamp can't swap places
 * between pages and show up twice or not at all. The first page also asks
 * for the full count: reading stops when every row is in, however many rows
 * Supabase returns per request, and `truncated` says when the table holds
 * more than was read.
 */
async function loadAll(
  table: string,
  select: string,
  order: string,
  filters: Record<string, string> = {},
): Promise<AllRows> {
  const rows: Row[] = [];
  let total: number | null = null;
  while (rows.length < MAX_ROWS) {
    const result = await selectRows(
      table,
      new URLSearchParams({
        ...filters,
        select,
        order,
        limit: String(Math.min(BATCH, MAX_ROWS - rows.length)),
        offset: String(rows.length),
      }),
      { count: rows.length === 0 },
    );
    if (!result.ok) return result;
    if (rows.length === 0) total = result.total;
    rows.push(...result.rows);
    if (result.rows.length === 0) break;
    if (total !== null ? rows.length >= total : result.rows.length < BATCH) break;
  }
  return { ok: true, rows, truncated: total !== null ? total > rows.length : rows.length >= MAX_ROWS };
}

type Loaded =
  | { ok: true; rows: Row[]; tagsReady: boolean; truncated: boolean }
  | { ok: false; message: string };

function fail(section: Section, message: string): Loaded {
  console.error(`[internal] reading ${section.table} failed: ${message}`);
  return { ok: false, message: `Couldn't load ${section.title.toLowerCase()} from Supabase.` };
}

/**
 * Every row of a section. `tags` is read when the table has it; before the
 * dashboard migration runs, the list still loads without tags.
 */
async function readSection(section: Section, full: boolean): Promise<Loaded> {
  const columns = new Set(section.listSelect);
  for (const facet of section.facets) {
    columns.add(facet.column);
    if (facet.labelColumn) columns.add(facet.labelColumn);
  }
  const base = full ? "*" : [...columns].join(",");
  const order = `${section.dateColumn}.desc,${section.idColumn}.desc`;
  if (section.tags && !full) {
    const withTags = await loadAll(section.table, `${base},tags`, order);
    if (withTags.ok) return { ...withTags, tagsReady: true };
    if (!missingColumn(withTags.message, "tags")) return fail(section, withTags.message);
  }
  const result = await loadAll(section.table, base, order);
  if (!result.ok) return fail(section, result.message);
  const tagsReady = section.tags && full && result.rows.some((row) => "tags" in row);
  return { ...result, tagsReady };
}

/**
 * A section's list read, kept for a short while across requests: filtering,
 * paging, opening an entry and the Overview all work from the same rows, so
 * they'd otherwise each read the whole table again. Anything that writes to
 * a form table calls sectionsChanged(), which drops it at once; the time
 * limit only covers changes made outside the site. A failed read throws, so
 * it's never kept.
 */
const keptSection = unstable_cache(
  async (key: SectionKey) => {
    const loaded = await readSection(SECTIONS[key], false);
    if (!loaded.ok) throw new Error(loaded.message);
    return loaded;
  },
  ["internal-section"],
  { tags: [SECTIONS_TAG], revalidate: SECTIONS_KEEP_SECONDS },
);

/**
 * The same, read once per request however many parts of a page ask: the
 * hackathons page's tabs and its list share one read instead of two. The
 * full read (every column, for exports) is never kept.
 */
const loadSectionOnce = cache(async (key: SectionKey, full: boolean): Promise<Loaded> => {
  if (full) return readSection(SECTIONS[key], true);
  try {
    return await keptSection(key);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
});

function loadSection(section: Section, full = false): Promise<Loaded> {
  return loadSectionOnce(section.key, full);
}

/**
 * The emails sent to a table's entries from the dashboard (the automatic
 * confirmation left out), newest first, kept like the section reads: the
 * sends call sectionsChanged(), so a mark shows as soon as an email goes.
 * Scheduled emails that were canceled don't count.
 */
const keptSentEmails = unstable_cache(
  async (table: string) => {
    const log = await loadAll(
      "internal_email_log",
      "record_id,template,created_at,resend_id,scheduled_for",
      "created_at.desc,id.desc",
      { source_table: `eq.${table}`, template: "neq.confirmation" },
    );
    if (!log.ok) throw new Error(log.message);
    const canceled = await selectRows<{ resend_id: string }>(
      "email_delivery",
      new URLSearchParams({ select: "resend_id", status: "eq.canceled" }),
    );
    const dropped = new Set(canceled.ok ? canceled.rows.map((row) => row.resend_id) : []);
    return log.rows
      .filter((row) => !(typeof row.resend_id === "string" && dropped.has(row.resend_id)))
      .map((row) => ({
        id: String(row.record_id),
        template: String(row.template),
        at: String(row.created_at),
        scheduledFor: typeof row.scheduled_for === "string" ? row.scheduled_for : null,
      }));
  },
  ["internal-sent-emails"],
  { tags: [SECTIONS_TAG], revalidate: SECTIONS_KEEP_SECONDS },
);

/**
 * Each entry's sent emails, by entry id. Fails quietly to none: the marks
 * and the "already got it" counts are a help, and bulk sends check the log
 * again themselves.
 */
const sentEmailsOnce = cache(async (key: SectionKey): Promise<Map<string, SentEmail[]>> => {
  const byEntry = new Map<string, SentEmail[]>();
  let rows: Awaited<ReturnType<typeof keptSentEmails>>;
  try {
    rows = await keptSentEmails(SECTIONS[key].table);
  } catch (error) {
    console.error(`[internal] reading the email log for ${key} failed: ${error instanceof Error ? error.message : error}`);
    return byEntry;
  }
  const now = Date.now();
  for (const row of rows) {
    const list = byEntry.get(row.id) ?? [];
    list.push({ template: row.template, at: row.at, scheduled: row.scheduledFor !== null && Date.parse(row.scheduledFor) > now });
    byEntry.set(row.id, list);
  }
  return byEntry;
});


export type ListView =
  | {
      ok: true;
      rows: Row[];
      total: number;
      statusCounts: Record<string, number>;
      facets: FacetOptions;
      tags: Option[];
      tagsReady: boolean;
      /** Overdue entries under the other filters, for the Overdue chip. */
      overdue: number;
      /** Everyone matching the filters, for the email button; null past EMAIL_ALL_LIMIT. */
      everyone: ListRecipient[] | null;
      /** The table holds more rows than the dashboard reads (MAX_ROWS). */
      truncated: boolean;
    }
  | { ok: false; message: string };

export async function listView(section: Section, filters: Filters): Promise<ListView> {
  await requireSection(section);
  const [loaded, sent] = await Promise.all([loadSection(section), sentEmailsOnce(section.key)]);
  if (!loaded.ok) return loaded;
  const matching = sortRows(filterRows(loaded.rows, section, filters), section, filters.sort);
  const start = (filters.page - 1) * PAGE_SIZE;
  const others = section.repeatLabel ? repeats(loaded.rows, section) : new Map();
  const now = Date.now();
  return {
    ok: true,
    // Flags for the list: _overdue, _also (this person's other entries)
    // and _emails (what they've been sent, newest first).
    rows: matching.slice(start, start + PAGE_SIZE).map((row) => ({
      ...row,
      _overdue: isOverdue(row, section, now),
      _also: others.get(String(row.id)) ?? [],
      _emails: (sent.get(String(row.id)) ?? []).slice(0, 5),
    })),
    everyone:
      matching.length <= EMAIL_ALL_LIMIT
        ? matching.map((row) => ({
            id: String(row.id),
            name: String(row.name ?? ""),
            email: String(row.email ?? ""),
            program: programOf(section, row),
            sent: [...new Set((sent.get(String(row.id)) ?? []).map((email) => email.template))],
          }))
        : null,
    overdue: section.statuses
      ? filterRows(loaded.rows, section, { ...filters, status: undefined }, "overdue").filter(
          (row) => isOverdue(row, section, now),
        ).length
      : 0,
    total: matching.length,
    statusCounts: section.statuses ? statusCounts(loaded.rows, section, filters) : {},
    facets: facetOptions(loaded.rows, section, filters),
    tags: tagOptions(loaded.rows, section, filters),
    tagsReady: loaded.tagsReady,
    truncated: loaded.truncated,
  };
}

/** The most rows a list or an export reads from one table. */
export const ROW_LIMIT = MAX_ROWS;

/** Rows for the CSV export: the list's filters, or exactly `ids`. */
export async function exportRows(
  section: Section,
  filters: Filters,
  ids: string[],
): Promise<{ ok: true; rows: Row[]; truncated: boolean } | { ok: false; message: string }> {
  await requireSection(section, "export");
  const loaded = await loadSection(section, true);
  if (!loaded.ok) return loaded;
  if (ids.length) {
    const wanted = new Set(ids);
    return {
      ok: true,
      rows: loaded.rows.filter((row) => wanted.has(String(row[section.idColumn]))),
      truncated: loaded.truncated,
    };
  }
  return {
    ok: true,
    rows: sortRows(filterRows(loaded.rows, section, filters), section, filters.sort),
    truncated: loaded.truncated,
  };
}

export type RecordView = {
  record: Row;
  tagsReady: boolean;
  tags: Option[];
  /** Where this entry sits in the filtered list it was opened from. */
  position: { index: number; total: number; prev?: string; next?: string } | null;
};

export async function recordView(
  section: Section,
  id: string,
  filters: Filters,
): Promise<RecordView | null> {
  await requireSection(section);
  if (!UUID_PATTERN.test(id)) return null;
  const [one, loaded] = await Promise.all([
    selectRows(section.table, new URLSearchParams({ select: "*", id: `eq.${id}`, limit: "1" })),
    loadSection(section),
  ]);
  if (!one.ok) {
    console.error(`[internal] reading ${section.table} ${id} failed: ${one.message}`);
    throw new Error("Couldn't load this entry from Supabase.");
  }
  const record = one.rows[0];
  if (!record) return null;
  if (!loaded.ok) return { record, tagsReady: "tags" in record, tags: [], position: null };

  const ids = sortRows(filterRows(loaded.rows, section, filters), section, filters.sort).map(
    (row) => String(row.id),
  );
  const index = ids.indexOf(id);
  return {
    record,
    tagsReady: loaded.tagsReady,
    tags: tagOptions(loaded.rows, section, { ...filters, tags: [] }),
    position:
      index === -1
        ? null
        : { index, total: ids.length, prev: ids[index - 1], next: ids[index + 1] },
  };
}

export type EntryChange = {
  status?: string;
  notes?: string | null;
  addTags?: string[];
  removeTags?: string[];
  /**
   * For a change to one entry: the status, and the notes, the page was
   * showing when the change was made. A page can be minutes old, so the
   * change is only saved if they're still that; otherwise a colleague got
   * there first and nothing of theirs is overwritten.
   */
  statusWas?: string;
  notesWas?: string | null;
};

/** A Postgres array literal for a list of tags: {"Strong fit","Maybe"}. */
function arrayLiteral(values: string[]) {
  return `{${values.map((value) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")}}`;
}

/** How often a tag change is retried when someone else changed the tags first. */
const TAG_ATTEMPTS = 3;

/**
 * Applies one change to up to 200 entries: a status, notes, or tags added or
 * removed. Stamps reviewed_by (skipped while that column doesn't exist yet).
 *
 * Tags are saved with a check that they're still what was read ("only if
 * the tags are still X"), and read again if not, so two people tagging the
 * same entry at once both keep their tag. When the status or notes saved
 * but the tags didn't, the message says so and `saved` is true.
 */
export async function updateEntries(
  section: Section,
  ids: string[],
  change: EntryChange,
): Promise<EntriesResult> {
  try {
    return await applyToEntries(section, ids, change);
  } finally {
    // After the last write, however it ended: lists read fresh rows again.
    sectionsChanged();
  }
}

type EntriesResult =
  | { ok: true; tags?: Record<string, string[]> }
  | {
      ok: false;
      message: string;
      /** Part of the change was saved. */
      saved?: boolean;
      /** Refused because a colleague changed the entry first: the page is out of date. */
      stale?: boolean;
    };

const sameNotes = (a: unknown, b: unknown) => String(a ?? "").trim() === String(b ?? "").trim();

async function applyToEntries(section: Section, ids: string[], change: EntryChange): Promise<EntriesResult> {
  const staff = await requireSection(section, "edit");
  const unique = [...new Set(ids)];
  if (
    !section.statuses ||
    unique.length === 0 ||
    unique.length > 200 ||
    !unique.every((id) => UUID_PATTERN.test(id)) ||
    (change.status !== undefined && !section.statuses.includes(change.status))
  ) {
    return { ok: false, message: "That change isn't valid." };
  }

  const write = async (filters: Record<string, string>, values: Row) => {
    const query = () => new URLSearchParams(filters);
    let result = await updateRows(section.table, query(), { ...values, reviewed_by: staff.email });
    if (!result.ok && missingColumn(result.message, "reviewed_by")) {
      result = await updateRows(section.table, query(), values);
    }
    return result;
  };

  const patch: Row = {};
  if (change.status !== undefined) patch.review_status = change.status;
  if (change.notes !== undefined) patch.review_notes = change.notes;
  const patched = Object.keys(patch).length > 0;
  if (patched) {
    const filters: Record<string, string> = { id: `in.(${unique.join(",")})` };
    // One entry, from a page that says what it was showing: only if it's
    // still that. Changes to many at once say what to make them, whatever
    // they are now.
    const one = unique.length === 1;
    const statusWas =
      one && change.status !== undefined && change.statusWas !== undefined && section.statuses.includes(change.statusWas)
        ? change.statusWas
        : null;
    const checkNotes = one && change.notes !== undefined && change.notesWas !== undefined;
    if (statusWas !== null) filters.review_status = `eq.${statusWas}`;
    const current = async () => {
      const read = await selectRows(
        section.table,
        new URLSearchParams({ select: "review_status,review_notes", id: `eq.${unique[0]}`, limit: "1" }),
      );
      // null: the read failed. `row` null: the entry was deleted.
      return read.ok ? { row: read.rows[0] ?? null } : null;
    };
    if (checkNotes) {
      // Notes are too long to put in the write's own filter: read, then write.
      const now = await current();
      if (!now) return { ok: false, message: "Couldn't save. Try again in a minute." };
      if (!now.row) return { ok: false, stale: true, message: "That entry isn't there any more." };
      if (!sameNotes(now.row.review_notes, change.notesWas) && !sameNotes(now.row.review_notes, change.notes)) {
        return {
          ok: false,
          stale: true,
          message: "Someone else changed these notes while you had this open. Copy what you wrote, reload the page, then add it to theirs.",
        };
      }
    }
    const result = await write(filters, patch);
    if (!result.ok) {
      console.error(`[internal] updating ${section.table} failed: ${result.message}`);
      return { ok: false, message: "Couldn't save. Try again in a minute." };
    }
    if (statusWas !== null && result.count === 0) {
      const now = await current();
      if (!now) return { ok: false, message: "Couldn't save. Try again in a minute." };
      if (!now.row) return { ok: false, stale: true, message: "That entry isn't there any more." };
      // Already what was asked for (a colleague did the same): nothing to say.
      if (now.row.review_status !== change.status) {
        return {
          ok: false,
          stale: true,
          message: `Someone else moved this to ${statusLabel(String(now.row.review_status ?? ""))} while you had it open. Change it again if it should still move.`,
        };
      }
    }
    // A rejected applicant's résumé goes at once (lib/internal/retention.ts).
    // The status stands either way; the daily job retries what's left.
    if (section.key === "jobs" && change.status === "rejected") {
      const dropped = await dropRejectedResumes(unique);
      if (!dropped.ok) console.error(`[internal] dropping rejected résumés failed: ${dropped.message}`);
    }
  }

  const add = (change.addTags ?? []).map(cleanTag).filter((tag): tag is string => !!tag);
  const remove = (change.removeTags ?? []).map((tag) => tag.toLowerCase());
  if (!add.length && !remove.length) return { ok: true };

  const tagsFailed = (message: string) => ({
    ok: false as const,
    message: patched ? `The status and notes were saved, but the tags weren't. ${message}` : message,
    saved: patched,
  });
  const readTags = (wanted: string[]) =>
    selectRows(section.table, new URLSearchParams({ select: "id,tags", id: `in.(${wanted.join(",")})` }));

  let current = await readTags(unique);
  if (!current.ok) {
    console.error(`[internal] reading tags on ${section.table} failed: ${current.message}`);
    return tagsFailed(
      missingColumn(current.message, "tags")
        ? "Tags need the dashboard migration in Supabase first."
        : "Couldn't save the tags. Try again in a minute.",
    );
  }

  const updated: Record<string, string[]> = {};
  let failure: string | null = null;
  for (let attempt = 0; attempt < TAG_ATTEMPTS && current.ok; attempt += 1) {
    // Nothing left to tag (an entry deleted in between leaves no row).
    if (!current.rows.length) return { ok: true, tags: updated };
    // The last try saves whatever it read, so tags that keep changing
    // still end with this change applied.
    const guarded = attempt < TAG_ATTEMPTS - 1;
    const changedUnderneath: string[] = [];
    const results = await Promise.all(
      current.rows.map(async (row) => {
        const id = String(row.id);
        const before = rowTags(row);
        const next = before.filter((tag) => !remove.includes(tag.toLowerCase()));
        for (const tag of add) {
          if (!next.some((existing) => existing.toLowerCase() === tag.toLowerCase())) next.push(tag);
        }
        const kept = next.slice(0, 20);
        updated[id] = kept;
        if (kept.join("\u0000") === before.join("\u0000")) return { ok: true as const };
        // Only if the tags are still what was just read.
        const unchanged = Array.isArray(row.tags) ? `eq.${arrayLiteral(before)}` : "is.null";
        const result = await write({ id: `eq.${id}`, ...(guarded ? { tags: unchanged } : {}) }, { tags: kept });
        if (!guarded) return result;
        // Not saved (changed in between, or the guarded write was refused):
        // goes round again.
        if (!result.ok || result.count === 0) changedUnderneath.push(id);
        return { ok: true as const };
      }),
    );
    const failed = results.find((result) => !result.ok);
    if (failed && !failed.ok) {
      failure = failed.message;
      break;
    }
    if (!changedUnderneath.length) return { ok: true, tags: updated };
    // Someone else changed these in between: read them again and redo.
    current = await readTags(changedUnderneath);
  }
  console.error(`[internal] tagging ${section.table} failed: ${failure ?? (current.ok ? "unknown" : current.message)}`);
  return tagsFailed("Couldn't save the tags. Try again in a minute.");
}

/** A two-minute link to an applicant's résumé PDF. */
export async function resumeUrl(id: string): Promise<string | null> {
  await requireSection(SECTIONS.jobs);
  if (!UUID_PATTERN.test(id)) return null;
  const result = await selectRows(
    SECTIONS.jobs.table,
    new URLSearchParams({ select: "resume_path", id: `eq.${id}`, limit: "1" }),
  );
  const path = result.ok ? result.rows[0]?.resume_path : null;
  if (typeof path !== "string" || !path) return null;
  const signed = await signedFileUrl("job-applications", path, 120);
  if (!signed.ok) {
    console.error(`[internal] signing résumé for ${id} failed: ${signed.message}`);
    return null;
  }
  return signed.url;
}

async function count(table: string, filters: Record<string, string> = {}, column = "*") {
  const result = await selectRows(
    table,
    new URLSearchParams({ select: column, limit: "1", ...filters }),
    { count: true },
  );
  return result.ok ? (result.total ?? 0) : null;
}

/** A pipeline's "New" count for the sidebar, kept like the lists are. */
const keptNewCount = unstable_cache(
  async (table: string) => {
    const total = await count(table, { review_status: "eq.new" }, "id");
    if (total === null) throw new Error(`counting ${table} failed`);
    return total;
  },
  ["internal-new-count"],
  { tags: [SECTIONS_TAG], revalidate: SECTIONS_KEEP_SECONDS },
);

/** "New" entries per pipeline this person can open, for the sidebar. */
export async function awaitingCounts(): Promise<Partial<Record<SectionKey, number>>> {
  const staff = await requireMember();
  const counts = await Promise.all(
    readableSections(staff, PIPELINES).map(
      async (key) => [key, await keptNewCount(SECTIONS[key].table).catch(() => null)] as const,
    ),
  );
  return Object.fromEntries(counts.filter(([, value]) => value !== null));
}

export type PipelineStats = {
  key: SectionKey;
  ok: boolean;
  total: number;
  awaiting: number;
  lastWeek: number;
  /** Entries a day for the last 14 days, oldest first (for the Overview's sparkline). */
  daily: number[];
  overdue: number;
  byStatus: { status: string; count: number }[];
};

export type LatestEntry = {
  section: SectionKey;
  id: string;
  name: string;
  email: string;
  program: string;
  status: string;
  createdAt: string;
};

/**
 * Numbers for the pipelines this person can open (hiring reviewers don't
 * get hackathon registrations, community staff get only those), and the
 * latest entries among them.
 */
export async function overview() {
  const staff = await requireMember();
  // The audiences are admin-only, so nobody else's page even counts them.
  const admin = isAdmin(staff);
  const readable = readableSections(staff, PIPELINES);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const [pipelines, subscribers, partners, latest] = await Promise.all([
    Promise.all(
      readable.map(async (key): Promise<PipelineStats> => {
        const section = SECTIONS[key];
        // The same rows the section's list uses: no read of its own.
        const result = await loadSection(section);
        if (!result.ok) {
          return { key, ok: false, total: 0, awaiting: 0, lastWeek: 0, daily: [], overdue: 0, byStatus: [] };
        }
        const counts = new Map<string, number>();
        for (const row of result.rows) {
          const status = String(row.review_status ?? "new");
          counts.set(status, (counts.get(status) ?? 0) + 1);
        }
        return {
          key,
          ok: true,
          total: result.rows.length,
          awaiting: counts.get("new") ?? 0,
          lastWeek: result.rows.filter((row) => Date.parse(String(row[section.dateColumn])) >= weekAgo)
            .length,
          daily: rollingCounts(
            result.rows.map((row) => row[section.dateColumn]),
            Date.now(),
            24 * 60 * 60 * 1000,
            14,
          ),
          overdue: result.rows.filter((row) => isOverdue(row, section)).length,
          byStatus: (section.statuses ?? []).map((status) => ({
            status,
            count: counts.get(status) ?? 0,
          })),
        };
      }),
    ),
    admin ? count(SECTIONS.subscribers.table) : Promise.resolve(null),
    admin ? count(SECTIONS["partner-pool"].table) : Promise.resolve(null),
    selectRows(
      "submissions",
      new URLSearchParams({
        select: "form,record_id,program,name,email,review_status,created_at",
        // Only the forms behind the sections this person can open.
        form: `in.(${Object.keys(FORM_SECTION).filter((form) => readable.includes(FORM_SECTION[form])).join(",") || "none"})`,
        order: "created_at.desc",
        limit: "8",
      }),
    ),
  ]);
  const entries: LatestEntry[] = latest.ok
    ? latest.rows.flatMap((row) => {
        const section = FORM_SECTION[String(row.form)];
        return section && readable.includes(section)
          ? [
              {
                section,
                id: String(row.record_id),
                name: String(row.name ?? ""),
                email: String(row.email ?? ""),
                program: String(row.program ?? ""),
                status: String(row.review_status ?? ""),
                createdAt: String(row.created_at ?? ""),
              },
            ]
          : [];
      })
    : [];
  return { pipelines, subscribers, partners, latest: entries, latestOk: latest.ok };
}

/** One hackathon's registrations, for its tab, its event page and the home page. */
export type HackathonStats = {
  slug: string;
  name: string;
  /** From data/hackathons.ts; null for a slug that's no longer listed there. */
  startDate: string | null;
  endDate: string | null;
  registrationCloses: string | null;
  /** "open": taking registrations; "upcoming": closed, not over; "past". */
  phase: "open" | "upcoming" | "past" | "unlisted";
  total: number;
  byStatus: Record<string, number>;
  lastWeek: number;
  overdue: number;
};

/**
 * Registrations per hackathon, by status: every hackathon on the site that
 * is taking or has taken registrations, plus any older slug that still has
 * some. Current ones first (by start date), then past ones (latest first).
 */
export async function hackathonBreakdown(): Promise<
  { ok: true; events: HackathonStats[] } | { ok: false; message: string }
> {
  await requireSection(SECTIONS.hackathons);
  const section = SECTIONS.hackathons;
  // The list below the tabs reads the same rows: share that read.
  const result = await loadSection(section);
  if (!result.ok) return { ok: false, message: "Couldn't load the hackathon registrations." };
  const today = todayKey();
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const bySlug = new Map<string, HackathonStats>();
  const blank = (slug: string, name: string): HackathonStats => {
    const listed = HACKATHONS.find((hackathon) => hackathon.slug === slug);
    return {
      slug,
      name: listed?.name ?? name,
      startDate: listed?.startDate ?? null,
      endDate: listed?.endDate ?? null,
      registrationCloses: listed?.registrationCloses ?? null,
      phase: !listed
        ? "unlisted"
        : listed.endDate < today
          ? "past"
          : listed.registrationCloses >= today
            ? "open"
            : "upcoming",
      total: 0,
      byStatus: Object.fromEntries((section.statuses ?? []).map((status) => [status, 0])),
      lastWeek: 0,
      overdue: 0,
    };
  };
  // Hackathons that take registrations on the site (not on Luma or Devpost).
  // Placeholders get a tab only once someone registers for one.
  for (const hackathon of HACKATHONS) {
    if (!hackathon.registerUrl && !hackathon.placeholder) bySlug.set(hackathon.slug, blank(hackathon.slug, hackathon.name));
  }
  for (const row of result.rows) {
    const slug = String(row.hackathon_slug ?? "");
    if (!slug) continue;
    let stats = bySlug.get(slug);
    if (!stats) {
      stats = blank(slug, String(row.hackathon_name ?? slug));
      bySlug.set(slug, stats);
    }
    const status = String(row.review_status ?? "new");
    stats.total += 1;
    stats.byStatus[status] = (stats.byStatus[status] ?? 0) + 1;
    if (Date.parse(String(row.created_at)) >= weekAgo) stats.lastWeek += 1;
    if (isOverdue(row, section)) stats.overdue += 1;
  }
  // Past hackathons nobody registered for (placeholders) aren't worth a tab.
  const events = [...bySlug.values()].filter((event) => event.total > 0 || event.phase === "open" || event.phase === "upcoming");
  const current = events
    .filter((event) => event.phase === "open" || event.phase === "upcoming")
    .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  const past = events
    .filter((event) => event.phase === "past" || event.phase === "unlisted")
    .sort((a, b) => String(b.startDate ?? "").localeCompare(String(a.startDate ?? "")));
  return { ok: true, events: [...current, ...past] };
}

/** Every site registration for one hackathon, oldest first (all columns). */
export async function hackathonRegistrationsFor(
  slug: string,
): Promise<{ ok: true; rows: Row[]; truncated: boolean } | { ok: false; message: string }> {
  await requireSection(SECTIONS.hackathons);
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { ok: true, rows: [], truncated: false };
  const result = await loadAll(SECTIONS.hackathons.table, "*", "created_at.asc,id.asc", {
    hackathon_slug: `eq.${slug}`,
  });
  if (!result.ok) {
    console.error(`[internal] reading ${slug} registrations failed: ${result.message}`);
    return { ok: false, message: "Couldn't load this hackathon's registrations." };
  }
  return result;
}

/**
 * After the event: everyone registered on the site who wasn't checked in
 * (New or Confirmed) becomes a no-show. Returns how many.
 */
export async function markHackathonNoShows(
  slug: string,
): Promise<{ ok: true; count: number } | { ok: false; message: string }> {
  const staff = await requireSection(SECTIONS.hackathons, "edit");
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return { ok: false, message: "Unknown hackathon." };
  const query = () => new URLSearchParams({ hackathon_slug: `eq.${slug}`, review_status: "in.(new,confirmed)" });
  let result = await updateRows(SECTIONS.hackathons.table, query(), {
    review_status: "no_show",
    reviewed_by: staff.email,
  });
  if (!result.ok && missingColumn(result.message, "reviewed_by")) {
    result = await updateRows(SECTIONS.hackathons.table, query(), { review_status: "no_show" });
  }
  if (!result.ok) {
    console.error(`[internal] marking ${slug} no-shows failed: ${result.message}`);
    return { ok: false, message: "Couldn't mark the registrations as no-shows. Try again in a minute." };
  }
  sectionsChanged();
  return { ok: true, count: result.count ?? 0 };
}

export type PlanRecipient = { id: string; name: string; email: string; program: string };

export type PlanStepStatus = PlanStep & {
  /** 10:00 in India on the suggested day (ISO), for "send later". */
  sendAt: string;
  /** Everyone the step is for right now. */
  total: number;
  /** Of them, people it has gone to. */
  sent: number;
  /** Of them, people it's scheduled for (not canceled). */
  scheduled: number;
  nextScheduled: string | null;
  lastSent: string | null;
  /** Who still needs it: the step's people minus sent and scheduled. */
  remaining: PlanRecipient[];
};

/**
 * One hackathon's email plan with each step's progress, from the email log:
 * someone counts as done for a step once its template went to them (or is
 * scheduled to), whoever sent it and from wherever.
 */
export async function hackathonEmailPlan(
  slug: string,
): Promise<{ ok: true; steps: PlanStepStatus[] } | { ok: false; message: string } | null> {
  await requireSection(SECTIONS.hackathons);
  const hackathon = getHackathon(slug);
  if (!hackathon) return null;
  const [registrations, log] = await Promise.all([
    hackathonRegistrationsFor(slug),
    loadAll("internal_email_log", "*", "created_at.desc,id.desc", {
      source_table: `eq.${SECTIONS.hackathons.table}`,
      template: `in.(${PLAN_TEMPLATES.join(",")})`,
    }),
  ]);
  if (!registrations.ok) return registrations;
  if (!log.ok) {
    console.error(`[internal] reading the email log for ${slug} failed: ${log.message}`);
    return { ok: false, message: "Couldn't load which emails went out." };
  }
  const ids = new Set(registrations.rows.map((row) => String(row.id)));
  const now = Date.now();
  const entries = log.rows.filter((row) => ids.has(String(row.record_id)));
  // Scheduled sends someone canceled don't count.
  const pending = entries.filter((row) => typeof row.scheduled_for === "string" && Date.parse(row.scheduled_for) > now);
  const deliveries = await deliveriesFor(pending.map((row) => String(row.resend_id ?? "")).filter(Boolean));
  const canceled = (row: Row) =>
    typeof row.resend_id === "string" && deliveries.get(row.resend_id)?.status === "canceled";

  const steps = emailPlan(hackathon).map((step): PlanStepStatus => {
    const people = registrations.rows.filter((row) => step.audience.includes(String(row.review_status ?? "new")));
    const forStep = entries.filter((row) => row.template === step.template && !canceled(row));
    const sentTo = new Map<string, string>();
    const scheduledFor = new Map<string, string>();
    for (const row of forStep) {
      const id = String(row.record_id);
      const when = typeof row.scheduled_for === "string" ? row.scheduled_for : null;
      if (when && Date.parse(when) > now) scheduledFor.set(id, when);
      else if (!sentTo.has(id)) sentTo.set(id, String(when ?? row.created_at));
    }
    const peopleIds = people.map((row) => String(row.id));
    const sentTimes = peopleIds.flatMap((id) => (sentTo.has(id) ? [sentTo.get(id)!] : [])).sort();
    const scheduledTimes = peopleIds
      .flatMap((id) => (!sentTo.has(id) && scheduledFor.has(id) ? [scheduledFor.get(id)!] : []))
      .sort();
    return {
      ...step,
      sendAt: planSendTime(step.on),
      total: people.length,
      sent: sentTimes.length,
      scheduled: scheduledTimes.length,
      nextScheduled: scheduledTimes[0] ?? null,
      lastSent: sentTimes.at(-1) ?? null,
      remaining: people
        .filter((row) => !sentTo.has(String(row.id)) && !scheduledFor.has(String(row.id)))
        .map((row) => ({
          id: String(row.id),
          name: String(row.name ?? ""),
          email: String(row.email ?? ""),
          program: String(row.hackathon_name ?? hackathon.name),
        })),
    };
  });
  return { ok: true, steps };
}

export type EmailLogEntry = {
  id: string;
  created_at: string;
  template: string;
  subject: string;
  sent_by: string;
  resend_id?: string | null;
  /** When a scheduled email goes (or went) out. */
  scheduled_for?: string | null;
  /** The latest state from Resend's webhook, if any. */
  delivery?: Delivery | null;
};

export type OtherEntry = {
  section: SectionKey;
  id: string;
  program: string;
  status: string;
  createdAt: string;
};

/** Emails sent to one entry from the dashboard, newest first; none on a failed read. */
export async function entryEmails(section: Section, id: string): Promise<EmailLogEntry[]> {
  await requireSection(section);
  if (!UUID_PATTERN.test(id)) return [];
  const log = await selectRows(
    "internal_email_log",
    new URLSearchParams({
      // "*": works before and after the delivery migration adds columns.
      select: "*",
      source_table: `eq.${section.table}`,
      record_id: `eq.${id}`,
      order: "created_at.desc",
      limit: "50",
    }),
  );
  return log.ok ? (log.rows as unknown as EmailLogEntry[]) : [];
}

/**
 * What an entry page shows besides the record: emails sent from the
 * dashboard and the same person's other entries on any form. Each part
 * fails quietly. The résumé isn't here: the page loads it through
 * /jobs/[id]/resume, which checks the session on every fetch.
 */
export async function entryExtras(section: Section, record: Row, emails?: ReturnType<typeof entryEmails>) {
  const staff = await requireSection(section);
  const id = String(record.id);
  const email = String(record.email ?? "").toLowerCase();
  // The email log only needs the id, so a page can start it (entryEmails)
  // while the record itself is still being read.
  const emailLog = emails ?? entryEmails(section, id);
  const sentWithDeliveries = emailLog.then(async (sent) => ({
    sent,
    deliveries: await deliveriesFor(sent.map((entry) => entry.resend_id ?? "").filter(Boolean)),
  }));
  const [{ sent, deliveries }, others, blocked] = await Promise.all([
    sentWithDeliveries,
    email
      ? selectRows(
          "submissions",
          new URLSearchParams({
            select: "form,record_id,program,review_status,created_at",
            email: `eq.${email}`,
            order: "created_at.desc",
            limit: "20",
          }),
        )
      : Promise.resolve({ ok: true as const, rows: [] as Row[], total: 0 }),
    email ? blockedAddresses([email]) : Promise.resolve(new Map<string, Delivery>()),
  ]);
  return {
    emails: sent.map((entry) => ({
      ...entry,
      delivery: entry.resend_id ? (deliveries.get(entry.resend_id) ?? null) : null,
    })),
    /** Set when this address bounced or complained: the senders skip it. */
    blocked: blocked.get(email) ?? null,
    others: others.ok
      ? others.rows.flatMap((row): OtherEntry[] => {
          const target = FORM_SECTION[String(row.form)];
          // Only entries on forms this person may open: a community manager
          // doesn't learn that a participant also applied for a job.
          if (!target || String(row.record_id) === id || !sectionAccess(staff, SECTIONS[target])) return [];
          return [
            {
              section: target,
              id: String(row.record_id),
              program: String(row.program ?? ""),
              status: String(row.review_status ?? ""),
              createdAt: String(row.created_at ?? ""),
            },
          ];
        })
      : [],
  };
}

export type CampusEntry = {
  id: string;
  name: string;
  community: string;
  college: string;
  committee: string;
  turnout: string;
  status: string;
  createdAt: string;
  /** Picked "Financial support" on the form. */
  asksFunding: boolean;
};

/**
 * Campus applications for the Community overview: the newest few, and how
 * many still wait for a first look. Reads the same kept rows as the list.
 */
export async function campusOverview(
  limit = 4,
): Promise<
  | { ok: true; total: number; fresh: number; overdue: number; latest: CampusEntry[] }
  | { ok: false; message: string }
> {
  const section = SECTIONS.campus;
  await requireSection(section);
  const result = await loadSection(section);
  if (!result.ok) return { ok: false, message: "Couldn't load the campus applications." };
  const rows = [...result.rows].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  return {
    ok: true,
    total: rows.length,
    fresh: rows.filter((row) => row.review_status === "new").length,
    overdue: rows.filter((row) => isOverdue(row, section)).length,
    latest: rows.slice(0, limit).map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      community: String(row.community_name ?? ""),
      college: String(row.college ?? ""),
      committee: row.core_team_size === null || row.core_team_size === undefined ? "" : String(row.core_team_size),
      turnout: String(row.event_turnout ?? ""),
      status: String(row.review_status ?? "new"),
      createdAt: String(row.created_at ?? ""),
      asksFunding: Array.isArray(row.support) && row.support.includes("cash"),
    })),
  };
}

export type HackathonSiteOverview = {
  /** People on the waitlist, and how many joined in the last 7 days. */
  waitlist: { total: number; lastWeek: number };
  partners: {
    total: number;
    fresh: number;
    overdue: number;
    latest: { id: string; name: string; org: string; kind: string; status: string; createdAt: string }[];
  };
};

/**
 * The hackathon site's two forms for the Community overview: the waitlist
 * count and the newest partner applications. Reads the same kept rows as the
 * lists.
 */
export async function hackathonSiteOverview(
  limit = 4,
): Promise<({ ok: true } & HackathonSiteOverview) | { ok: false; message: string }> {
  await requireSection(SECTIONS.waitlist);
  const [waitlist, partners] = await Promise.all([loadSection(SECTIONS.waitlist), loadSection(SECTIONS.partners)]);
  if (!waitlist.ok || !partners.ok) {
    return { ok: false, message: "Couldn't load the hackathon waitlist and partner applications." };
  }
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const rows = [...partners.rows].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  return {
    ok: true,
    waitlist: {
      total: waitlist.rows.length,
      lastWeek: waitlist.rows.filter((row) => Date.parse(String(row.created_at ?? "")) >= weekAgo).length,
    },
    partners: {
      total: rows.length,
      fresh: rows.filter((row) => row.review_status === "new").length,
      overdue: rows.filter((row) => isOverdue(row, SECTIONS.partners)).length,
      latest: rows.slice(0, limit).map((row) => ({
        id: String(row.id),
        name: String(row.name ?? ""),
        org: String(row.org_name ?? ""),
        kind: String(row.kind ?? ""),
        status: String(row.review_status ?? "new"),
        createdAt: String(row.created_at ?? ""),
      })),
    },
  };
}
