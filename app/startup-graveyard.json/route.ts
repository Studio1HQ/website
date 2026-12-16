import { GRAVEYARD } from "@/lib/ai-startup-graveyard";
import { GOOGLE_GRAVEYARD, STARTUP_GRAVEYARD } from "@/lib/startup-graveyard";

// The data behind /startup-graveyard, with a source for every entry.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Studio1 startup graveyard",
      source: "https://www.studio1hq.com/startup-graveyard",
      license: "CC BY 4.0, please link back to the source",
      updatedAt: STARTUP_GRAVEYARD.updatedAt,
      startups: STARTUP_GRAVEYARD.startups,
      aiEra: GRAVEYARD.startups,
      google: GOOGLE_GRAVEYARD.products,
    },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400", "Access-Control-Allow-Origin": "*" } },
  );
}
