import "server-only";
import { isMissingTable } from "@/lib/internal/community/data";
import {
  countWaitingDrafts,
  listFilesToApprove,
  type GtmLoad,
} from "@/lib/internal/gtm/drafts";
import {
  OPEN_LEAD_STAGES,
  mondayOf,
  pipelineReview,
  reviewIsEmpty,
  reviewPostBody,
  type PipelineReview,
  type ReviewLead,
} from "@/lib/internal/gtm/review";
import {
  INBOUND_SOURCES,
  LEAD_EVENT_KINDS,
  toAgentEvent,
} from "@/lib/internal/inbound/schema";
import {
  deleteRows,
  inList,
  insertRow,
  selectRows,
} from "@/lib/supabase-server";

/**
 * What the pipeline review reads, and the Monday job that queues it as a
 * post. Server only, with the service client:
 *   - the Overview calls loadPipelineReview after checking the person may
 *     use Inbound (the drafts and files counts are the founders' only, and
 *     the Overview only shows them to the founders);
 *   - app/api/cron/gtm-review calls queuePipelineReview after its secret
 *     check.
 * Leads are read with their own columns only: no money, no mail text.
 */

export const POSTS_TABLE = "agent_posts";
/** Who queues the Monday post. */
export const REVIEW_CRON = "cron:review";

const LEAD_ERROR = "Couldn't load the leads just now. Reload in a minute.";

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

/**
 * Every open inbound lead with its events: the lead kinds only, read by
 * the leads' ids, like the board, the lead page and My day. A prospect kit
 * run before a company moved to Inbound (its report waits on a founder to
 * approve the first message) never shows as waiting here; the review drops
 * any such event again (leadEvents).
 */
export async function loadOpenLeads(): Promise<GtmLoad<ReviewLead[]>> {
  const orgs = await selectRows<{
    id: string;
    name: string;
    stage: string;
    created_at: string;
    follow_up_on: string | null;
  }>(
    "outreach_orgs",
    new URLSearchParams({
      select: "id,name,stage,created_at,follow_up_on",
      source: `in.(${INBOUND_SOURCES.join(",")})`,
      stage: `in.(${OPEN_LEAD_STAGES.join(",")})`,
      order: "name.asc,id.asc",
      limit: "1000",
    }),
  );
  if (!orgs.ok) {
    const missing = isMissingTable(orgs.message);
    if (!missing)
      console.error(`[gtm] reading open leads failed: ${orgs.message}`);
    return { ok: false, missing, message: LEAD_ERROR };
  }
  const byOrg = new Map<string, ReviewLead>(
    orgs.rows.map((org) => [
      org.id,
      {
        id: org.id,
        name: org.name,
        stage: org.stage,
        created_at: org.created_at,
        follow_up_on: org.follow_up_on ?? null,
        events: [],
      },
    ]),
  );
  for (const part of chunks([...byOrg.keys()], 100)) {
    const events = await selectRows<Record<string, unknown>>(
      "agent_events",
      new URLSearchParams({
        select:
          "id,org_id,kind,status,created_at,finished_at,waiting_items,next_items",
        org_id: inList(part),
        kind: inList([...LEAD_EVENT_KINDS]),
        order: "created_at.desc",
        limit: "5000",
      }),
    );
    if (!events.ok) {
      const missing = isMissingTable(events.message);
      if (!missing)
        console.error(`[gtm] reading lead events failed: ${events.message}`);
      return { ok: false, missing, message: LEAD_ERROR };
    }
    for (const row of events.rows) {
      const event = toAgentEvent(row);
      byOrg.get(event.org_id)?.events.push(event);
    }
  }
  return { ok: true, value: [...byOrg.values()] };
}

/**
 * Drafts waiting and files not yet approved to send, for the founders.
 * Null where it couldn't be read; `missing` when the GTM tables aren't
 * there yet.
 */
export async function approvalCounts(): Promise<{
  drafts: number | null;
  files: number | null;
  missing: boolean;
}> {
  // Replaced drafts (a newer one of the same name came in) don't count.
  const [drafts, files] = await Promise.all([
    countWaitingDrafts(),
    listFilesToApprove(),
  ]);
  return {
    drafts: drafts.ok ? drafts.count : null,
    files: files.ok ? files.value.length : null,
    missing: !drafts.ok && drafts.missing,
  };
}

/** The review as it stands now (the Overview's live card). */
export async function loadPipelineReview(
  options: { counts: boolean; now?: Date } = { counts: false },
): Promise<GtmLoad<PipelineReview>> {
  const now = options.now ?? new Date();
  const [leads, counts] = await Promise.all([
    loadOpenLeads(),
    options.counts
      ? approvalCounts()
      : Promise.resolve({ drafts: 0, files: 0, missing: false }),
  ]);
  if (!leads.ok) return leads;
  return {
    ok: true,
    value: pipelineReview({
      leads: leads.value,
      drafts: counts.drafts,
      files: counts.files,
      now,
    }),
  };
}

/** Midnight IST at the start of this IST day ("YYYY-MM-DD"), as an ISO time. */
function istMidnight(day: string) {
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

export type ReviewRun =
  | { ok: true; queued: true; id: string }
  | { ok: true; queued: false; reason: "migration" | "already" | "nothing" }
  | { ok: false; message: string };

/** The reviews already queued for the week starting `monday`, oldest first. */
async function postsThisWeek(monday: string) {
  const query = new URLSearchParams({
    select: "id,created_at",
    kind: "eq.pipeline_review",
    order: "created_at.asc,id.asc",
    limit: "10",
  });
  query.append("created_at", `gte.${istMidnight(monday)}`);
  query.append(
    "created_at",
    `lt.${new Date(Date.parse(istMidnight(monday)) + 7 * 24 * 60 * 60 * 1000).toISOString()}`,
  );
  return selectRows<{ id: string; created_at: string }>(POSTS_TABLE, query);
}

/**
 * The Monday job: one agent_posts row (kind pipeline_review, queued) for
 * the worker to post in the private leads channel. Never a second one for
 * the same week (Monday, IST): a run that finds one already does nothing,
 * and if two runs insert at once the later one takes its own row back out.
 * Nothing is queued when there is nothing to say, or before the migration.
 */
export async function queuePipelineReview(
  now = new Date(),
): Promise<ReviewRun> {
  const monday = mondayOf(now);
  const existing = await postsThisWeek(monday);
  if (!existing.ok) {
    if (isMissingTable(existing.message))
      return { ok: true, queued: false, reason: "migration" };
    return { ok: false, message: `reading posts failed: ${existing.message}` };
  }
  if (existing.rows.length)
    return { ok: true, queued: false, reason: "already" };

  const [leads, counts] = await Promise.all([
    loadOpenLeads(),
    approvalCounts(),
  ]);
  if (counts.missing) return { ok: true, queued: false, reason: "migration" };
  if (!leads.ok)
    return { ok: false, message: `reading leads failed: ${leads.message}` };
  const review = pipelineReview({
    leads: leads.value,
    drafts: counts.drafts,
    files: counts.files,
    now,
  });
  if (reviewIsEmpty(review))
    return { ok: true, queued: false, reason: "nothing" };

  const id = crypto.randomUUID();
  const inserted = await insertRow(POSTS_TABLE, {
    id,
    kind: "pipeline_review",
    created_by: REVIEW_CRON,
    body: reviewPostBody(review),
    status: "queued",
  });
  if (!inserted.ok) {
    if (isMissingTable(inserted.message))
      return { ok: true, queued: false, reason: "migration" };
    return {
      ok: false,
      message: `queueing the review failed: ${inserted.message}`,
    };
  }

  // Two runs at the same moment: the first row stays, the later one goes.
  const after = await postsThisWeek(monday);
  if (after.ok && after.rows.length > 1 && after.rows[0].id !== id) {
    const removed = await deleteRows(
      POSTS_TABLE,
      new URLSearchParams({ id: `eq.${id}`, status: "eq.queued" }),
    );
    if (!removed.ok)
      console.error(
        `[gtm] taking back a second review failed: ${removed.message}`,
      );
    return { ok: true, queued: false, reason: "already" };
  }
  return { ok: true, queued: true, id };
}
