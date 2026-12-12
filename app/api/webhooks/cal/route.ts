import { NextResponse } from "next/server";
import {
  findOrgForBooking,
  upsertLeadFromBooking,
} from "@/lib/internal/inbound/data";
import {
  MAX_CAL_BODY_BYTES,
  parseCalWebhook,
  verifyCalSignature,
} from "@/lib/internal/inbound/webhooks";
import { notify } from "@/lib/internal/notifications/data";
import { readCapped } from "@/lib/internal/team/inbound";
import { OWNERS } from "@/lib/internal/roles";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Cal.com's booking webhooks (Cal.com -> Settings -> Developer -> Webhooks,
 * pointing here, with the secret in CAL_WEBHOOK_SECRET). Cal.com signs the
 * raw body with HMAC-SHA256 in X-Cal-Signature-256; without the secret set,
 * or with a wrong signature, the answer is a bare 401 and nothing is read.
 *
 *   BOOKING_CREATED, BOOKING_RESCHEDULED  the booker becomes a lead
 *     (lib/internal/inbound/data.ts, upsertLeadFromBooking)
 *     When the founders have switched it on (Settings), an Outreach
 *     prospect that booked from one of its own contacts' exact address
 *     moves into Inbound, and the founders get a bell notice.
 *     Any other booking that names a company already on file and not
 *     inbound changes nothing there: the founders get a bell notice asking
 *     who it is instead.
 *   MEETING_ENDED  the founders get a bell notice asking for call notes
 *   anything else  acknowledged and ignored
 *
 * Nothing from the request is ever echoed back.
 */

/** Plain text for a notice: the attendee typed these, so they are one short line. */
const oneLine = (value: string) =>
  value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, 120);

const OK = () => NextResponse.json({ ok: true });

export async function POST(request: Request) {
  const secret = process.env.CAL_WEBHOOK_SECRET;
  if (!secret) return new Response(null, { status: 401 });

  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_CAL_BODY_BYTES)
    return new Response(null, { status: 413 });
  const bytes = await readCapped(request, MAX_CAL_BODY_BYTES).catch(() => null);
  if (!bytes) return new Response(null, { status: 413 });
  const raw = new TextDecoder().decode(bytes);
  if (
    !verifyCalSignature(raw, request.headers.get("x-cal-signature-256"), secret)
  ) {
    return new Response(null, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return OK();
  }
  const parsed = parseCalWebhook(body);
  if (!parsed.ok) return OK();
  const { booking } = parsed;

  if (
    booking.trigger === "BOOKING_CREATED" ||
    booking.trigger === "BOOKING_RESCHEDULED"
  ) {
    const result = await upsertLeadFromBooking(booking);
    if (!result.ok) {
      console.error(`[cal webhook] saving a booking failed: ${result.message}`);
      return new Response(null, { status: 500 });
    }
    const bookedBy = `Booked by ${oneLine(booking.attendeeName)} (${oneLine(booking.attendeeEmail)}).`;
    if (result.needsPerson) {
      // The booker's email is unverified and the company is not an inbound
      // lead, so nothing was changed. Without this a person never hears of it.
      await notify([...OWNERS], "webhook:cal", {
        kind: "call",
        title: "A booking names a company that is already on file",
        body: `${result.needsPerson.orgName}. ${bookedBy} Nothing was changed. Please confirm who this is.${result.needsPerson.movable ? " If it is them, use Move to Inbound on its page." : ""}`,
        href: `/outreach/${result.needsPerson.orgId}`,
      });
    } else if (result.movedFromOutreach) {
      await notify([...OWNERS], "webhook:cal", {
        kind: "call",
        title: "A prospect booked a call and is now in Inbound",
        body: `${result.movedFromOutreach.orgName}. ${bookedBy} It was in Outreach and moved over by itself.${result.queued ? " The agent has started on it." : ""}`,
        href: `/inbound/${result.movedFromOutreach.orgId}`,
      });
    }
    return OK();
  }

  if (booking.trigger === "MEETING_ENDED") {
    const org = await findOrgForBooking(booking);
    if (!org || org === "error") return OK();
    await notify([...OWNERS], "webhook:cal", {
      kind: "call",
      title: "A call just ended: add your notes",
      body: org.name,
      href: `/inbound/${org.id}`,
    });
  }
  return OK();
}
