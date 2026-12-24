import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { notify } from "@/lib/internal/notifications/data";
import { currentRound, markAnnounced } from "@/lib/internal/santa/data";
import { canJoinSanta, santaPhase } from "@/lib/internal/santa/shared";
import { listPeople } from "@/lib/internal/team/people";
import { istNow } from "@/lib/internal/team/shared";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Teases the team on the bell, from 24 December, that there's something
 * special in the sidebar (Secret Santa's row), without saying what. It
 * runs at 9:30 AM and 8 PM India time until the 31st, in case one was missed,
 * but the round is marked so the bell only rings once. Vercel Cron calls it
 * (vercel.json) with "Authorization: Bearer $CRON_SECRET".
 */
function allowed(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!allowed(request)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const [current, people] = await Promise.all([currentRound(), listPeople({ activeOnly: true })]);
  if (!current.ok || !people.ok) return NextResponse.json({ ok: false }, { status: 500 });
  const { year, stage } = current.round;
  const due = stage === "open" && santaPhase(year, istNow().date) === "open";
  if (!due || !(await markAnnounced(year))) return NextResponse.json({ ok: true, told: 0 });
  const team = people.people.filter(canJoinSanta).map((person) => person.email);
  await notify(team, "", {
    kind: "other",
    title: "There's something special in the sidebar",
    body: "Go and find it",
    // Home, not the page itself: finding the row is the fun.
    href: "/",
  });
  return NextResponse.json({ ok: true, told: team.length });
}
