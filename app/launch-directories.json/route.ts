import { LAUNCH } from "@/lib/launch-directories";

// The data behind /launch-directories: every place to launch, checked on its own site.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Studio1 launch directories",
      source: "https://www.studio1hq.com/launch-directories",
      license: "CC BY 4.0, please link back to the source",
      updatedAt: LAUNCH.updatedAt,
      sites: LAUNCH.sites,
    },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400", "Access-Control-Allow-Origin": "*" } },
  );
}
