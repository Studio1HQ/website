import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runSignalsJob } from "@/lib/internal/gtm/prospects";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The daily signals job for watched Outreach prospects
 * (lib/internal/gtm/prospects.ts, runSignalsJob): hiring signals from the
 * DevRel jobs board, one bell notice per company for strong signals (the
 * founders and the company's owner; never an email), and, while the
 * founders have the watch setting on, a few signal checks queued for the
 * agent. Nothing is sent outside Studio1. Vercel Cron calls it
 * (vercel.json) with "Authorization: Bearer $CRON_SECRET"; without that env
 * var set, or with the wrong secret, nothing runs. Before the GTM
 * migration it does nothing and says so.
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
  const result = await runSignalsJob();
  if (!result.ok) {
    console.error(`[gtm] the signals job failed: ${result.message}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  if (!result.ready) {
    console.warn(
      "[gtm] signals job skipped: run supabase/migrations/20261201100000_agent_gtm.sql first",
    );
    return NextResponse.json({ ok: true, ready: false });
  }
  console.log(
    `[gtm] signals: ${result.hiring} new hiring, ${result.notices} notices, ${result.queued} checks queued${result.watchOn ? "" : " (the watch setting is off)"}`,
  );
  return NextResponse.json({
    ok: true,
    ready: true,
    hiring: result.hiring,
    notices: result.notices,
    queued: result.queued,
  });
}
