import { NextResponse } from "next/server";
import { requireCommunity } from "@/lib/internal/session";
import { seesMoney } from "@/lib/internal/community/visibility";
import { billUrl } from "@/lib/internal/community/bills";

/**
 * A cost's uploaded bill: redirects to a two-minute signed link, so a PDF
 * opens in the browser's own viewer. Community managers only, like the
 * costs themselves.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const staff = await requireCommunity();
  const url = seesMoney(staff.community) ? await billUrl((await params).id) : null;
  if (!url) {
    return new NextResponse("Bill not found.", {
      status: 404,
      headers: { "cache-control": "no-store" },
    });
  }
  return NextResponse.redirect(url, {
    status: 303,
    headers: { "cache-control": "no-store" },
  });
}
