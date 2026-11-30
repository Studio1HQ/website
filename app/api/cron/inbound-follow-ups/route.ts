import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { FOLLOW_UP_CRON, queueDueFollowUps } from "@/lib/internal/inbound/data";
import { notify } from "@/lib/internal/notifications/data";
import { OWNERS } from "@/lib/internal/roles";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The daily follow-up job for Inbound: every lead at Proposal whose
 * follow-up date is today or earlier (IST) gets one follow_up_due event,
 * so the agent drafts a short nudge for a founder to send, and its date is
 * cleared so it can't fire twice (lib/internal/inbound/data.ts,
 * queueDueFollowUps). The founders get one bell notice per lead. Nothing is
 * emailed or sent. Vercel Cron calls it (vercel.json) with
 * "Authorization: Bearer $CRON_SECRET"; without that env var set, or with
 * the wrong secret, nothing runs.
 */
function allowed(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!allowed(request))
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await queueDueFollowUps();
  if (!result.ok) {
    console.error(`[inbound] queueing follow-ups failed: ${result.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  for (const lead of result.queued) {
    await notify([...OWNERS], FOLLOW_UP_CRON, {
      kind: "other",
      title: `Follow-up is due for ${lead.name}`,
      body: "No reply since the proposal. The agent is drafting a short follow-up for you to send.",
      href: `/inbound/${lead.id}`,
    });
  }
  console.log(
    `[inbound] follow-ups: ${result.queued.length} queued, ${result.cleared} cleared after a reply, ${result.skipped} left for later, ${result.failed} failed`,
  );
  return NextResponse.json({
    ok: true,
    queued: result.queued.length,
    cleared: result.cleared,
    skipped: result.skipped,
    failed: result.failed,
  });
}
