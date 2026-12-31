import { CREDITS } from "@/lib/startup-credits";

// The data behind /startup-credits; the directory's filters load it.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Studio1 free startup and AI credits directory",
      source: "https://www.studio1hq.com/startup-credits",
      ...CREDITS,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
