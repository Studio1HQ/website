import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { queuePipelineReview } from "@/lib/internal/gtm/review-data";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The Monday pipeline review: open leads with no next step, leads waiting a
 * while on a founder, how many wait on one, and what waits for approval,
 * worked out from what the dashboard has (lib/internal/gtm/review.ts). It
 * queues one agent_posts row for the agent's worker to post in the private
 * leads channel, never a second one for the same Monday (IST), and nothing
 * when there is nothing to say. Nothing is emailed. Vercel Cron calls it
 * (vercel.json) with "Authorization: Bearer $CRON_SECRET"; without that env
 * var set, or with the wrong secret, nothing runs.
 */
function allowed(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const SKIPPED = {
  migration: "The GTM tables aren't there yet",
  already: "This week's review is already queued",
  nothing: "Nothing to say this week",
} as const;

export async function GET(request: NextRequest) {
  if (!allowed(request))
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  const result = await queuePipelineReview();
  if (!result.ok) {
    console.error(`[gtm] the pipeline review failed: ${result.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  if (!result.queued) {
    console.log(`[gtm] pipeline review: ${SKIPPED[result.reason]}`);
    return NextResponse.json({
      ok: true,
      queued: false,
      skipped: SKIPPED[result.reason],
    });
  }
  console.log(`[gtm] pipeline review queued (${result.id})`);
  return NextResponse.json({ ok: true, queued: true });
}
