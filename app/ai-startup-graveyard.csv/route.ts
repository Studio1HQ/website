import { GRAVEYARD } from "@/lib/ai-startup-graveyard";
import { toCsv } from "@/lib/startup-graveyard";

// /ai-startup-graveyard as a spreadsheet: one row per startup, with its source.
export const dynamic = "force-static";

const COLUMNS = ["name", "domain", "oneLiner", "category", "status", "founded", "died", "fundingUsd", "cause", "causeTag", "sourceUrl", "sourceTitle"];

export function GET() {
  return new Response(toCsv(GRAVEYARD.startups, COLUMNS), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="studio1-ai-startup-graveyard.csv"',
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
