import { addDays, isDateKey, todayKey } from "@/lib/internal/community/schema";
import {
  BOARD_COLUMNS,
  CAP_LIMITS,
  EVENT_KINDS,
  FIT_PROFILE_MAX,
  INBOUND_SOURCES,
  INBOUND_STAGES,
  KEPT_HEADERS,
  PROSPECT_EVENT_KINDS,
  SETTING_KEYS,
  WATCH_LIMITS,
  cleanSearchSetting,
  type AgentEvent,
  type AgentSettings,
  type BoardColumn,
  type EventKind,
  type EventPayload,
  type ProspectEventKind,
  type SettingKey,
  runsCap,
  usdCap,
  watchEveryDays,
  watchPerDay,
} from "@/lib/internal/inbound/schema";

/**
 * Inbound rules with no database in them: which leads count as inbound,
 * where a lead sits on the board, what a person may ask the agent to do
 * from each stage, the agent's thread id for a lead, who a mail address
 * belongs to, and how text from outside is cleaned and checked. Pure, so
 * they're tested (rules.test.ts) and pages, actions and webhooks agree.
 */

/* ----------------------------------------------------------------- stages */

export function isInboundSource(source: string | null | undefined) {
  return (INBOUND_SOURCES as readonly string[]).includes(source ?? "");
}

/** The stages an inbound lead can be in (the others, such as contacted or not now, aren't on this board). */
export function isInboundStage(stage: string | null | undefined) {
  return (INBOUND_STAGES as readonly string[]).includes(stage ?? "");
}

/** An organisation that belongs on the Inbound board. */
export function isInboundLead(org: {
  source: string | null | undefined;
  stage: string | null | undefined;
}) {
  return isInboundSource(org.source) && isInboundStage(org.stage);
}

/* -------------------------------------------------------------- prospects */

/**
 * An Outreach prospect, as the agent's GTM work means it: a client
 * prospect (not an influencer or partner) that didn't come in by itself
 * (not inbound) and isn't a client yet.
 */
export function isProspect(org: {
  kind: string | null | undefined;
  source: string | null | undefined;
  client_id: string | null | undefined;
}) {
  return (
    org.kind === "client" && !isInboundSource(org.source) && !org.client_id
  );
}

/** The Outreach stages a prospect's events may be queued at. */
export const PROSPECT_STAGES = ["lead", "contacted", "replied", "not_now"];

export function isProspectEventKind(kind: unknown): kind is ProspectEventKind {
  return (PROSPECT_EVENT_KINDS as readonly unknown[]).includes(kind);
}

/**
 * Which events fit which company (the contract's rule): every kind from
 * before the GTM layer is for an inbound lead only; prospect_kit and
 * signal_check are for a prospect only (isProspect), at lead, contacted,
 * replied or not now. Stages within Inbound are canQueue's business.
 */
export function eventFitsCompany(
  kind: string,
  org: {
    kind: string | null | undefined;
    source: string | null | undefined;
    client_id: string | null | undefined;
    stage: string | null | undefined;
  },
) {
  if (isProspectEventKind(kind))
    return isProspect(org) && PROSPECT_STAGES.includes(org.stage ?? "");
  return isEventKind(kind) && isInboundSource(org.source);
}

/** Stages where a booking still moves the lead on to "call booked". */
const BOOKING_MOVES_FROM = [
  "lead",
  "contacted",
  "replied",
  "call_booked",
  "not_now",
];

/** Whether a new booking should set the stage to call booked (a proposal, a win or a loss stays). */
export function bookingMovesStage(stage: string | null | undefined) {
  return BOOKING_MOVES_FROM.includes(stage ?? "");
}

/* ------------------------------------------------------------------ board */

type LatestEvent = Pick<AgentEvent, "kind" | "status" | "created_at">;

/**
 * The board column for a lead. Won, lost and proposal follow the stage.
 * Before that the agent's latest step for the lead decides: notes or
 * answers from the founders mean the call is done; a finished first brief
 * means the brief is ready; anything else (nothing queued, still running,
 * failed or cancelled) is New. Replies and other events don't move it.
 * Null when the lead isn't an inbound stage at all.
 */
export function boardColumn(
  stage: string,
  events: readonly LatestEvent[],
): BoardColumn | null {
  if (!isInboundStage(stage)) return null;
  if (stage === "won") return "won";
  if (stage === "lost") return "lost";
  if (stage === "proposal") return "proposal";
  const steps = events
    .filter((event) =>
      ["lead_created", "call_notes_added", "founder_answers"].includes(
        event.kind,
      ),
    )
    .sort((a, b) =>
      a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
    );
  const latest = steps[0];
  if (!latest) return "new";
  if (latest.kind === "call_notes_added" || latest.kind === "founder_answers")
    return "call_done";
  return latest.status === "done" ? "brief_ready" : "new";
}

/** The columns to show: Lost only when asked for. */
export function visibleColumns(showLost: boolean) {
  return BOARD_COLUMNS.filter((column) => showLost || column.key !== "lost");
}

/* ----------------------------------------------------------------- events */

/*
 * refresh_profile is open while the lead is; follow_up_due only at
 * proposal (the daily job queues it, and a failed one can be tried again).
 */
const QUEUEABLE: Record<string, readonly EventKind[]> = {
  lead: ["lead_created", "refresh_profile", "reply_received", "ask", "lost"],
  replied: ["lead_created", "refresh_profile", "reply_received", "ask", "lost"],
  call_booked: [
    "lead_created",
    "refresh_profile",
    "call_notes_added",
    "founder_answers",
    "reply_received",
    "ask",
    "proposal_sent",
    "lost",
  ],
  proposal: [
    "refresh_profile",
    "call_notes_added",
    "founder_answers",
    "reply_received",
    "ask",
    "proposal_sent",
    "follow_up_due",
    "won",
    "lost",
  ],
  won: [],
  lost: [],
};

/** The events a person may queue for a lead at this stage. */
export function queueableEvents(stage: string): readonly EventKind[] {
  return QUEUEABLE[stage] ?? [];
}

export function canQueue(stage: string, kind: string) {
  return (queueableEvents(stage) as readonly string[]).includes(kind);
}

/**
 * A run that only refreshes the company's details: it is never "the latest
 * result" of a lead (what the agent waits on, what is next, the board's
 * status), only a line in its timeline.
 */
export function isSideRun(kind: string) {
  return kind === "refresh_profile";
}

export function isEventKind(value: unknown): value is EventKind {
  return (EVENT_KINDS as readonly unknown[]).includes(value);
}

/** What queueing an event does to the organisation's stage: null leaves it. */
export function stageAfter(
  kind: EventKind,
): "proposal" | "won" | "lost" | null {
  if (kind === "proposal_sent") return "proposal";
  if (kind === "won") return "won";
  if (kind === "lost") return "lost";
  return null;
}

/* ------------------------------------------------------------- follow-up */

/** "Proposal sent" suggests a follow-up this many days on. */
export const FOLLOW_UP_DEFAULT_DAYS = 5;
/** The furthest ahead a follow-up date may be. */
export const FOLLOW_UP_MAX_DAYS = 90;

/** The date the "Follow up on" field starts with: 5 days from today (IST). */
export function defaultFollowUp(today = todayKey()) {
  return addDays(today, FOLLOW_UP_DEFAULT_DAYS);
}

/** The latest date the field takes. */
export function latestFollowUp(today = todayKey()) {
  return addDays(today, FOLLOW_UP_MAX_DAYS);
}

/**
 * A follow-up date as a person gives it: empty means none (null); anything
 * else must be a real "YYYY-MM-DD" from today (IST) to 90 days on.
 */
export function checkFollowUpDate(
  value: unknown,
  today = todayKey(),
): { ok: true; value: string | null } | { ok: false; message: string } {
  if (value === undefined || value === null || value === "")
    return { ok: true, value: null };
  const day = typeof value === "string" ? value.trim() : "";
  if (!isDateKey(day))
    return { ok: false, message: "The follow-up date isn't a date." };
  if (day < today)
    return { ok: false, message: "The follow-up date is in the past." };
  if (day > latestFollowUp(today))
    return {
      ok: false,
      message: `Pick a follow-up date within ${FOLLOW_UP_MAX_DAYS} days.`,
    };
  return { ok: true, value: day };
}

/** Kinds that end the wait for a reply, so a follow-up date goes. */
export function clearsFollowUp(kind: EventKind) {
  return kind === "reply_received" || kind === "won" || kind === "lost";
}

export type FollowUpLead = {
  id: string;
  stage: string;
  source: string;
  follow_up_on: string | null;
};

export type FollowUpEvent = {
  org_id: string;
  kind: string;
  status: string;
  created_at: string;
};

/** A lead whose follow-up date has come: at Proposal, inbound, dated today or earlier (IST). */
export function isFollowUpDue(lead: FollowUpLead, today: string) {
  return (
    isInboundSource(lead.source) &&
    lead.stage === "proposal" &&
    isDateKey(lead.follow_up_on) &&
    lead.follow_up_on <= today
  );
}

/**
 * When the follow-up date was set: the newest "Proposal sent" or, later, a
 * person changing it (`setAt`, from the audit trail). "" when neither is
 * known, which means the date wasn't set for a proposal at all (Outreach
 * uses the same column for its own reminders).
 */
export function followUpSince(
  orgId: string,
  events: readonly FollowUpEvent[],
  setAt?: string | null,
) {
  let since = setAt ?? "";
  for (const event of events)
    if (
      event.org_id === orgId &&
      event.kind === "proposal_sent" &&
      event.created_at > since
    )
      since = event.created_at;
  return since;
}

/**
 * Whether a reply came after the follow-up date was set (see
 * followUpSince), so it no longer applies. A reply is a reply_received
 * event or a mail tied to the lead (see mailReplies): the sorter, left to
 * label only, ties a reply to its lead without queueing anything. With no
 * time known for the date, no reply counts.
 */
export function repliedSince(
  orgId: string,
  events: readonly FollowUpEvent[],
  setAt?: string | null,
) {
  const since = followUpSince(orgId, events, setAt);
  if (!since) return false;
  return events.some(
    (event) =>
      event.org_id === orgId &&
      event.kind === "reply_received" &&
      event.created_at > since,
  );
}

/** Labels on a mail that are no answer from a person: an out-of-office, a notice, our own copy. */
const NOT_A_REPLY = ["auto_reply", "noise", "newsletter", "internal"];

/**
 * Mail tied to a lead, as replies the follow-up rules can count: each one a
 * reply_received at the time it arrived. Auto-replies, notices,
 * newsletters and Studio1's own mail are left out.
 */
export function mailReplies(
  mail: readonly {
    org_id: string | null;
    received_at: string;
    label?: string | null;
  }[],
): FollowUpEvent[] {
  return mail
    .filter(
      (row) =>
        row.org_id && row.received_at && !NOT_A_REPLY.includes(row.label ?? ""),
    )
    .map((row) => ({
      org_id: row.org_id as string,
      kind: "reply_received",
      status: "done",
      created_at: row.received_at,
    }));
}

/**
 * What the daily job does with each lead it is given:
 *   queue    the date has come: queue follow_up_due, then clear the date;
 *   replied  a reply came after the date was set: clear the date, no event;
 *   busy     a follow_up_due is already queued or running: leave it all;
 *   unsent   no proposal was sent and no person set the date (a date left
 *            from Outreach, say): leave it all, queue nothing.
 * Leads that aren't due are left out. `events` holds the leads' events and
 * their mail replies (mailReplies).
 */
export function planFollowUps(
  leads: readonly FollowUpLead[],
  events: readonly FollowUpEvent[],
  today: string,
  setAt: Readonly<Record<string, string>> = {},
): { queue: string[]; replied: string[]; busy: string[]; unsent: string[] } {
  const plan = {
    queue: [] as string[],
    replied: [] as string[],
    busy: [] as string[],
    unsent: [] as string[],
  };
  for (const lead of leads) {
    if (!isFollowUpDue(lead, today)) continue;
    const busy = events.some(
      (event) =>
        event.org_id === lead.id &&
        event.kind === "follow_up_due" &&
        (event.status === "queued" || event.status === "running"),
    );
    if (busy) plan.busy.push(lead.id);
    else if (!followUpSince(lead.id, events, setAt[lead.id]))
      plan.unsent.push(lead.id);
    else if (repliedSince(lead.id, events, setAt[lead.id]))
      plan.replied.push(lead.id);
    else plan.queue.push(lead.id);
  }
  return plan;
}

/* -------------------------------------------------- from Outreach to Inbound */

/** The tag a company moved over from Outreach carries. */
export const FROM_OUTREACH_TAG = "from-outreach";

/** Outreach stages a booking by a known contact moves into Inbound by itself. */
const HAND_OFF_STAGES = ["lead", "contacted", "replied", "not_now"];

/** Outreach stages a person may move into Inbound: all but won and lost. */
const MOVABLE_STAGES = [
  "lead",
  "contacted",
  "replied",
  "call_booked",
  "proposal",
  "not_now",
];

type OutreachOrg = {
  source: string | null | undefined;
  stage: string | null | undefined;
  client_id: string | null | undefined;
  kind: string | null | undefined;
};

/**
 * Whether a Cal.com booking may move an Outreach company into Inbound by
 * itself. The booking form is filled in by anyone, so only when all hold:
 *   - the booker's email is exactly one of the company's contacts, and of
 *     no other company's ("emails": the address is on several companies,
 *     so which one is meant is a person's call; never a domain match:
 *     anyone can type an address at a company's domain, and a free-mail
 *     address never matches a domain at all);
 *   - it is a client prospect, not yet a client, not already inbound;
 *   - it is early in Outreach (lead, contacted, replied, not now): a call
 *     booked or a proposal there is a person's own conversation.
 * Anything else changes nothing, and the founders are asked who it is.
 */
export function bookingHandsOff(
  org: OutreachOrg,
  matchedBy: "email" | "emails" | "domain",
) {
  return (
    matchedBy === "email" &&
    !isInboundSource(org.source) &&
    !org.client_id &&
    org.kind === "client" &&
    HAND_OFF_STAGES.includes(org.stage ?? "")
  );
}

/**
 * Whether a person may move an Outreach company into Inbound: a client
 * prospect (Inbound is for those; an influencer or partner stays in
 * Outreach), not a client, not won or lost.
 */
export function canMoveToInbound(org: OutreachOrg) {
  return (
    !isInboundSource(org.source) &&
    !org.client_id &&
    org.kind === "client" &&
    MOVABLE_STAGES.includes(org.stage ?? "")
  );
}

/** The Inbound stage a moved company takes: its own when Inbound has it, else lead. */
export function inboundStageFor(stage: string) {
  return isInboundStage(stage) && stage !== "won" && stage !== "lost"
    ? stage
    : "lead";
}

/** The tags with one more, kept once; the others stay as they were. */
export function withTag(tags: unknown, tag: string): string[] {
  const kept = Array.isArray(tags)
    ? tags.filter((item): item is string => typeof item === "string")
    : [];
  return kept.includes(tag) ? kept : [...kept, tag];
}

/* ----------------------------------------------------------------- thread */

/**
 * The agent's thread id for a lead: "lead-" and the name lowercased with
 * runs of anything but a-z and 0-9 turned into one hyphen (none at the
 * ends), cut to 40 characters, then "-" and the first 8 hex characters of
 * the organisation's id. The worker computes it the same way, so a lead is
 * renamed at the cost of a new thread: the name is part of the id.
 */
export function threadIdFor(org: { id: string; name: string }) {
  const slug = org.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  const short = org.id
    .toLowerCase()
    .replace(/[^0-9a-f]/g, "")
    .slice(0, 8);
  // The worker uses the same rule, including "lead" for a name with no letters or digits.
  return `lead-${slug || "lead"}-${short}`;
}

/* ---------------------------------------------------------------- domains */

/** Mailbox providers anyone can sign up to: an address there says nothing about a company. */
const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "outlook.in",
  "hotmail.com",
  "live.com",
  "live.in",
  "msn.com",
  "passport.com",
  "yahoo.com",
  "ymail.com",
  "rocketmail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "proton.me",
  "protonmail.com",
  "protonmail.ch",
  "pm.me",
  "aol.com",
  "gmx.com",
  "gmx.net",
  "gmx.de",
  "web.de",
  "mail.com",
  "email.com",
  "zoho.com",
  "zohomail.in",
  "zohomail.com",
  "yandex.com",
  "yandex.ru",
  "ya.ru",
  "mail.ru",
  "bk.ru",
  "inbox.ru",
  "fastmail.com",
  "fastmail.fm",
  "hey.com",
  "tutanota.com",
  "tuta.io",
  "tutamail.com",
  "duck.com",
  "skiff.com",
  "qq.com",
  "163.com",
  "126.com",
  "sina.com",
  "naver.com",
  "daum.net",
  "rediffmail.com",
  "comcast.net",
  "verizon.net",
  "att.net",
  "sbcglobal.net",
  "btinternet.com",
  "orange.fr",
  "free.fr",
  "laposte.net",
  "libero.it",
  "seznam.cz",
  "wp.pl",
  "o2.pl",
  "mailinator.com",
]);

/** Providers that sell the same mailbox under many country endings (yahoo.co.uk, hotmail.fr…). */
const FREE_MAIL_FAMILY =
  /^(yahoo|hotmail|outlook|live|gmail)\.[a-z]{2,3}(\.[a-z]{2})?$/;

export function isFreeMailDomain(domain: string) {
  const host = domain.toLowerCase();
  return FREE_MAIL.has(host) || FREE_MAIL_FAMILY.test(host);
}

/** A well-formed address, lowercased; null otherwise. */
export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254) return null;
  return /^[^\s@<>(),;:"\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)
    ? email
    : null;
}

/**
 * The company's domain behind an email address: "priya@acme.dev" →
 * "acme.dev". Null for a free-mail address (a gmail address never becomes
 * a company domain) or anything that isn't an address. A leading "www." is
 * dropped; other subdomains are kept.
 */
export function companyDomainFromEmail(value: unknown): string | null {
  const email = normalizeEmail(value);
  if (!email) return null;
  const host = email.slice(email.lastIndexOf("@") + 1).replace(/^www\./, "");
  return isFreeMailDomain(host) ? null : host;
}

/** A readable company name from a domain: "acme-cloud.dev" → "Acme Cloud". */
export function nameFromDomain(domain: string) {
  const label = domain.split(".")[0] ?? domain;
  return label
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const GUESS = /^Our guess: (.+?) \(([a-z0-9-]+(?:\.[a-z0-9-]+)+)\), as /;

/**
 * The company the worker guessed for a held mail, read back from the end of
 * its reason ("… Our guess: Acme (acme.dev), as the mail names Acme."). Null
 * when there is no guess, or the worker's last word is that it could not
 * tell. The worker adds its guess last, so only the last one counts: words
 * the model or the mail put earlier in the reason are never taken. Only a
 * starting point for a person, who checks it before a lead is made.
 */
export function guessFromReason(
  reason: unknown,
): { name: string; website: string } | null {
  if (typeof reason !== "string") return null;
  const at = reason.lastIndexOf("Our guess: ");
  if (at < 0 || reason.includes("We could not tell the company:", at))
    return null;
  const match = GUESS.exec(reason.slice(at));
  if (!match) return null;
  const name = oneLineText(match[1], 140);
  const website = match[2];
  return name && !isFreeMailDomain(website) ? { name, website } : null;
}

/* ------------------------------------------------------------- outside text */

// Control characters except tab and newline, and the marks that reorder or hide text.
const UNSAFE_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;

function cut(value: string, max: number) {
  if (value.length <= max) return value;
  const end = value.charCodeAt(max - 1);
  // Never leave half of a surrogate pair at the cut.
  return value.slice(0, end >= 0xd800 && end <= 0xdbff ? max - 1 : max);
}

/**
 * Text that came from outside (a booking form, an email), kept as plain
 * text: line breaks kept, control and direction-changing characters
 * removed, length capped. Anything that isn't text is "". It is stored and
 * shown as text only, never interpreted as markup, a link or a command.
 */
export function plainText(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return cut(
    value
      .replace(/\r\n?/g, "\n")
      .replace(UNSAFE_CHARS, "")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    max,
  ).trim();
}

/** The same on one line: every run of white space becomes one space. */
export function oneLineText(value: unknown, max: number) {
  return cut(
    plainText(value, max * 4)
      .replace(/\s+/g, " ")
      .trim(),
    max,
  ).trim();
}

/** The first `max` characters of a mail, on one line, for lists. */
export function excerptOf(body: unknown, max = 300) {
  return oneLineText(body, max);
}

/* ----------------------------------------------------------------- headers */

/**
 * Only the header names the sorter uses (KEPT_HEADERS), lowercased, each
 * value one capped line. Authentication-Results is not kept at all: the
 * sender writes headers too, so no stored copy can prove who sent the mail
 * (sender_verified, from the receiving provider's own verdict, does). Takes a header object or the list of
 * { name, value } pairs a mail API may send.
 */
export function keptHeaders(source: unknown): Record<string, string> {
  const pairs: [string, unknown][] = [];
  if (Array.isArray(source)) {
    for (const item of source) {
      if (item && typeof item === "object") {
        const entry = item as {
          name?: unknown;
          key?: unknown;
          value?: unknown;
        };
        const name = typeof entry.name === "string" ? entry.name : entry.key;
        if (typeof name === "string") pairs.push([name, entry.value]);
      }
    }
  } else if (source && typeof source === "object") {
    pairs.push(...Object.entries(source as Record<string, unknown>));
  }
  const kept: Record<string, string> = {};
  for (const [name, raw] of pairs) {
    const key = name.trim().toLowerCase();
    if (!(KEPT_HEADERS as readonly string[]).includes(key) || key in kept)
      continue;
    // A header that comes several times keeps its first value, never a
    // join: a sender can add copies of a header, and a joined string would
    // hide which one came from where.
    const value = Array.isArray(raw)
      ? raw.find((part) => typeof part === "string")
      : raw;
    const line = oneLineText(value, 500);
    if (line) kept[key] = line;
  }
  return kept;
}

/** One header's value from a header object or a list of { name, value } pairs; case does not matter. */
export function headerValue(source: unknown, name: string): string {
  const wanted = name.toLowerCase();
  if (Array.isArray(source)) {
    for (const item of source) {
      if (item && typeof item === "object") {
        const entry = item as {
          name?: unknown;
          key?: unknown;
          value?: unknown;
        };
        const key = typeof entry.name === "string" ? entry.name : entry.key;
        if (
          typeof key === "string" &&
          key.toLowerCase() === wanted &&
          typeof entry.value === "string"
        )
          return entry.value;
      }
    }
    return "";
  }
  if (source && typeof source === "object") {
    for (const [key, value] of Object.entries(
      source as Record<string, unknown>,
    )) {
      if (key.toLowerCase() === wanted && typeof value === "string")
        return value;
    }
  }
  return "";
}

/* ------------------------------------------------------------ received mail */

export type CleanMail = {
  messageId: string;
  fromAddress: string;
  fromName: string;
  subject: string;
  headers: Record<string, string>;
  bodyText: string;
  excerpt: string;
  /** True only for a real `true`: anything else is unverified. */
  senderVerified: boolean;
};

/** Mail bodies are kept to this many characters; the rest is cut. */
export const MAIL_BODY_MAX = 20_000;

/**
 * One received mail as it is stored. `fromAddress` has to be an address;
 * `messageId` is the Message-ID header, or a stand-in the caller makes from
 * the provider's own id, so a retried webhook lands on the same row.
 */
export function cleanMail(input: {
  messageId: unknown;
  fromAddress: unknown;
  fromName?: unknown;
  subject?: unknown;
  headers?: unknown;
  bodyText?: unknown;
  senderVerified?: unknown;
}): CleanMail | null {
  const fromAddress = normalizeEmail(input.fromAddress);
  const messageId = oneLineText(input.messageId, 300);
  if (!fromAddress || !messageId) return null;
  const bodyText = plainText(input.bodyText, MAIL_BODY_MAX);
  return {
    messageId,
    fromAddress,
    fromName: oneLineText(input.fromName, 120),
    subject: oneLineText(input.subject, 300),
    headers: keptHeaders(input.headers),
    bodyText,
    excerpt: excerptOf(bodyText),
    senderVerified: input.senderVerified === true,
  };
}

/** How long mail is kept, in days (the daily clean-up deletes older rows). */
export const MAIL_KEEP_DAYS = 15;

/** The instant before which mail is deleted. */
export function mailCutoff(now = new Date()) {
  return new Date(
    now.getTime() - MAIL_KEEP_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
}

/* ---------------------------------------------------------- payload checks */

export type PayloadResult =
  { ok: true; payload: EventPayload } | { ok: false; message: string };

const LIMITS = {
  message: 10_000,
  notes: 10_000,
  answers: 10_000,
  reason: 500,
  ask: 2_000,
  name: 120,
  source: 40,
} as const;

/** An ISO date or date and time; kept as written, or null. */
function isoWhen(value: unknown) {
  const text = oneLineText(value, 40);
  return /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(text) &&
    !Number.isNaN(Date.parse(text))
    ? text
    : null;
}

/**
 * Checks and cleans the payload for an event. Only the contract's keys are
 * kept, each as capped plain text; what the kind needs must be there.
 *   call_notes_added  notes
 *   founder_answers   answers
 *   reply_received    message
 *   lost              reason
 *   ask               ask (what the person wants, in their own words)
 *   follow_up_due     due_on (a real "YYYY-MM-DD")
 *   prospect_kit      nothing; keeps only ask, contact_name, contact_role
 *   signal_check      nothing, and keeps nothing
 * The others need nothing, but keep what they are given. Two dates belong
 * to one kind each and are dropped elsewhere: proposal_sent may carry
 * follow_up_on (from today, IST, to 90 days on) and follow_up_due carries
 * due_on. `asker` is never taken from here: the server sets it (see
 * withAsker).
 */
export function validatePayload(
  kind: unknown,
  input: unknown,
  today = todayKey(),
): PayloadResult {
  if (!isEventKind(kind))
    return {
      ok: false,
      message: "That isn't something the agent can be asked to do.",
    };
  const given =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const payload: EventPayload = {};
  const message = plainText(given.message, LIMITS.message);
  const notes = plainText(given.notes, LIMITS.notes);
  const answers = plainText(given.answers, LIMITS.answers);
  const reason = oneLineText(given.reason, LIMITS.reason);
  const ask = plainText(given.ask, LIMITS.ask);
  const contactName = oneLineText(given.contact_name, LIMITS.name);
  const contactRole = oneLineText(given.contact_role, LIMITS.name);
  const source = oneLineText(given.source, LIMITS.source);
  if (message) payload.message = message;
  if (notes) payload.notes = notes;
  if (answers) payload.answers = answers;
  if (reason) payload.reason = reason;
  if (ask) payload.ask = ask;
  if (contactName) payload.contact_name = contactName;
  if (contactRole) payload.contact_role = contactRole;
  if (source) payload.source = source;
  if (
    given.call_at !== undefined &&
    given.call_at !== null &&
    given.call_at !== ""
  ) {
    const when = isoWhen(given.call_at);
    if (!when) return { ok: false, message: "The call time isn't a date." };
    payload.call_at = when;
  }
  if (kind === "proposal_sent") {
    const followUp = checkFollowUpDate(given.follow_up_on, today);
    if (!followUp.ok) return followUp;
    if (followUp.value) payload.follow_up_on = followUp.value;
  }
  if (kind === "follow_up_due") {
    const due = typeof given.due_on === "string" ? given.due_on.trim() : "";
    if (!isDateKey(due))
      return { ok: false, message: "The follow-up has no due date." };
    payload.due_on = due;
  }
  if (kind === "call_notes_added" && !payload.notes)
    return { ok: false, message: "Add the call notes first." };
  if (kind === "founder_answers" && !payload.answers)
    return { ok: false, message: "Write the answers first." };
  if (kind === "reply_received" && !payload.message)
    return { ok: false, message: "Paste the reply first." };
  if (kind === "lost" && !payload.reason)
    return { ok: false, message: "Say why it was lost, in a few words." };
  if (kind === "ask" && !payload.ask)
    return {
      ok: false,
      message: "Write what you want the agent to do first.",
    };
  // A prospect's two kinds carry only what the contract gives them: a kit
  // the focus and the primary contact's name and role, a signal check
  // nothing at all.
  if (kind === "prospect_kit") {
    const kit: EventPayload = {};
    if (payload.ask) kit.ask = payload.ask;
    if (payload.contact_name) kit.contact_name = payload.contact_name;
    if (payload.contact_role) kit.contact_role = payload.contact_role;
    return { ok: true, payload: kit };
  }
  if (kind === "signal_check") return { ok: true, payload: {} };
  return { ok: true, payload };
}

/**
 * Stamps who is asking on a free-form ask or a prospect kit: "founder" or
 * "team". The agent leaves prices and terms alone for anyone but a
 * founder, so this is set on the server from the signed-in person and
 * never read from a form or kept from an earlier run. Any other kind
 * carries no asker.
 */
export function withAsker(
  kind: EventKind,
  payload: EventPayload,
  isFounder: boolean,
): EventPayload {
  const { asker: _dropped, ...rest } = payload;
  void _dropped;
  return kind === "ask" || kind === "prospect_kit"
    ? { ...rest, asker: isFounder ? "founder" : "team" }
    : rest;
}

/* ---------------------------------------------------------------- settings */

export function isSettingKey(value: unknown): value is SettingKey {
  return (SETTING_KEYS as readonly unknown[]).includes(value);
}

export type SettingResult<K extends SettingKey = SettingKey> =
  { ok: true; value: AgentSettings[K] } | { ok: false; message: string };

/** Checks a settings value against the shape its key has. */
export function validateSetting(key: unknown, input: unknown): SettingResult {
  if (!isSettingKey(key))
    return { ok: false, message: "That setting doesn't exist." };
  const given =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : null;
  if (!given) return { ok: false, message: "That value isn't right." };
  if (key === "sorter") {
    if (typeof given.apply !== "boolean")
      return { ok: false, message: "Choose on or off." };
    return { ok: true, value: { apply: given.apply } };
  }
  if (key === "auto_start") {
    // outreach_move came later: left out, it is off.
    const move =
      given.outreach_move === undefined ? false : given.outreach_move;
    if (
      typeof given.booking !== "boolean" ||
      typeof given.mail !== "boolean" ||
      typeof move !== "boolean"
    ) {
      return { ok: false, message: "Choose on or off for each." };
    }
    return {
      ok: true,
      value: { booking: given.booking, mail: given.mail, outreach_move: move },
    };
  }
  if (key === "caps") {
    const runs = runsCap(given.events_per_lead_per_day);
    if (runs === null)
      return {
        ok: false,
        message: `Runs for one lead in a day must be a whole number from ${CAP_LIMITS.runsMin} to ${CAP_LIMITS.runsMax}.`,
      };
    const dollars = (value: unknown) =>
      value === null || value === undefined ? null : usdCap(value);
    const perLead = dollars(given.usd_per_lead);
    const perMonth = dollars(given.usd_per_month);
    const range = `from $${CAP_LIMITS.usdMin} to $${CAP_LIMITS.usdMax.toLocaleString("en-US")}, with at most two decimals, or empty for no limit`;
    if (perLead === null && given.usd_per_lead != null)
      return {
        ok: false,
        message: `Dollars for one lead must be ${range}.`,
      };
    if (perMonth === null && given.usd_per_month != null)
      return {
        ok: false,
        message: `Dollars in a month must be ${range}.`,
      };
    return {
      ok: true,
      value: {
        events_per_lead_per_day: runs,
        usd_per_lead: perLead,
        usd_per_month: perMonth,
      },
    };
  }
  if (key === "watch") {
    if (typeof given.enabled !== "boolean")
      return { ok: false, message: "Choose on or off for the daily check." };
    const perDay = watchPerDay(given.per_day);
    if (perDay === null)
      return {
        ok: false,
        message: `Companies checked in a day must be a whole number from ${WATCH_LIMITS.perDayMin} to ${WATCH_LIMITS.perDayMax}.`,
      };
    const everyDays = watchEveryDays(given.every_days);
    if (everyDays === null)
      return {
        ok: false,
        message: `Days between checks must be a whole number from ${WATCH_LIMITS.everyDaysMin} to ${WATCH_LIMITS.everyDaysMax}.`,
      };
    return {
      ok: true,
      value: { enabled: given.enabled, per_day: perDay, every_days: everyDays },
    };
  }
  if (key === "fit_profile") {
    if (typeof given.text !== "string")
      return { ok: false, message: "The description has to be text." };
    // One paragraph: line breaks and runs of spaces become one space.
    const text = oneLineText(given.text, FIT_PROFILE_MAX * 4);
    if (text.length > FIT_PROFILE_MAX)
      return {
        ok: false,
        message: `Keep the description to ${FIT_PROFILE_MAX} characters.`,
      };
    return { ok: true, value: { text } };
  }
  if (key === "search") {
    const search = cleanSearchSetting(given, true);
    return search.ok ? { ok: true, value: search.value } : search;
  }
  if (
    !Array.isArray(given.rules) ||
    given.rules.some((rule) => typeof rule !== "string")
  ) {
    return { ok: false, message: "The rules have to be a list of lines." };
  }
  const rules = given.rules
    .map((rule) => oneLineText(rule, 300))
    .filter(Boolean);
  if (rules.length > 30) return { ok: false, message: "Keep it to 30 rules." };
  return { ok: true, value: { rules } };
}
