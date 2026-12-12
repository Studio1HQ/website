import "server-only";
import { deleteRows, inList, removeFiles, selectRows, updateRows, upsertRows } from "@/lib/supabase-server";

/**
 * A rejected applicant's résumé PDF is deleted as soon as they're marked
 * Rejected (dropRejectedResumes, called from updateEntries in data.ts); the
 * entry itself stays, without it.
 *
 * How long a rejected job application is kept. After this many days without
 * a change, the daily job (app/api/cron/purge-rejected, scheduled in
 * vercel.json) deletes it for good: the row, its résumé (if one is still
 * there) and the log of emails sent to that applicant.
 *
 * Their email address and name are kept (kept_contacts) for future
 * mailings until they unsubscribe, with what they ticked for "email me
 * about future roles": only people who opted in are on the mailing list.
 * Nothing is deleted unless the contact was saved first.
 *
 * The clock is the entry's `updated_at`, which every edit stamps: changing
 * the status, tags or notes. So an application goes 15 days after it was
 * last touched while rejected, never sooner, and moving it out of Rejected
 * saves it.
 */
export const REJECTED_RETENTION_DAYS = 15;

const TABLE = "job_applications";
const RESUME_BUCKET = "job-applications";
export const KEPT_CONTACTS = "kept_contacts";

type Due = { id: string; resume_path: string | null; email: string | null; name?: string | null; email_updates: boolean | null; created_at?: string | null };

/** One kept contact per address: opted in if any of their entries was, earliest date first seen. */
function contactsFrom(rows: Due[], keptAt: string) {
  const byEmail = new Map<string, { email: string; name: string; form: string; first_seen: string; kept_at: string; email_updates: boolean }>();
  for (const row of rows) {
    const email = String(row.email ?? "").trim().toLowerCase();
    if (!email.includes("@")) continue;
    const seen = row.created_at ?? keptAt;
    const before = byEmail.get(email);
    byEmail.set(email, {
      email,
      name: before?.name || String(row.name ?? "").trim().slice(0, 120),
      form: "job",
      first_seen: before && before.first_seen < seen ? before.first_seen : seen,
      kept_at: keptAt,
      email_updates: Boolean(before?.email_updates) || row.email_updates === true,
    });
  }
  return [...byEmail.values()];
}
/** Rows per pass; the job loops, so a backlog still clears in one run. */
const BATCH = 100;
const MAX_PASSES = 10;

/** Entries last changed before this instant are old enough to go. */
export function retentionCutoff(now = new Date(), days = REJECTED_RETENTION_DAYS) {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

export type PurgeResult = { ok: true; deleted: number; files: number } | { ok: false; deleted: number; message: string };

export type DropResult = { ok: true; files: number } | { ok: false; files: number; message: string };

/**
 * Deletes the résumé PDF of rejected applications, those in `ids` or all of
 * them, and clears the link to it. The entries stay. No session check: the
 * callers (updateEntries, the daily job) have done it.
 */
export async function dropRejectedResumes(ids?: string[]): Promise<DropResult> {
  if (ids && ids.length === 0) return { ok: true, files: 0 };
  let files = 0;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const query = new URLSearchParams({
      select: "id,resume_path",
      review_status: "eq.rejected",
      // Not blank: the column can't be null, so a dropped résumé is "".
      resume_path: "neq.",
      limit: String(BATCH),
    });
    if (ids) query.set("id", inList(ids));
    const due = await selectRows<Pick<Due, "id" | "resume_path">>(TABLE, query);
    if (!due.ok) return { ok: false, files, message: due.message };
    const rows = due.rows.filter((row) => row.resume_path);
    if (rows.length === 0) break;

    // The files first: a link to a file that's gone shows as no résumé,
    // while a file nothing links to would never be found again.
    const paths = rows.map((row) => row.resume_path as string);
    if (!(await removeFiles(RESUME_BUCKET, paths))) {
      return { ok: false, files, message: `couldn't delete ${paths.length} résumé file(s)` };
    }
    files += paths.length;
    // Cleared even if someone moved the entry out of Rejected meanwhile:
    // its file is gone either way. Blank, not null: the column requires a
    // value, and every reader takes "" as no résumé.
    const cleared = await updateRows(TABLE, new URLSearchParams({ id: inList(rows.map((row) => String(row.id))) }), {
      resume_path: "",
    });
    if (!cleared.ok) return { ok: false, files, message: `résumés deleted, but their links weren't cleared: ${cleared.message}` };
    if (cleared.count === 0 || due.rows.length < BATCH) break;
  }
  return { ok: true, files };
}

/**
 * Deletes rejected job applications past the retention time. No session
 * check: only the cron route calls this, after checking its secret.
 */
export async function purgeRejectedApplications(now = new Date()): Promise<PurgeResult> {
  const cutoff = retentionCutoff(now);
  let deleted = 0;
  let files = 0;

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    const due = await selectRows<Due>(
      TABLE,
      new URLSearchParams({
        select: "id,resume_path,email,name,email_updates,created_at",
        review_status: "eq.rejected",
        updated_at: `lt.${cutoff}`,
        order: "updated_at.asc",
        limit: String(BATCH),
      }),
    );
    if (!due.ok) return { ok: false, deleted, message: due.message };
    if (due.rows.length === 0) break;

    // Keep the contacts first. Someone already kept stays as they are, so
    // an address that has unsubscribed since isn't opted back in.
    const kept = await upsertRows(KEPT_CONTACTS, contactsFrom(due.rows, now.toISOString()), { onConflict: "email", keepExisting: true });
    if (!kept.ok) return { ok: false, deleted, message: `couldn't keep the contacts, so nothing was deleted: ${kept.message}` };

    const ids = due.rows.map((row) => String(row.id));

    // Someone who unsubscribed between the read above and the upsert: their
    // unsubscribe found no kept contact to remove yet, so the one just kept
    // carries a stale yes. Their entries are read again now that the contact
    // exists (an unsubscribe from here on removes it itself), and it goes for
    // anyone no longer opted in, whether or not their entry is deleted below.
    const address = (row: { email?: string | null }) => String(row.email ?? "").trim().toLowerCase();
    const saidYes = new Set(due.rows.filter((row) => row.email_updates === true).map(address));
    if (saidYes.size) {
      const fresh = await selectRows<Pick<Due, "email" | "email_updates">>(
        TABLE,
        new URLSearchParams({ select: "email,email_updates", id: inList(ids) }),
      );
      if (!fresh.ok) return { ok: false, deleted, message: `couldn't check who's still opted in, so nothing was deleted: ${fresh.message}` };
      const seen = new Set(fresh.rows.map(address));
      const stillYes = new Set(fresh.rows.filter((row) => row.email_updates === true).map(address));
      const withdrew = [...saidYes].filter((email) => email && seen.has(email) && !stillYes.has(email));
      if (withdrew.length) {
        const undone = await deleteRows(KEPT_CONTACTS, new URLSearchParams({ email: inList(withdrew), email_updates: "eq.true" }), "email");
        if (!undone.ok) return { ok: false, deleted, message: `couldn't drop contacts that unsubscribed, so nothing was deleted: ${undone.message}` };
      }
    }

    // The status and date are checked again in the delete itself, so an
    // entry someone moved out of Rejected a moment ago is left alone. The
    // delete hands back exactly the rows that went, as they were then: the
    // clean-up below works from those, with nothing to read again.
    const gone = await deleteRows<Pick<Due, "id" | "resume_path">>(
      TABLE,
      new URLSearchParams({ id: inList(ids), review_status: "eq.rejected", updated_at: `lt.${cutoff}` }),
      "id,resume_path",
    );
    if (!gone.ok) return { ok: false, deleted, message: gone.message };
    deleted += gone.count;

    const paths = gone.rows.map((row) => row.resume_path).filter((path): path is string => typeof path === "string" && path !== "");
    if (await removeFiles(RESUME_BUCKET, paths)) files += paths.length;
    // The rows are gone, so a later run can't find these again: name them.
    else console.error(`[retention] résumé files left in ${RESUME_BUCKET}, remove by hand: ${paths.join(", ")}`);

    // Best effort: the emails sent to them (needs the delete grant from
    // 20261115110000_retention.sql; without it the log rows just stay).
    if (gone.rows.length) {
      const log = await deleteRows(
        "internal_email_log",
        new URLSearchParams({ source_table: `eq.${TABLE}`, record_id: inList(gone.rows.map((row) => String(row.id))) }),
      );
      if (!log.ok) console.warn(`[retention] email log rows kept: ${log.message}`);
    }
    if (gone.count === 0 || due.rows.length < BATCH) break;
  }
  return { ok: true, deleted, files };
}
