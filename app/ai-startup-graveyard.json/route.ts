import { GRAVEYARD } from "@/lib/ai-startup-graveyard";

// The data behind /ai-startup-graveyard, with a source for every entry.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Studio1 AI startup graveyard",
      source: "https://www.studio1hq.com/ai-startup-graveyard",
      license: "CC BY 4.0, please link back to the source",
      ...GRAVEYARD,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
