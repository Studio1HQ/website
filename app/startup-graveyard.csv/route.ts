import { STARTUP_GRAVEYARD, toCsv } from "@/lib/startup-graveyard";

// /startup-graveyard as a spreadsheet: one row per startup, with its source.
export const dynamic = "force-static";

const COLUMNS = ["name", "domain", "oneLiner", "category", "ai", "status", "founded", "died", "fundingUsd", "cause", "causeTag", "sourceUrl", "sourceTitle"];

export function GET() {
  return new Response(toCsv(STARTUP_GRAVEYARD.startups, COLUMNS), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="studio1-startup-graveyard.csv"',
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
