import "server-only";
import { BLOCKING_STATUSES, type DeliveryStatus } from "@/lib/email-delivery";
import { callRpc, inList, selectRows } from "@/lib/supabase-server";
import { FORM_TABLES } from "@/lib/unsubscribe";
import {
  MAX_AUDIENCE,
  starterFor,
  tagArray,
  type CampaignTotals,
  type MailCampaign,
  type MailContact,
  type RecipientState,
} from "@/lib/internal/mail/schema";

type Failure = { ok: false; message: string };

/** PostgREST hands back at most 1,000 rows a request: read page by page. */
export async function selectAll<T>(
  table: string,
  query: URLSearchParams,
  pageSize = 1000,
  max = 50_000,
) {
  const rows: T[] = [];
  for (let offset = 0; offset < max; offset += pageSize) {
    const page = new URLSearchParams(query);
    page.set("limit", String(pageSize));
    page.set("offset", String(offset));
    const found = await selectRows<T>(table, page);
    if (!found.ok) return found;
    rows.push(...found.rows);
    if (found.rows.length < pageSize) break;
  }
  return { ok: true as const, rows };
}

/** Values in pieces small enough for an `in.(…)` filter in a URL. */
export function chunks<T>(items: T[], size: number) {
  const out: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    out.push(items.slice(index, index + size));
  return out;
}

export type TagCount = { tag: string; contacts: number };

/** Every tag with how many people have it. */
export async function loadTags(): Promise<
  { ok: true; rows: TagCount[] } | Failure
> {
  const found = await callRpc<{ tag: string; contacts: number | string }[]>(
    "mail_tag_counts",
    {},
  );
  if (!found.ok) return found;
  return {
    ok: true,
    rows: (found.data ?? []).map((row) => ({
      tag: row.tag,
      contacts: Number(row.contacts),
    })),
  };
}

export const CONTACTS_PAGE = 100;

/** Plain characters only: PostgREST's or=(…) reads commas, parentheses and quotes. */
function searchTerm(q: string | undefined) {
  return (q ?? "")
    .replace(/[^\p{L}\p{N}@._+ -]/gu, "")
    .trim()
    .slice(0, 80);
}

/** One page of people, searched by address or name, with any of `tags`. */
export async function loadContacts(
  options: { q?: string; tags?: string[]; page?: number } = {},
): Promise<{ ok: true; rows: MailContact[]; total: number } | Failure> {
  const query = new URLSearchParams({
    select: "*",
    order: "created_at.desc,id.desc",
    limit: String(CONTACTS_PAGE),
    offset: String(((options.page ?? 1) - 1) * CONTACTS_PAGE),
  });
  const term = searchTerm(options.q);
  if (term) query.set("or", `(email.ilike."*${term}*",name.ilike."*${term}*")`);
  if (options.tags?.length) query.set("tags", `ov.${tagArray(options.tags)}`);
  const found = await selectRows<MailContact>("mail_contacts", query, {
    count: true,
  });
  if (!found.ok) return found;
  return {
    ok: true,
    rows: found.rows,
    total: found.total ?? found.rows.length,
  };
}

/** How many people there are in all. */
export async function countContacts() {
  const counted = await selectRows(
    "mail_contacts",
    new URLSearchParams({ select: "id", limit: "1" }),
    { count: true },
  );
  return counted.ok ? (counted.total ?? 0) : null;
}

type AudienceMember = Pick<MailContact, "id" | "email" | "name" | "tags">;

/** Everyone with any of `tags` and none of `exclude`, in a fixed order (sends go out in it). */
export async function audience(tags: string[], exclude: string[] = []) {
  if (!tags.length) return { ok: true as const, rows: [] as AudienceMember[] };
  const found = await selectAll<AudienceMember>(
    "mail_contacts",
    new URLSearchParams({
      select: "id,email,name,tags",
      tags: `ov.${tagArray(tags)}`,
      order: "created_at.asc,id.asc",
    }),
    1000,
    MAX_AUDIENCE,
  );
  if (!found.ok) return found;
  const skip = new Set(exclude);
  return {
    ok: true as const,
    rows: found.rows.filter((row) => !row.tags.some((tag) => skip.has(tag))),
  };
}

export async function loadCampaigns(): Promise<
  { ok: true; rows: MailCampaign[] } | Failure
> {
  return selectRows<MailCampaign>(
    "mail_campaigns",
    new URLSearchParams({
      select: "*",
      order: "created_at.desc",
      limit: "200",
    }),
  ).then((found) =>
    found.ok ? { ok: true as const, rows: found.rows } : found,
  );
}

export async function loadCampaign(
  id: string,
): Promise<{ ok: true; campaign: MailCampaign | null } | Failure> {
  const found = await selectRows<MailCampaign>(
    "mail_campaigns",
    new URLSearchParams({ select: "*", id: `eq.${id}` }),
  );
  if (!found.ok) return found;
  return { ok: true, campaign: found.rows[0] ?? null };
}

/**
 * Addresses no campaign goes to: everyone who unsubscribed from anything,
 * and every address that bounced, complained or is on Resend's
 * suppression list. Also anyone whose every entry on the site's forms says
 * no to email updates: before mail_unsubscribes existed, unsubscribing only
 * turned that flag off, so this keeps those people off campaigns too. One
 * entry saying yes is enough to email them. All of these are small, so
 * they're read whole.
 */
export async function doNotEmail(): Promise<
  | {
      ok: true;
      unsubscribed: Set<string>;
      blocked: Map<string, DeliveryStatus>;
    }
  | Failure
> {
  const [unsubscribed, blocked, ...forms] = await Promise.all([
    selectAll<{ email: string }>(
      "mail_unsubscribes",
      new URLSearchParams({ select: "email", order: "email.asc" }),
    ),
    selectAll<{ to_email: string; status: DeliveryStatus }>(
      "email_delivery",
      new URLSearchParams({
        select: "to_email,status",
        status: `in.(${BLOCKING_STATUSES.join(",")})`,
        order: "resend_id.asc",
      }),
    ),
    ...FORM_TABLES.map((table) =>
      selectAll<{ email: string | null; email_updates: boolean }>(
        table,
        new URLSearchParams({ select: "email,email_updates", order: "id.asc" }),
      ),
    ),
  ]);
  if (!unsubscribed.ok) return unsubscribed;
  if (!blocked.ok) return blocked;
  const saysYes = new Map<string, boolean>();
  for (const form of forms) {
    if (!form.ok) return form;
    for (const row of form.rows) {
      const email = row.email?.trim().toLowerCase();
      if (email) saysYes.set(email, saysYes.get(email) || row.email_updates);
    }
  }
  const saidNo = [...saysYes].filter(([, yes]) => !yes).map(([email]) => email);
  return {
    ok: true,
    unsubscribed: new Set([
      ...unsubscribed.rows.map((row) => row.email.toLowerCase()),
      ...saidNo,
    ]),
    blocked: new Map(
      blocked.rows.map((row) => [row.to_email.toLowerCase(), row.status]),
    ),
  };
}

type LoggedEmail = {
  record_id: string;
  to_email: string;
  resend_id: string | null;
  created_at: string;
  scheduled_for: string | null;
};

/** Every email a campaign sent so far, from the log. */
export async function campaignLog(campaignId: string) {
  return selectAll<LoggedEmail>(
    "internal_email_log",
    new URLSearchParams({
      select: "record_id,to_email,resend_id,created_at,scheduled_for",
      campaign_id: `eq.${campaignId}`,
      order: "created_at.asc,id.asc",
    }),
  );
}

/**
 * Addresses that already got an email counting as this campaign's (its
 * starter's `sameAs`, e.g. any Buildathon invite), from another campaign
 * or a pipeline, leaving out emails that were canceled before they went.
 */
async function alreadyHadIt(campaign: Pick<MailCampaign, "id" | "starter">) {
  const sameAs = starterFor(campaign.starter).sameAs;
  if (!sameAs.length) return { ok: true as const, emails: new Set<string>() };
  const logged = await selectAll<{
    to_email: string;
    resend_id: string | null;
    campaign_id: string | null;
  }>(
    "internal_email_log",
    new URLSearchParams({
      select: "to_email,resend_id,campaign_id",
      template: `in.(${sameAs.map((key) => `"${key}"`).join(",")})`,
      order: "id.asc",
    }),
  );
  if (!logged.ok) return logged;
  const others = logged.rows.filter((row) => row.campaign_id !== campaign.id);
  const canceled = new Set<string>();
  const ids = others
    .map((row) => row.resend_id)
    .filter((id): id is string => Boolean(id));
  for (const part of chunks(ids, 150)) {
    const found = await selectRows<{ resend_id: string }>(
      "email_delivery",
      new URLSearchParams({
        select: "resend_id",
        status: "eq.canceled",
        resend_id: inList(part),
      }),
    );
    if (found.ok) for (const row of found.rows) canceled.add(row.resend_id);
  }
  return {
    ok: true as const,
    emails: new Set(
      others
        .filter((row) => !(row.resend_id && canceled.has(row.resend_id)))
        .map((row) => row.to_email.toLowerCase()),
    ),
  };
}

export type SendPlan = {
  /** Still to be sent, in sending order. */
  pending: AudienceMember[];
  /** People with the campaign's tags. */
  listed: number;
  /** Already sent this campaign. */
  already: number;
  /** Got an email that counts as this one (another Buildathon invite…). */
  duplicate: number;
  unsubscribed: number;
  blocked: number;
};

/** Who a campaign would reach now, and who it leaves out and why. */
export async function sendPlan(
  campaign: Pick<MailCampaign, "id" | "tags" | "exclude_tags" | "starter">,
): Promise<({ ok: true } & SendPlan) | Failure> {
  const [people, logged, earlier, skip] = await Promise.all([
    audience(campaign.tags, campaign.exclude_tags),
    campaignLog(campaign.id),
    alreadyHadIt(campaign),
    doNotEmail(),
  ]);
  if (!people.ok) return people;
  if (!logged.ok) return logged;
  if (!earlier.ok) return earlier;
  if (!skip.ok) return skip;
  const sentTo = new Set(logged.rows.map((row) => row.to_email.toLowerCase()));
  const plan: SendPlan = {
    pending: [],
    listed: people.rows.length,
    already: 0,
    duplicate: 0,
    unsubscribed: 0,
    blocked: 0,
  };
  for (const person of people.rows) {
    const email = person.email.toLowerCase();
    if (sentTo.has(email)) plan.already += 1;
    else if (earlier.emails.has(email)) plan.duplicate += 1;
    else if (skip.unsubscribed.has(email)) plan.unsubscribed += 1;
    else if (skip.blocked.has(email)) plan.blocked += 1;
    else plan.pending.push(person);
  }
  return { ok: true, ...plan };
}

export type RecipientRow = {
  id: string;
  email: string;
  name: string | null;
  state: RecipientState | "unsubscribed" | "skipped" | "pending";
  detail: string | null;
  at: string | null;
};

/**
 * A campaign's people with how each email ended up: the log joined to
 * Resend's delivery states, then whoever was left out (and why) and who's
 * still to go. Unsubscribing after the email arrived shows too.
 */
export async function campaignResults(
  campaign: MailCampaign,
): Promise<
  { ok: true; rows: RecipientRow[]; totals: CampaignTotals } | Failure
> {
  const [people, logged, earlier, skip] = await Promise.all([
    audience(campaign.tags, campaign.exclude_tags),
    campaignLog(campaign.id),
    alreadyHadIt(campaign),
    doNotEmail(),
  ]);
  if (!people.ok) return people;
  if (!logged.ok) return logged;
  if (!earlier.ok) return earlier;
  if (!skip.ok) return skip;

  const deliveries = new Map<
    string,
    { status: DeliveryStatus; detail: string | null; updated_at: string }
  >();
  const resendIds = logged.rows
    .map((row) => row.resend_id)
    .filter((id): id is string => Boolean(id));
  for (const part of chunks(resendIds, 150)) {
    const found = await selectRows<{
      resend_id: string;
      status: DeliveryStatus;
      detail: string | null;
      updated_at: string;
    }>(
      "email_delivery",
      new URLSearchParams({
        select: "resend_id,status,detail,updated_at",
        resend_id: inList(part),
      }),
    );
    if (!found.ok) return found;
    for (const row of found.rows) deliveries.set(row.resend_id, row);
  }

  const names = new Map(people.rows.map((person) => [person.id, person.name]));
  const totals: CampaignTotals = {
    listed: people.rows.length,
    sent: logged.rows.length,
    delivered: 0,
    bounced: 0,
    complained: 0,
    skipped: 0,
    remaining: 0,
  };
  const rows: RecipientRow[] = [];
  for (const log of logged.rows) {
    const delivery = log.resend_id ? deliveries.get(log.resend_id) : undefined;
    const state = (delivery?.status ??
      (log.scheduled_for ? "scheduled" : "sent")) as RecipientState;
    if (state === "delivered") totals.delivered += 1;
    if (state === "bounced") totals.bounced += 1;
    if (state === "complained") totals.complained += 1;
    const unsubscribed = skip.unsubscribed.has(log.to_email.toLowerCase());
    rows.push({
      id: String(log.record_id),
      email: log.to_email,
      name: names.get(String(log.record_id)) ?? null,
      state: unsubscribed && state === "delivered" ? "unsubscribed" : state,
      detail: delivery?.detail ?? null,
      at: delivery?.updated_at ?? log.created_at,
    });
  }
  const sentTo = new Set(logged.rows.map((row) => row.to_email.toLowerCase()));
  for (const person of people.rows) {
    const email = person.email.toLowerCase();
    if (sentTo.has(email)) continue;
    const why = earlier.emails.has(email)
      ? "Already got this invite from another send"
      : skip.unsubscribed.has(email)
        ? "Unsubscribed"
        : skip.blocked.has(email)
          ? `Left out: ${skip.blocked.get(email)} before`
          : null;
    if (why) {
      totals.skipped += 1;
      rows.push({
        id: person.id,
        email,
        name: person.name,
        state: "skipped",
        detail: why,
        at: null,
      });
    } else {
      totals.remaining += 1;
      rows.push({
        id: person.id,
        email,
        name: person.name,
        state: "pending",
        detail: null,
        at: null,
      });
    }
  }
  return { ok: true, rows, totals };
}

/** Emails sent from the dashboard in the last 30 days, against the Resend plan's monthly 50,000. */
export const MONTHLY_EMAILS = 50_000;

/** Campaign emails this teammate sent in the last 24 hours (null if unknown). */
export async function campaignEmailsToday(sentBy: string, now = Date.now()) {
  const counted = await selectRows(
    "internal_email_log",
    new URLSearchParams({
      select: "id",
      sent_by: `eq.${sentBy}`,
      campaign_id: "not.is.null",
      created_at: `gte.${new Date(now - 24 * 60 * 60 * 1000).toISOString()}`,
      limit: "1",
    }),
    { count: true },
  );
  return counted.ok ? (counted.total ?? 0) : null;
}

export async function emailsThisMonth(now = Date.now()) {
  const counted = await selectRows(
    "internal_email_log",
    new URLSearchParams({
      select: "id",
      created_at: `gte.${new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString()}`,
      limit: "1",
    }),
    { count: true },
  );
  return counted.ok ? (counted.total ?? 0) : null;
}
