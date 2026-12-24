import "server-only";
import { callRpc, deleteRows, selectRows, updateRows, upsertRows } from "@/lib/supabase-server";
import { notify } from "@/lib/internal/notifications/data";
import { NOTICE_PEOPLE_LIMIT, type Notice } from "@/lib/internal/notifications/shared";
import { isMissingTable, type TeamResult } from "@/lib/internal/team/shared";
import {
  MIN_PEOPLE,
  SANTA_MIGRATION_HINT,
  type GiftInput,
  type SantaEntry,
  type SantaGift,
  type SantaRound,
} from "@/lib/internal/santa/shared";

/**
 * Reads and writes Secret Santa. No session checks here: the page and
 * actions do those first. The database itself refuses anyone joining or
 * leaving once names are drawn (secret_santa_guard). Server only.
 */

const ROUNDS = "secret_santa";
const GIFTS = "secret_santa_gifts";

function failed(message: string, doing: string): { ok: false; message: string } {
  if (isMissingTable(message) || message.includes("PGRST202")) return { ok: false, message: SANTA_MIGRATION_HINT };
  if (message.includes("santa_closed")) return { ok: false, message: "That's closed now. Reload to see where it's at." };
  if (message.includes("santa_too_few")) return { ok: false, message: `It takes at least ${MIN_PEOPLE} people to draw.` };
  console.error(`[santa] ${doing} failed`, message);
  return { ok: false, message: "That didn't work. Try again in a minute." };
}

type Failed = { ok: false; message: string };

/**
 * A save or a leave locks that person's row and then the round; the draw and
 * the reveal lock the round and then every row. Landing in the same instant
 * they can wait on each other, and Postgres ends one of them ("40P01",
 * deadlock detected) with nothing changed. Sending that one again is safe:
 * it either goes through or is told the round has moved on.
 */
async function retried<T extends { ok: boolean; message?: string }>(work: () => Promise<T>): Promise<T> {
  let result = await work();
  for (let tries = 0; tries < 2 && !result.ok && result.message?.includes("40P01"); tries++) result = await work();
  return result;
}

/** The latest round (the migration adds 2026's). */
export async function currentRound(): Promise<{ ok: true; round: SantaRound } | Failed> {
  const result = await selectRows<SantaRound>(
    ROUNDS,
    new URLSearchParams({ select: "year,stage", order: "year.desc", limit: "1" }),
  );
  if (!result.ok) return failed(result.message, "reading the round");
  return result.rows[0] ? { ok: true, round: result.rows[0] } : { ok: false, message: SANTA_MIGRATION_HINT };
}

/** Every row with who it goes to: secret, so only ever pass it through santaView. */
export async function listGifts(year: number): Promise<{ ok: true; gifts: SantaGift[] } | Failed> {
  const result = await selectRows<SantaGift>(
    GIFTS,
    new URLSearchParams({ select: "email,wishes,address,note,gift,price,link,gives_to", year: `eq.${year}`, limit: "500" }),
  );
  return result.ok ? { ok: true, gifts: result.rows } : failed(result.message, "reading the gifts");
}

const mine = (year: number, email: string) => new URLSearchParams({ year: `eq.${year}`, email: `eq.${email}` });

/** Before the draw: joins, or changes the entry of someone already in. */
export async function join(year: number, email: string, entry: SantaEntry): Promise<TeamResult> {
  const saved = await retried(() =>
    upsertRows(GIFTS, [{ year, email, ...entry, updated_at: new Date().toISOString() }], { onConflict: "year,email" }),
  );
  return saved.ok ? { ok: true, message: "Saved, you're in" } : failed(saved.message, "joining");
}

/** After the draw: what I'm giving the person I got. */
export async function saveGift(year: number, email: string, gift: GiftInput): Promise<TeamResult> {
  const query = mine(year, email);
  query.set("gives_to", "not.is.null");
  const saved = await retried(() => updateRows(GIFTS, query, { ...gift, updated_at: new Date().toISOString() }, "email"));
  if (!saved.ok) return failed(saved.message, "saving a gift");
  return saved.count ? { ok: true, message: "Gift saved" } : { ok: false, message: "You can pick a gift once names are drawn." };
}

/** After the draw: my wishlist and address can still change. */
export async function saveEntry(year: number, email: string, entry: SantaEntry): Promise<TeamResult> {
  const saved = await retried(() =>
    updateRows(GIFTS, mine(year, email), { ...entry, updated_at: new Date().toISOString() }, "email"),
  );
  if (!saved.ok) return failed(saved.message, "saving a wishlist");
  return saved.count ? { ok: true, message: "Saved" } : { ok: false, message: "You're not in this one." };
}

export async function removeGift(year: number, email: string): Promise<TeamResult> {
  const removed = await retried(() => deleteRows(GIFTS, mine(year, email), "email"));
  return removed.ok ? { ok: true, message: "You're out" } : failed(removed.message, "leaving");
}

export async function drawNames(year: number): Promise<{ ok: true; count: number } | Failed> {
  const drawn = await retried(() => callRpc<number>("secret_santa_draw", { p_year: year }));
  return drawn.ok ? { ok: true, count: drawn.data } : failed(drawn.message, "drawing names");
}

/** Shows everyone the pairs, and deletes the addresses. */
export async function reveal(year: number): Promise<TeamResult> {
  const done = await retried(() => callRpc<boolean>("secret_santa_reveal", { p_year: year }));
  if (!done.ok) return failed(done.message, "revealing");
  // False before the draw and after the reveal alike (a second founder's click, an old tab).
  return done.data ? { ok: true, message: "Revealed" } : { ok: false, message: "There's nothing to reveal right now. Reload to see where it's at." };
}

/** Rings the bell for everyone in `to`: a notice takes NOTICE_PEOPLE_LIMIT people, so a bigger team goes in batches. */
export async function tellEveryone(to: readonly string[], actor: string, notice: Notice) {
  for (let from = 0; from < to.length; from += NOTICE_PEOPLE_LIMIT)
    await notify(to.slice(from, from + NOTICE_PEOPLE_LIMIT), actor, notice);
}

/** Marks the round announced; true only the first time, so the team is told once. */
export async function markAnnounced(year: number): Promise<boolean> {
  const saved = await updateRows(
    ROUNDS,
    new URLSearchParams({ year: `eq.${year}`, announced_at: "is.null" }),
    { announced_at: new Date().toISOString() },
    "year",
  );
  if (!saved.ok) console.error(`[santa] marking the round announced failed: ${saved.message}`);
  return saved.ok && saved.count > 0;
}
