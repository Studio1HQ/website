import "server-only";
import { firstName } from "@/lib/first-name";
import { logEmails, recordAccepted, sendKey } from "@/lib/email-delivery";
import {
  sendBatch,
  sendMail,
  type MailMessage,
  type MailStream,
} from "@/lib/mailer";
import { updateRows } from "@/lib/supabase-server";
import { unsubscribeHeaders, unsubscribeUrl } from "@/lib/unsubscribe";
import {
  fillTemplate,
  renderEmail,
  senderName,
  unfilledParts,
} from "@/lib/internal/email-templates";
import {
  MONTHLY_EMAILS,
  campaignEmailsToday,
  emailsThisMonth,
  loadCampaign,
  sendPlan,
} from "@/lib/internal/mail/data";
import {
  DEFAULT_REASON,
  starterFor,
  type MailCampaign,
} from "@/lib/internal/mail/schema";
import { staffName, type Staff } from "@/lib/internal/session";

/**
 * Sending a campaign. The browser calls sendStep again and again until it
 * says done, so a big list never outlives one request and the page can show
 * how far it got. Each step takes the campaign's lock (two tabs never send
 * at once), works out who's still to get it from the log, and sends up to
 * STEP emails in batches of 100.
 *
 * Nobody gets a campaign twice: whoever is in the log for it is left out,
 * and each batch's Resend idempotency key is made from its recipients, so a
 * step retried after a timeout gets Resend's first answer instead of a
 * second send. Unsubscribed, bounced and complained addresses are skipped.
 * Every email carries List-Unsubscribe (these are updates, which
 * unsubscribing really does stop).
 */

const STEP = 300;
const BATCH = 100;
/** Resend allows a couple of requests a second; keep well under it. */
const PAUSE_MS = 700;
const LOCK_MS = 90_000;
/**
 * The most campaign emails one teammate can send in 24 hours: two full sends
 * to today's list. Campaigns skip the hourly cap on single emails
 * (lib/email-delivery.ts), so this is their brake on a runaway or stolen
 * session.
 */
const DAILY_CAP_PER_SENDER = 12_000;

export type StepResult =
  | {
      ok: true;
      done: boolean;
      sent: number;
      remaining: number;
      skipped: number;
      waitMs?: number;
      warning?: string;
    }
  | { ok: false; message: string };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function streamOf(
  campaign: Pick<MailCampaign, "stream">,
): MailStream | undefined {
  return campaign.stream === "hackathons" ? "hackathons" : undefined;
}

/** The checks a campaign's text has to pass before anything goes. */
export function campaignProblem(
  campaign: Pick<MailCampaign, "subject" | "body" | "tags" | "reason">,
) {
  if (!campaign.tags.length)
    return "Pick the tags of the people to send it to.";
  if (!campaign.subject.trim()) return "Add a subject.";
  if (!campaign.body.trim()) return "Write the email first.";
  const unfilled = unfilledParts(
    `${campaign.subject}\n${campaign.body}\n${campaign.reason}`,
  );
  if (unfilled.length) return `Fill in "[${unfilled[0]}]" before sending.`;
  return null;
}

/** One person's copy of a campaign. */
export async function campaignMessage(
  campaign: Pick<
    MailCampaign,
    "name" | "subject" | "body" | "starter" | "reason"
  >,
  person: { email: string; name: string | null },
  sender: { email: string; name: string },
  options: { test?: boolean } = {},
): Promise<MailMessage> {
  const starter = starterFor(campaign.starter);
  const vars = {
    first_name: firstName(person.name ?? ""),
    program: campaign.name,
    sender: sender.name,
  };
  const unsubscribe = await unsubscribeUrl(person.email);
  const { html, text } = renderEmail({
    body: fillTemplate(campaign.body, vars),
    reason: campaign.reason.trim() || starter.reason || DEFAULT_REASON,
    unsubscribeUrl: unsubscribe,
    banner: starter.banner,
    section: starter.section,
  });
  const subject = fillTemplate(campaign.subject, vars);
  return {
    to: person.email,
    subject: options.test ? `[Test] ${subject}` : subject,
    html,
    text,
    replyTo: sender.email,
    headers: unsubscribeHeaders(unsubscribe),
  };
}

/** Sends the campaign to the signed-in person only, with their own name filled in. Nothing is logged. */
export async function sendTest(staff: Staff, campaign: MailCampaign) {
  const problem = campaignProblem({ ...campaign, tags: ["test"] });
  if (problem) return { ok: false as const, message: problem };
  const message = await campaignMessage(
    campaign,
    { email: staff.email, name: staffName(staff) },
    { email: staff.email, name: senderName(staff.email) },
    { test: true },
  );
  try {
    await sendMail(message, streamOf(campaign));
    return { ok: true as const, to: staff.email };
  } catch (error) {
    console.error("[mail] test send failed", error);
    return {
      ok: false as const,
      message: "Resend didn't accept the test. Check the Resend dashboard.",
    };
  }
}

/** One step of sending (see the top of this file). `scheduledFor` only counts on the first step, from a draft. */
export async function sendStep(
  staff: Staff,
  campaignId: string,
  scheduledFor?: string,
): Promise<StepResult> {
  const loaded = await loadCampaign(campaignId);
  if (!loaded.ok)
    return {
      ok: false,
      message: "Couldn't load the campaign. Try again in a minute.",
    };
  const campaign = loaded.campaign;
  if (!campaign) return { ok: false, message: "That campaign is gone." };
  if (campaign.status === "sent")
    return { ok: true, done: true, sent: 0, remaining: 0, skipped: 0 };
  const problem = campaignProblem(campaign);
  if (problem) return { ok: false, message: problem };

  // Take the lock: only a campaign nobody holds (or whose holder went quiet).
  const now = new Date();
  const lock = await updateRows(
    "mail_campaigns",
    new URLSearchParams({
      id: `eq.${campaign.id}`,
      status: "in.(draft,sending)",
      or: `(lock_until.is.null,lock_until.lt."${now.toISOString()}")`,
    }),
    {
      status: "sending",
      lock_until: new Date(now.getTime() + LOCK_MS).toISOString(),
      sent_by: campaign.sent_by ?? staff.email,
      started_at: campaign.started_at ?? now.toISOString(),
      ...(campaign.status === "draft"
        ? { scheduled_for: scheduledFor ?? null }
        : {}),
      updated_at: now.toISOString(),
    },
  );
  if (!lock.ok)
    return {
      ok: false,
      message: "Couldn't start sending. Try again in a minute.",
    };
  if (lock.count === 0)
    return {
      ok: false,
      message:
        "This campaign is already being sent from another tab or by someone else.",
    };
  const release = (patch: Record<string, unknown> = {}) =>
    updateRows(
      "mail_campaigns",
      new URLSearchParams({ id: `eq.${campaign.id}` }),
      {
        lock_until: null,
        updated_at: new Date().toISOString(),
        ...patch,
      },
    );

  const at =
    campaign.status === "draft"
      ? scheduledFor
      : (campaign.scheduled_for ?? undefined);
  // A schedule that has come round while sending: the rest go now.
  const scheduledAt =
    at && Date.parse(at) > Date.now() + 60_000 ? at : undefined;

  const plan = await sendPlan(campaign);
  if (!plan.ok) {
    await release();
    return {
      ok: false,
      message:
        "Couldn't work out who's still to get it. Try again in a minute.",
    };
  }
  const skipped = plan.unsubscribed + plan.blocked + plan.duplicate;
  if (plan.pending.length === 0) {
    await release({ status: "sent", finished_at: new Date().toISOString() });
    return { ok: true, done: true, sent: 0, remaining: 0, skipped };
  }

  // The plan's monthly emails: stop before going past them.
  const used = await emailsThisMonth();
  const room = used === null ? STEP : Math.max(0, MONTHLY_EMAILS - used);
  if (room === 0) {
    await release();
    return {
      ok: false,
      message: `That's the plan's ${MONTHLY_EMAILS.toLocaleString("en-IN")} emails for the last 30 days. Sending stopped.`,
    };
  }

  const mine = await campaignEmailsToday(staff.email);
  const myRoom =
    mine === null ? STEP : Math.max(0, DAILY_CAP_PER_SENDER - mine);
  if (myRoom === 0) {
    await release();
    return {
      ok: false,
      message: `You've sent ${DAILY_CAP_PER_SENDER.toLocaleString("en-IN")} campaign emails in the last 24 hours, the most one person can. Press Send again tomorrow to finish; nobody gets it twice.`,
    };
  }

  const take = plan.pending.slice(0, Math.min(STEP, room, myRoom));
  const sender = { email: staff.email, name: senderName(staff.email) };
  let sent = 0;
  for (let index = 0; index < take.length; index += BATCH) {
    const people = take.slice(index, index + BATCH);
    const messages = await Promise.all(
      people.map((person) => campaignMessage(campaign, person, sender)),
    );
    const key = sendKey({
      sender: staff.email,
      table: "mail_contacts",
      ids: people.map((person) => person.id),
      subject: campaign.subject,
      body: campaign.body,
      extra: [campaign.id, scheduledAt],
    });
    let resendIds: (string | null)[];
    try {
      resendIds = await sendBatch(messages, key, streamOf(campaign), {
        scheduledAt,
      });
    } catch (error) {
      const message = String(error);
      await release();
      if (/Resend 429/.test(message)) {
        return {
          ok: true,
          done: false,
          sent,
          remaining: plan.pending.length - sent,
          skipped,
          waitMs: 3000,
        };
      }
      console.error("[mail] campaign batch failed", error);
      return {
        ok: false,
        message:
          "Resend didn't accept the emails. Sending stopped: check the Resend dashboard, then press Continue.",
      };
    }
    await recordAccepted(
      people.map((person, at) => ({
        resendId: resendIds[at] ?? null,
        to: person.email,
      })),
      scheduledAt ? "scheduled" : "sent",
    );
    const logged = await logEmails(
      people.map((person, at) => ({
        source_table: "mail_contacts",
        record_id: person.id,
        to_email: person.email.toLowerCase(),
        template: `campaign:${campaign.starter}`,
        subject: messages[at].subject,
        sent_by: staff.email,
        resend_id: resendIds[at] ?? null,
        scheduled_for: scheduledAt ?? null,
        campaign_id: campaign.id,
      })),
    );
    sent += people.length;
    if (!logged.ok) {
      // Without the log the next step would pick them again; Resend's key
      // would still stop a resend for 24 hours, but stop here and say so.
      console.error(`[mail] logging campaign emails failed: ${logged.message}`);
      await release();
      return {
        ok: false,
        message: `${sent} emails went, but they couldn't be written to the log. Don't press Continue: tell Arindam.`,
      };
    }
    if (index + BATCH < take.length) await sleep(PAUSE_MS);
  }

  const remaining = plan.pending.length - sent;
  await release(
    remaining === 0
      ? { status: "sent", finished_at: new Date().toISOString() }
      : {},
  );
  return { ok: true, done: remaining === 0, sent, remaining, skipped };
}
