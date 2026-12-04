import {
  isInboundSource,
  normalizeEmail,
  oneLineText,
  plainText,
} from "@/lib/internal/inbound/rules";
import { PROSPECT_EVENT_KINDS } from "@/lib/internal/inbound/schema";

/**
 * Drafts: a message the agent wrote for someone outside Studio1 (a first
 * message, a follow-up, a reply), waiting for a founder to approve, edit or
 * drop it. Nothing is ever sent from the dashboard: after approval a person
 * copies it, or opens it in their own mail. Types, labels and the rules for
 * what may happen next. Plain data, safe for client components; tested
 * beside it.
 *
 * Table: agent_drafts (supabase/migrations/20261201100000_agent_gtm.sql).
 * The worker adds rows; only the site changes the status or the final text.
 */

export const DRAFT_KINDS = [
  "first_message",
  "follow_up",
  "reply",
  "other",
] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

export const DRAFT_CHANNELS = ["email", "linkedin", "x", "other"] as const;
export type DraftChannel = (typeof DRAFT_CHANNELS)[number];

export const DRAFT_STATUSES = ["waiting", "approved", "dropped"] as const;
export type DraftStatus = (typeof DRAFT_STATUSES)[number];

/** The most the columns hold (the migration's checks). */
export const DRAFT_LIMITS = { subject: 200, body: 6000 } as const;

export const DRAFT_KIND_LABELS: Record<DraftKind, string> = {
  first_message: "First message",
  follow_up: "Follow-up",
  reply: "Reply",
  other: "Message",
};

export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  waiting: "Waiting",
  approved: "Approved",
  dropped: "Dropped",
};

export const DRAFT_CHANNEL_LABELS: Record<DraftChannel, string> = {
  email: "Email",
  linkedin: "LinkedIn",
  x: "X",
  other: "Other",
};

export type Draft = {
  id: string;
  created_at: string;
  org_id: string;
  event_id: string | null;
  /** The draft file's name in the run's folder, e.g. draft-follow-up.md. */
  name: string;
  kind: DraftKind;
  channel: DraftChannel;
  /** The agent's own words, kept as written. */
  subject: string;
  body: string;
  status: DraftStatus;
  /** A founder's edit, when there is one. */
  final_subject: string | null;
  final_body: string | null;
  decided_by: string | null;
  decided_at: string | null;
  /**
   * Worked out, not stored: still waiting, but the agent has since written
   * a newer draft under the same name for the same company (see
   * replacedIds). It doesn't wait any more and can't be decided.
   */
  replaced?: boolean;
};

/** The columns read for a draft (all of them; none is money). */
export const DRAFT_COLUMNS =
  "id,created_at,org_id,event_id,name,kind,channel,subject,body,status,final_subject,final_body,decided_by,decided_at";

/** The company a draft is for, as the pages link to it. */
export type DraftCompany = {
  id: string;
  name: string;
  /** Inbound for a lead, Outreach for a prospect (or anything else). */
  area: "inbound" | "outreach";
  href: string;
  /** The primary contact's address, only when it passes strictEmail. */
  contactEmail: string | null;
};

export type DraftWithCompany = Draft & { company: DraftCompany };

/** What a draft action answers: the draft as it now is, or a message safe to show. */
export type DraftResult =
  | { ok: true; id?: string; message?: string; draft?: Draft }
  | { ok: false; message: string };

/** Shown where a GTM table is read before its migration has run. */
export const GTM_MIGRATION_HINT =
  "This needs the GTM tables first: run supabase/migrations/20261201100000_agent_gtm.sql in the Supabase SQL editor, then reload.";

/* --------------------------------------------------------------- mapping */

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

function textOrNull(value: unknown) {
  return typeof value === "string" ? value : null;
}

function oneOf<T extends string>(
  options: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}

export function toDraft(row: Record<string, unknown>): Draft {
  return {
    id: text(row.id),
    created_at: text(row.created_at),
    org_id: text(row.org_id),
    event_id: textOrNull(row.event_id),
    name: text(row.name),
    kind: oneOf(DRAFT_KINDS, row.kind, "other"),
    channel: oneOf(DRAFT_CHANNELS, row.channel, "email"),
    subject: text(row.subject),
    body: text(row.body),
    status: oneOf(DRAFT_STATUSES, row.status, "waiting"),
    final_subject: textOrNull(row.final_subject),
    final_body: textOrNull(row.final_body),
    decided_by: textOrNull(row.decided_by),
    decided_at: textOrNull(row.decided_at),
  };
}

export function isDraftKind(value: unknown): value is DraftKind {
  return (DRAFT_KINDS as readonly unknown[]).includes(value);
}

export function isDraftChannel(value: unknown): value is DraftChannel {
  return (DRAFT_CHANNELS as readonly unknown[]).includes(value);
}

export function isDraftStatus(value: unknown): value is DraftStatus {
  return (DRAFT_STATUSES as readonly unknown[]).includes(value);
}

/* ----------------------------------------------------------------- rules */

export type DraftAction = "approve" | "drop" | "restore" | "edit";

export function isDraftAction(value: unknown): value is DraftAction {
  return (
    value === "approve" ||
    value === "drop" ||
    value === "restore" ||
    value === "edit"
  );
}

/**
 * What may happen to a draft in this status. Approved and dropped are
 * final: a dropped one can be brought back to waiting, an approved one can
 * only be copied. Only a waiting draft is approved, dropped or edited.
 */
export function canDo(
  status: DraftStatus,
  action: DraftAction,
  replaced = false,
): boolean {
  if (replaced) return false;
  if (action === "restore") return status === "dropped";
  return status === "waiting";
}

/** The status an action leaves a draft in. */
export function statusAfter(action: Exclude<DraftAction, "edit">): DraftStatus {
  return action === "approve"
    ? "approved"
    : action === "drop"
      ? "dropped"
      : "waiting";
}

/** Why an action was refused, in words, for a draft in this status. */
export function refusal(
  status: DraftStatus,
  action: DraftAction,
  replaced = false,
): string {
  if (replaced) return "A newer version of this draft came in. Use that one.";
  if (status === "approved")
    return "This draft is already approved. It can be copied, not changed.";
  if (status === "dropped")
    return action === "restore"
      ? "This draft isn't dropped."
      : "This draft was dropped. Bring it back first.";
  return action === "restore"
    ? "This draft is already waiting."
    : "That can't be done to this draft.";
}

/**
 * The text to show and send: a founder's edit where there is one, else the
 * agent's own words. `edited` says which.
 */
export function draftText(
  draft: Pick<Draft, "subject" | "body" | "final_subject" | "final_body">,
): {
  subject: string;
  body: string;
  edited: boolean;
} {
  const edited = draft.final_subject !== null || draft.final_body !== null;
  return {
    subject: draft.final_subject ?? draft.subject,
    body: draft.final_body ?? draft.body,
    edited,
  };
}

/**
 * A founder's edit, cleaned the way the worker cleans the agent's text:
 * plain text, line breaks kept in the body, the subject on one line. A
 * draft that isn't an email has no subject. Refused when the body is empty
 * or too long; a subject that is too long is refused too, so nothing typed
 * is cut without a word.
 */
export function checkDraftEdit(
  input: { subject: unknown; body: unknown },
  channel: DraftChannel,
):
  { ok: true; subject: string; body: string } | { ok: false; message: string } {
  if (typeof input.body !== "string")
    return { ok: false, message: "Write the message first." };
  if (
    input.subject !== undefined &&
    input.subject !== null &&
    typeof input.subject !== "string"
  )
    return { ok: false, message: "The subject isn't text." };
  const rawSubject = typeof input.subject === "string" ? input.subject : "";
  const subject =
    channel === "email"
      ? oneLineText(rawSubject, DRAFT_LIMITS.subject + 1)
      : "";
  if (subject.length > DRAFT_LIMITS.subject)
    return {
      ok: false,
      message: `The subject can be at most ${DRAFT_LIMITS.subject} characters.`,
    };
  const body = plainText(input.body, DRAFT_LIMITS.body + 1);
  if (!body) return { ok: false, message: "Write the message first." };
  if (body.length > DRAFT_LIMITS.body)
    return {
      ok: false,
      message: `The message can be at most ${DRAFT_LIMITS.body.toLocaleString("en-US")} characters.`,
    };
  return { ok: true, subject, body };
}

/**
 * What an edit stores: the cleaned text, or null where it is the agent's
 * own words again (so "edited" only shows for a real change).
 */
export function finalFields(
  draft: Pick<Draft, "subject" | "body">,
  edit: { subject: string; body: string },
): { final_subject: string | null; final_body: string | null } {
  const subject =
    edit.subject === oneLineText(draft.subject, DRAFT_LIMITS.subject)
      ? null
      : edit.subject;
  const body =
    edit.body === plainText(draft.body, DRAFT_LIMITS.body) ? null : edit.body;
  return { final_subject: subject, final_body: body };
}

/* ------------------------------------------------------------ after approval */

/**
 * Letters, digits and . _ + - before the @, and a plain domain: nothing
 * that could add copies, another address, a subject or a body to a mailto
 * link. The same rule as the lead page's contact link.
 */
const PLAIN_ADDRESS = /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** A contact's address when it is a plain one, lowercased; null otherwise. */
export function strictEmail(value: unknown): string | null {
  const address = normalizeEmail(value);
  return address && PLAIN_ADDRESS.test(address) ? address : null;
}

/** A company's contact, as much of it as choosing whom a message goes to needs. */
export type AddresseeContact = {
  email: string | null;
  is_primary: boolean | null;
  created_at: string | null;
  do_not_contact: boolean | null;
};

/**
 * Whom a company's messages go to: the person the prospect kit addresses
 * (lib/internal/gtm/prospects.ts makes the same choice inline): the primary
 * contact first, then the earliest added, never anyone who asked not to be
 * contacted. Their address when it is a plain one; null when there is no
 * such person, or they have no plain address (the message greets them, so
 * it never goes to someone else instead).
 */
export function addresseeEmail(
  contacts: readonly AddresseeContact[],
): string | null {
  const ordered = [...contacts].sort(
    (a, b) =>
      Number(b.is_primary === true) - Number(a.is_primary === true) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
  const person = ordered.find((contact) => contact.do_not_contact !== true);
  return person ? strictEmail(person.email) : null;
}

/* ------------------------------------------------------------ whose draft */

/**
 * Which area a draft belongs to, by its history first: a draft made by a
 * prospect's own event (prospect_kit, signal_check) is Outreach's, and one
 * made by any other event is Inbound's, whatever the company looks like
 * today (a lead moved to Outreach, or a prospect moved to Inbound, keeps
 * its earlier drafts where they were made). Only when the event is gone
 * does the company decide: Inbound for a lead, Outreach for anything else.
 */
export function draftArea(
  eventKind: string | null | undefined,
  companyArea: "inbound" | "outreach",
): "inbound" | "outreach" {
  if (eventKind)
    return (PROSPECT_EVENT_KINDS as readonly string[]).includes(eventKind)
      ? "outreach"
      : "inbound";
  return companyArea;
}

/** Where a company lives today: Inbound for a lead, Outreach for anything else. */
export function companyArea(
  source: string | null | undefined,
): "inbound" | "outreach" {
  return isInboundSource(source) ? "inbound" : "outreach";
}

/**
 * An "Open in mail" link for an approved email draft: to the contact's
 * address only when it passes strictEmail, with the subject and body each
 * encoded. Null for anything else (another channel, a draft not approved,
 * no plain address), so the button isn't offered.
 */
export function draftMailto(
  draft: Pick<
    Draft,
    "status" | "channel" | "subject" | "body" | "final_subject" | "final_body"
  >,
  email: string | null | undefined,
): string | null {
  if (draft.status !== "approved" || draft.channel !== "email") return null;
  const address = strictEmail(email);
  if (!address) return null;
  const { subject, body } = draftText(draft);
  const query = [
    subject ? `subject=${encodeURIComponent(subject)}` : null,
    `body=${encodeURIComponent(body)}`,
  ]
    .filter(Boolean)
    .join("&");
  return `mailto:${address}?${query}`;
}

/** What "Copy" puts on the clipboard: the subject on its own line first, for an email. */
export function copyText(
  draft: Pick<
    Draft,
    "channel" | "subject" | "body" | "final_subject" | "final_body"
  >,
): string {
  const { subject, body } = draftText(draft);
  return draft.channel === "email" && subject
    ? `Subject: ${subject}\n\n${body}`
    : body;
}

/** One line for a list: the subject, else the start of the body. */
export function draftLine(
  draft: Pick<Draft, "subject" | "body" | "final_subject" | "final_body">,
): string {
  const { subject, body } = draftText(draft);
  return oneLineText(subject || body, 160);
}

/* --------------------------------------------------------------- filters */

export type DraftFilters = {
  kind: DraftKind | "";
  channel: DraftChannel | "";
  status: DraftStatus;
};

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** The Approvals page's filters from its address; waiting drafts unless asked otherwise. */
export function parseDraftFilters(
  params: Record<string, string | string[] | undefined>,
): DraftFilters {
  const kind = first(params.kind);
  const channel = first(params.channel);
  const status = first(params.status);
  return {
    kind: isDraftKind(kind) ? kind : "",
    channel: isDraftChannel(channel) ? channel : "",
    status: isDraftStatus(status) ? status : "waiting",
  };
}

/** The address for a set of filters (the defaults left out). */
export function draftFiltersHref(base: string, filters: DraftFilters): string {
  const query = new URLSearchParams();
  if (filters.kind) query.set("kind", filters.kind);
  if (filters.channel) query.set("channel", filters.channel);
  if (filters.status !== "waiting") query.set("status", filters.status);
  return query.size ? `${base}?${query}` : base;
}

/**
 * The order a company's drafts are listed in: waiting first, then
 * approved, then dropped, newest first within each.
 */
export function panelOrder<
  T extends Pick<Draft, "status" | "created_at" | "id" | "replaced">,
>(drafts: readonly T[]): T[] {
  const rank: Record<DraftStatus, number> = {
    waiting: 0,
    approved: 1,
    dropped: 2,
  };
  // A replaced draft sits with the dropped ones.
  const of = (draft: T) => (draft.replaced ? rank.dropped : rank[draft.status]);
  return [...drafts].sort(
    (a, b) =>
      of(a) - of(b) ||
      b.created_at.localeCompare(a.created_at) ||
      a.id.localeCompare(b.id),
  );
}

/* --------------------------------------------------------- replaced drafts */

type DraftKey = Pick<Draft, "id" | "org_id" | "name" | "status" | "created_at">;

/**
 * When the agent corrects a message it writes the same draft file again in
 * a later run, and the worker adds a new row each time (it can't change an
 * older row's status). So among one company's drafts with the same name,
 * only the newest counts: an older one still waiting is replaced. These
 * are the ids of those replaced drafts. Approved and dropped drafts are
 * never replaced. Pass every draft of the companies concerned, any status.
 */
export function replacedIds(drafts: readonly DraftKey[]): Set<string> {
  const newest = new Map<string, DraftKey>();
  for (const draft of drafts) {
    const key = `${draft.org_id}\n${draft.name}`;
    const best = newest.get(key);
    if (
      !best ||
      draft.created_at > best.created_at ||
      (draft.created_at === best.created_at && draft.id > best.id)
    )
      newest.set(key, draft);
  }
  const replaced = new Set<string>();
  for (const draft of drafts)
    if (
      draft.status === "waiting" &&
      newest.get(`${draft.org_id}\n${draft.name}`)?.id !== draft.id
    )
      replaced.add(draft.id);
  return replaced;
}

/** The drafts with `replaced` set (see replacedIds). */
export function withReplaced<T extends DraftKey>(
  drafts: readonly T[],
): (T & { replaced: boolean })[] {
  const replaced = replacedIds(drafts);
  return drafts.map((draft) => ({
    ...draft,
    replaced: replaced.has(draft.id),
  }));
}

/** Drafts really waiting for a founder: waiting and not replaced. The one count for every badge and line. */
export function countWaiting(drafts: readonly DraftKey[]): number {
  const replaced = replacedIds(drafts);
  return drafts.filter(
    (draft) => draft.status === "waiting" && !replaced.has(draft.id),
  ).length;
}

/**
 * The drafts a status filter shows: Waiting leaves out replaced ones, and
 * Dropped shows them too (they won't be sent), marked replaced. `drafts`
 * already carry `replaced`.
 */
export function inStatusList<T extends Pick<Draft, "status" | "replaced">>(
  drafts: readonly T[],
  status: DraftStatus,
): T[] {
  return drafts.filter((draft) =>
    status === "waiting"
      ? draft.status === "waiting" && !draft.replaced
      : status === "dropped"
        ? draft.status === "dropped" ||
          (draft.status === "waiting" && draft.replaced === true)
        : draft.status === status,
  );
}
