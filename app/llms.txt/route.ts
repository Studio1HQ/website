import { buildLlmsTxt } from "@/lib/llms";

// Generated from the case studies and blog posts, so new ones appear on their own.
export const dynamic = "force-static";

export async function GET() {
  return new Response(buildLlmsTxt(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
