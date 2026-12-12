import { randomUUID } from "crypto";
import { NextResponse, after } from "next/server";
import { sendConfirmation } from "@/lib/confirmation-email";
import { looksAutomated } from "@/lib/form-guard";
import { hackathonName } from "@/lib/hackathon-forms";
import { preflight, withCors } from "@/lib/hackathon-cors";
import {
  partnerKindLabel,
  validatePartnerApplication,
} from "@/lib/hackathon-partner-application";
import { sectionsChanged } from "@/lib/internal/section-cache";
import { alertNewEntry } from "@/lib/internal/slack";
import { readJsonBody } from "@/lib/read-body";
import {
  TOO_MANY_FOR_ADDRESS,
  TOO_MANY_FROM_NETWORK,
  addressWithinLimit,
  networkWithinLimit,
} from "@/lib/rate-limit";
import { insertRow, isSupabaseConfigured } from "@/lib/supabase-server";

/**
 * Partner applications from the hackathon site (sponsors, community and
 * chapter partners), saved to hackathon_partner_applications
 * (supabase/migrations). Several applications per email are fine; the
 * address and network limits stop floods. Without Supabase configured,
 * development logs the entry and production refuses.
 */
async function apply(request: Request) {
  if (!(await networkWithinLimit("hackathon-partners", request))) {
    return NextResponse.json({ error: TOO_MANY_FROM_NETWORK }, { status: 429 });
  }

  const parsed = await readJsonBody(request, 32 * 1024);
  if (!parsed.ok) {
    return parsed.reason === "too-large"
      ? NextResponse.json({ error: "That application is too long." }, { status: 413 })
      : NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const body = parsed.value;

  // Bots get a normal-looking success and nothing is saved.
  if (looksAutomated({ honeypot: body.website, fillMs: body.fillMs })) {
    return NextResponse.json({ ok: true });
  }

  const result = validatePartnerApplication(body);
  if (!result.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", fields: result.errors },
      { status: 400 },
    );
  }

  const { values } = result;
  // Counted per inbox ("+tags" ignored), before anything is stored.
  if (!(await addressWithinLimit(values.email))) {
    return NextResponse.json({ error: TOO_MANY_FOR_ADDRESS }, { status: 429 });
  }
  const row = {
    hackathon_slug: values.hackathon,
    kind: values.kind,
    org_name: values.orgName,
    org_url: values.orgUrl || null,
    name: values.contactName,
    email: values.email,
    contact_role: values.contactRole || null,
    phone: values.phone || null,
    audience: values.audience || null,
    message: values.message,
    contact_consent: values.contactConsent,
    email_updates: values.emailUpdates,
  };

  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[hackathon-partners] application (Supabase not configured) ${JSON.stringify(row)}`,
      );
      return NextResponse.json({ ok: true, stored: false });
    }
    return NextResponse.json(
      { error: "Online applications aren't connected yet. Please try again a little later." },
      { status: 503 },
    );
  }

  const id = randomUUID();
  const saved = await insertRow("hackathon_partner_applications", { id, ...row });
  if (!saved.ok) {
    console.error("[hackathon-partners] insert failed", saved.message);
    return NextResponse.json(
      { error: "We couldn't save your application. Try again in a minute." },
      { status: 502 },
    );
  }
  // The dashboard keeps its lists for a moment: show this one straight away.
  sectionsChanged();

  const event = hackathonName(values.hackathon);
  after(() =>
    sendConfirmation("partners", {
      id,
      name: values.contactName,
      email: values.email,
      // The event's name from our own list, never the organisation or
      // message they typed.
      program: event,
    }),
  );
  after(() =>
    alertNewEntry({
      form: "partners",
      id,
      name: values.contactName,
      points: [
        ["Event", event],
        ["Kind", partnerKindLabel(values.kind)],
      ],
    }),
  );
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  return withCors(request, await apply(request));
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
