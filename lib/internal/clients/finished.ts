import "server-only";
import { cache } from "react";
import { selectRows, updateRows } from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/community/data";
import { linkIn, type FinishedTask } from "@/lib/internal/clients/overview";
import {
  addDays,
  todayKey,
  type ActionResult,
} from "@/lib/internal/clients/schema";

/**
 * Finished tasks carrying a client's tag, for the Clients pages: the last
 * day something was done for each client, and the tasks nobody has looked
 * at as pieces yet. Reading them changes nothing; a client manager picks
 * the ones that count (addFinishedTasks). No session checks here. Server
 * only.
 */

const TASKS = "team_tasks";
/** How far back "last work" looks. */
const LOOK_BACK_DAYS = 90;

export const CHECKS_MIGRATION_HINT =
  "Leaving tasks out needs a migration (supabase/migrations/20261228120000_client_pause_and_checked_tasks.sql). Run it in Supabase first.";

type Row = {
  id: string;
  title: string | null;
  email: string | null;
  notes: string | null;
  status: string;
  done_on: string | null;
  engagement_id: string | null;
  deliverable_id: string | null;
  client_checked_at?: string | null;
};

function taskFrom(row: Row): FinishedTask[] {
  if (row.status !== "done" || !row.done_on || !row.engagement_id) return [];
  return [
    {
      id: row.id,
      title: row.title?.trim() || "Untitled",
      email: (row.email ?? "").toLowerCase(),
      done_on: row.done_on.slice(0, 10),
      engagement_id: row.engagement_id,
      deliverable_id: row.deliverable_id,
      checked: Boolean(row.client_checked_at),
      link: linkIn(row.notes),
    },
  ];
}

export type FinishedTasks = {
  ok: boolean;
  rows: FinishedTask[];
  /** The migration has run, so tasks can be left out for good. */
  canLeaveOut: boolean;
};

/** Every finished client task of the last three months, newest first. One read per request. */
export const finishedTasks = cache(async (): Promise<FinishedTasks> => {
  const result = await selectRows<Row>(
    TASKS,
    new URLSearchParams({
      // "*": client_checked_at isn't there before its migration.
      select: "*",
      status: "eq.done",
      engagement_id: "not.is.null",
      done_on: `gte.${addDays(todayKey(), -LOOK_BACK_DAYS)}`,
      order: "done_on.desc,id.asc",
      limit: "5000",
    }),
  );
  if (!result.ok) {
    if (!isMissingTable(result.message))
      console.error(
        `[clients] reading finished tasks failed: ${result.message}`,
      );
    return { ok: false, rows: [], canLeaveOut: false };
  }
  return {
    ok: true,
    rows: result.rows.flatMap(taskFrom),
    canLeaveOut:
      result.rows.length > 0 && "client_checked_at" in result.rows[0],
  };
});

/** These finished tasks, read fresh (for the save). */
export async function finishedTasksById(
  ids: readonly string[],
): Promise<FinishedTask[] | null> {
  const result = await selectRows<Row>(
    TASKS,
    new URLSearchParams({
      select: "*",
      id: `in.(${ids.join(",")})`,
      limit: "500",
    }),
  );
  if (!result.ok) {
    console.error(`[clients] reading tasks to add failed: ${result.message}`);
    return null;
  }
  return result.rows.flatMap(taskFrom);
}

/** Ties a finished task to the piece it became. False when someone else just did. */
export async function tieTask(
  id: string,
  deliverableId: string,
): Promise<boolean> {
  const result = await updateRows(
    TASKS,
    new URLSearchParams({
      id: `eq.${id}`,
      status: "eq.done",
      deliverable_id: "is.null",
    }),
    { deliverable_id: deliverableId },
  );
  if (!result.ok)
    console.error(`[clients] tying task ${id} failed: ${result.message}`);
  return result.ok && result.count > 0;
}

/** Marks finished tasks as looked at: not a piece for the client. */
export async function markChecked(
  ids: readonly string[],
  engagementIds: readonly string[],
  by: string,
): Promise<ActionResult> {
  const result = await updateRows(
    TASKS,
    new URLSearchParams({
      id: `in.(${ids.join(",")})`,
      engagement_id: `in.(${engagementIds.join(",")})`,
      status: "eq.done",
      deliverable_id: "is.null",
    }),
    { client_checked_at: new Date().toISOString(), client_checked_by: by },
  );
  if (!result.ok) {
    if (/PGRST204|42703|client_checked/.test(result.message))
      return { ok: false, message: CHECKS_MIGRATION_HINT };
    console.error(`[clients] leaving tasks out failed: ${result.message}`);
    return { ok: false, message: "Couldn't save. Try again in a minute." };
  }
  return { ok: true };
}
