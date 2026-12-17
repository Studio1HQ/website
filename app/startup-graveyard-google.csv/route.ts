import { GOOGLE_GRAVEYARD, toCsv } from "@/lib/startup-graveyard";

// /startup-graveyard/google as a spreadsheet: one row per product, with its source.
export const dynamic = "force-static";

const COLUMNS = ["name", "oneLiner", "type", "ai", "launched", "died", "scheduled", "replacedBy", "sourceUrl", "sourceTitle"];

export function GET() {
  return new Response(toCsv(GOOGLE_GRAVEYARD.products, COLUMNS), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="studio1-google-shutdowns.csv"',
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
