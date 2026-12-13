import { CREDITS } from "@/lib/startup-credits";

// The directory behind /startup-credits, for anyone who wants to cite or reuse it.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      name: "Studio1 free startup and AI credits directory",
      source: "https://www.studio1hq.com/startup-credits",
      license: "CC BY 4.0, please link back to the source",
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
