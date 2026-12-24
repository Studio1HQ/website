"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notify } from "@/lib/internal/notifications/data";
import { requireMember, requireOwner } from "@/lib/internal/session";
import { currentRound, drawNames, join, listGifts, removeGift, reveal, saveEntry, saveGift } from "@/lib/internal/santa/data";
import { canJoinSanta, cleanEntry, cleanGift, santaPhase } from "@/lib/internal/santa/shared";
import { audit } from "@/lib/internal/team/audit";
import { istNow, type TeamResult } from "@/lib/internal/team/shared";

/*
 * Secret Santa changes. Everyone only ever changes their own row (the email
 * comes from the session); the founders draw and reveal. The audit trail says
 * who did what, never the gifts, pairs or addresses.
 */

const NOT_YOURS = { ok: false, message: "Secret Santa is for the Studio1 team." } as const;

/**
 * Runs a change to this year's round, then audits it and refreshes the page.
 * Only from 24 December to 2 January, except the reveal (`late`): it also
 * deletes the addresses, so a founder can still do it afterwards.
 */
async function change(
  actor: string,
  action: string,
  work: (year: number) => Promise<TeamResult>,
  late = false,
): Promise<TeamResult> {
  const current = await currentRound();
  if (!current.ok) return current;
  const { year } = current.round;
  const phase = santaPhase(year, istNow().date);
  if (phase === "before") return { ok: false, message: "Secret Santa opens on 24 December." };
  if (phase === "after" && !late) return { ok: false, message: "Secret Santa closed on 2 January." };
  const result = await work(year);
  if (result.ok) {
    await audit({ actor, area: "santa", action, subject: `Secret Santa ${year}` });
    revalidatePath("/internal/secret-santa");
  }
  return result;
}

/** Joins with a wishlist and address, or changes them before the draw. */
export async function joinSanta(input: unknown): Promise<TeamResult> {
  const staff = await requireMember();
  if (!canJoinSanta(staff.person)) return NOT_YOURS;
  const clean = cleanEntry(input);
  if (!clean.ok) return clean;
  return change(staff.email, "joined", (year) => join(year, staff.email, clean.value));
}

/** The gift for the person they got, after the draw. */
export async function saveSantaGift(input: unknown): Promise<TeamResult> {
  const staff = await requireMember();
  if (!canJoinSanta(staff.person)) return NOT_YOURS;
  const clean = cleanGift(input);
  if (!clean.ok) return clean;
  return change(staff.email, "gift saved", (year) => saveGift(year, staff.email, clean.value));
}

/** Their wishlist and address, which can still change after the draw. */
export async function saveSantaEntry(input: unknown): Promise<TeamResult> {
  const staff = await requireMember();
  if (!canJoinSanta(staff.person)) return NOT_YOURS;
  const clean = cleanEntry(input);
  if (!clean.ok) return clean;
  return change(staff.email, "wishlist saved", (year) => saveEntry(year, staff.email, clean.value));
}

export async function leaveSanta(): Promise<TeamResult> {
  const staff = await requireMember();
  if (!canJoinSanta(staff.person)) return NOT_YOURS;
  return change(staff.email, "left", (year) => removeGift(year, staff.email));
}

/** Tells everyone in the draw, on the bell. */
function tell(actor: string, year: number, title: string, body: string) {
  after(async () => {
    const gifts = await listGifts(year);
    if (!gifts.ok) return;
    const people = gifts.gifts.filter((item) => item.gives_to).map((item) => item.email);
    await notify(people, actor, { kind: "other", title, body, href: "/secret-santa" });
  });
}

export async function drawSanta(): Promise<TeamResult> {
  const staff = await requireOwner();
  return change(staff.email, "drawn", async (year) => {
    const drawn = await drawNames(year);
    if (!drawn.ok) return drawn;
    tell(staff.email, year, "Secret Santa names are drawn", "See who you got and pick their gift");
    return { ok: true, message: `Drawn for ${drawn.count} people` };
  });
}

export async function revealSanta(): Promise<TeamResult> {
  const staff = await requireOwner();
  return change(staff.email, "revealed", async (year) => {
    const result = await reveal(year);
    if (result.ok) tell(staff.email, year, "Secret Santa is revealed", "See who your Santa was");
    return result;
  }, true);
}
