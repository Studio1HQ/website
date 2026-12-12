import { randomUUID } from "crypto";
import { NextResponse, after } from "next/server";
import { sendConfirmation } from "@/lib/confirmation-email";
import { looksAutomated } from "@/lib/form-guard";
import { hackathonName } from "@/lib/hackathon-forms";
import { preflight, withCors } from "@/lib/hackathon-cors";
import { validateWaitlistEntry } from "@/lib/hackathon-waitlist";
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
 * The hackathon waitlist (Builder House site, posted cross-origin), saved to
 * hackathon_waitlist (supabase/migrations). One row per (hackathon, email):
 * joining again answers { ok: true, already: true } and sends nothing.
 * Without Supabase configured, development logs the entry and production
 * refuses, so nothing is silently dropped.
 */
async function join(request: Request) {
  if (!(await networkWithinLimit("hackathon-waitlist", request))) {
    return NextResponse.json({ error: TOO_MANY_FROM_NETWORK }, { status: 429 });
  }

  const parsed = await readJsonBody(request, 16 * 1024);
  if (!parsed.ok) {
    return parsed.reason === "too-large"
      ? NextResponse.json({ error: "That request is too long." }, { status: 413 })
      : NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const body = parsed.value;

  // Bots get a normal-looking success and nothing is saved.
  if (looksAutomated({ honeypot: body.website, fillMs: body.fillMs })) {
    return NextResponse.json({ ok: true });
  }

  const result = validateWaitlistEntry(body);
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
    name: values.name,
    email: values.email,
    role: values.role,
    organisation: values.organisation || null,
    city: values.city || null,
    source: values.source || null,
    ref: values.ref || null,
    contact_consent: values.contactConsent,
    email_updates: values.emailUpdates,
  };

  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[hackathon-waitlist] entry (Supabase not configured) ${JSON.stringify(row)}`,
      );
      return NextResponse.json({ ok: true, already: false, stored: false });
    }
    return NextResponse.json(
      { error: "The waitlist isn't open yet. Please try again a little later." },
      { status: 503 },
    );
  }

  const id = randomUUID();
  const saved = await insertRow("hackathon_waitlist", { id, ...row });
  // The unique index (hackathon, lower(email)) turns a repeat away: they're
  // already on the list, so no second row, email or alert.
  if (!saved.ok && saved.duplicate) {
    return NextResponse.json({ ok: true, already: true });
  }
  if (!saved.ok) {
    console.error("[hackathon-waitlist] insert failed", saved.message);
    return NextResponse.json(
      { error: "We couldn't save that. Try again in a minute." },
      { status: 502 },
    );
  }
  // The dashboard keeps its lists for a moment: show this one straight away.
  sectionsChanged();

  const event = hackathonName(values.hackathon);
  after(() =>
    sendConfirmation("waitlist", {
      id,
      name: values.name,
      email: values.email,
      // The event's name from our own list, never text the person typed.
      program: event,
    }),
  );
  after(() =>
    alertNewEntry({
      form: "waitlist",
      id,
      name: values.name,
      points: [
        ["Event", event],
        ["Role", values.role],
        ["City", values.city],
      ],
    }),
  );
  return NextResponse.json({ ok: true, already: false });
}

export async function POST(request: Request) {
  return withCors(request, await join(request));
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
