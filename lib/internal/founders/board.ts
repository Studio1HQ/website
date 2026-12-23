import "server-only";
import { deleteRows, insertRow, selectRows, updateRows } from "@/lib/supabase-server";
import { isMissingTable, type TeamResult } from "@/lib/internal/team/shared";
import {
  FOUNDERS_MIGRATION_HINT,
  sortItems,
  type FounderItem,
  type ItemInput,
  type Stage,
} from "@/lib/internal/founders/shared";

/**
 * Reads and writes the founders' board. No session checks here: the page and
 * actions call requireOwner first. Server only.
 */

const TABLE = "founders_board";

const failed = (message: string, doing: string): { ok: false; message: string } => {
  if (isMissingTable(message)) return { ok: false, message: FOUNDERS_MIGRATION_HINT };
  console.error(`[founders] ${doing} failed`, message);
  return { ok: false, message: "Couldn't save. Try again in a minute." };
};

export async function loadBoard(): Promise<
  { ok: true; items: FounderItem[] } | { ok: false; missing: boolean; message: string }
> {
  const result = await selectRows<FounderItem>(
    TABLE,
    new URLSearchParams({ select: "*", order: "position.asc", limit: "1000" }),
  );
  if (!result.ok)
    return {
      ok: false,
      missing: isMissingTable(result.message),
      message: isMissingTable(result.message) ? FOUNDERS_MIGRATION_HINT : "Couldn't load the board. Reload.",
    };
  return {
    ok: true,
    items: sortItems(result.rows.map((row) => ({ ...row, tags: row.tags ?? [], position: Number(row.position) || 0 }))),
  };
}

export async function addItem(item: ItemInput, position: number, by: string): Promise<TeamResult> {
  const saved = await insertRow(TABLE, { ...item, position, created_by: by, updated_by: by });
  return saved.ok ? { ok: true, message: "Added" } : failed(saved.message, "adding an item");
}

export async function changeItem(id: string, item: ItemInput, by: string): Promise<TeamResult> {
  const saved = await updateRows(TABLE, new URLSearchParams({ id: `eq.${id}` }), {
    ...item,
    updated_by: by,
    updated_at: new Date().toISOString(),
  });
  if (!saved.ok) return failed(saved.message, "saving an item");
  return saved.count ? { ok: true, message: "Saved" } : { ok: false, message: "That item was deleted. Reload." };
}

export async function moveItem(id: string, stage: Stage, position: number, by: string): Promise<TeamResult> {
  const saved = await updateRows(TABLE, new URLSearchParams({ id: `eq.${id}` }), {
    stage,
    position,
    updated_by: by,
    updated_at: new Date().toISOString(),
  });
  if (!saved.ok) return failed(saved.message, "moving an item");
  return saved.count ? { ok: true } : { ok: false, message: "That item was deleted. Reload." };
}

export async function removeItem(id: string): Promise<TeamResult> {
  const removed = await deleteRows(TABLE, new URLSearchParams({ id: `eq.${id}` }));
  return removed.ok ? { ok: true, message: "Deleted" } : failed(removed.message, "deleting an item");
}
