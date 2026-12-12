import "server-only";
import { cache } from "react";
import { isMissingTable } from "@/lib/internal/community/data";
import { isUuid } from "@/lib/internal/community/clean";
import { todayKey } from "@/lib/internal/community/schema";
import {
  CONTACT_COLUMNS,
  DEFAULT_SETTINGS,
  GTM_MIGRATION_HINT,
  INBOUND_MIGRATION_HINT,
  INBOUND_SOURCES,
  INBOUND_STAGES,
  LEAD_COLUMNS,
  LEAD_EVENT_KINDS,
  PROSPECT_EVENT_KINDS,
  toAgentEvent,
  toAgentFile,
  toAgentSettings,
  toInboundMail,
  toLeadContact,
  toLeadOrg,
  type AgentEvent,
  type AgentFile,
  type AgentSettings,
  type CompanyFit,
  type EventKind,
  type EventPayload,
  type InboundLoad,
  type InboundMail,
  type InboundResult,
  type LeadCard,
  type LeadDetail,
  type SettingKey,
} from "@/lib/internal/inbound/schema";
import {
  FROM_OUTREACH_TAG,
  boardColumn,
  bookingHandsOff,
  bookingMovesStage,
  canMoveToInbound,
  canQueue,
  checkFollowUpDate,
  cleanMail,
  clearsFollowUp,
  companyDomainFromEmail,
  eventFitsCompany,
  inboundStageFor,
  isFreeMailDomain,
  isInboundSource,
  isProspect,
  isProspectEventKind,
  isSideRun,
  mailReplies,
  nameFromDomain,
  normalizeEmail,
  oneLineText,
  planFollowUps,
  plainText,
  stageAfter,
  threadIdFor,
  validatePayload,
  validateSetting,
  withTag,
  type FollowUpEvent,
  type FollowUpLead,
} from "@/lib/internal/inbound/rules";
import {
  monthStartIso,
  searchCallsByProvider,
  sumKnownUsd,
  type UsageRow,
} from "@/lib/internal/inbound/stats-math";
import type { CalBooking } from "@/lib/internal/inbound/webhooks";
import { domainOf } from "@/lib/internal/outreach/rules";
import { toCompanyFit } from "@/lib/internal/gtm/fit";
import { isOwner } from "@/lib/internal/roles";
import { audit } from "@/lib/internal/team/audit";
import {
  downloadFile,
  inList,
  insertRow,
  selectRows,
  signedFileUrl as createSignedUrl,
  updateRows,
  upsertRows,
} from "@/lib/supabase-server";

/**
 * Inbound reads and writes. Server only, with the service client, so
 * nothing here checks who is asking:
 *   - a page or action calls requireInbound() (lib/internal/inbound/access.ts)
 *     or checks canSeeInbound(staff) before using any function here that
 *     takes a `staff` or `createdBy` person;
 *   - the Cal.com webhook (app/api/webhooks/cal) and the Resend webhook
 *     call recordInboundMail and upsertLeadFromBooking after checking their
 *     signatures;
 *   - the cron route checks its secret.
 *
 * Money never leaves here: leads are read with LEAD_COLUMNS, which leaves
 * out est_value, currency and notes. Deal values stay on Outreach, for the
 * founders.
 *
 * Lists are read once per request (React cache), like Outreach. Writes by
 * a person leave an entry on the audit trail (area "inbound"); the
 * webhooks' own writes are marked by created_by instead.
 */

export const TABLES = {
  orgs: "outreach_orgs",
  contacts: "outreach_contacts",
  events: "agent_events",
  files: "agent_files",
  mail: "inbound_mail",
  settings: "agent_settings",
  usage: "agent_usage",
  audit: "team_audit",
  fit: "agent_fit",
} as const;

/** Who queues a follow-up when its date comes (app/api/cron/inbound-follow-ups). */
export const FOLLOW_UP_CRON = "cron:follow-up";

/** The audit action a person's change of a follow-up date is kept under. */
const FOLLOW_UP_AUDIT = "set follow-up";

export const FILES_BUCKET = "agent-files";

const GONE: InboundResult = {
  ok: false,
  message: "That isn't there any more. Reload the page.",
};
const TRY_AGAIN: { ok: false; message: string } = {
  ok: false,
  message: "Couldn't save. Try again in a minute.",
};

function readFailed<T>(what: string, message: string): InboundLoad<T> {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[inbound] reading ${what} failed: ${message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? INBOUND_MIGRATION_HINT
      : "Couldn't load inbound just now. Reload in a minute.",
  };
}

function writeFailed(
  what: string,
  message: string,
): { ok: false; message: string } {
  if (isMissingTable(message))
    return { ok: false, message: INBOUND_MIGRATION_HINT };
  console.error(`[inbound] saving ${what} failed: ${message}`);
  return TRY_AGAIN;
}

/** A person's email, as opposed to the system's own "webhook:cal" or "sorter". */
function isPerson(createdBy: string) {
  return /^[^\s@:]+@[^\s@:]+$/.test(createdBy);
}

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

/** The most rows PostgREST sends in one answer on Supabase (its default cap). */
const PAGE_ROWS = 1000;

/**
 * Reads every row matching `query`, a page at a time by id (a bigger
 * `limit` would be cut to the server's cap without a word), up to
 * `maxPages` pages. `truncated` says it stopped at that bound with rows
 * possibly left. `query` sets no order, limit or id filter; `select`
 * includes id.
 */
export async function selectPaged<T extends { id: string }>(
  table: string,
  query: URLSearchParams,
  options: { pageSize?: number; maxPages?: number } = {},
): Promise<
  { ok: true; rows: T[]; truncated: boolean } | { ok: false; message: string }
> {
  const pageSize = options.pageSize ?? PAGE_ROWS;
  const maxPages = options.maxPages ?? 20;
  const rows: T[] = [];
  let after = "";
  for (let page = 0; page < maxPages; page += 1) {
    const paged = new URLSearchParams(query);
    paged.set("order", "id.asc");
    paged.set("limit", String(pageSize));
    if (after) paged.set("id", `gt.${after}`);
    const result = await selectRows<T>(table, paged);
    if (!result.ok) return result;
    rows.push(...result.rows);
    if (result.rows.length < pageSize)
      return { ok: true, rows, truncated: false };
    after = result.rows[result.rows.length - 1].id;
  }
  return { ok: true, rows, truncated: true };
}

/* ----------------------------------------------------------------- reads */

/**
 * The fit the worker's lookups gave these companies (agent_fit), by id.
 * Empty, never an error, before the GTM migration has run or when it
 * can't be read: a missing label never stops a page.
 */
export async function readFits(
  orgIds: readonly string[],
): Promise<Map<string, CompanyFit>> {
  const fits = new Map<string, CompanyFit>();
  for (const part of chunks(
    orgIds.filter((id) => isUuid(id)),
    100,
  )) {
    const result = await selectRows<Record<string, unknown>>(
      TABLES.fit,
      new URLSearchParams({
        select: "org_id,level,reasons,checked_at",
        org_id: inList(part),
        limit: "1000",
      }),
    );
    if (!result.ok) {
      if (!isMissingTable(result.message))
        console.error(`[inbound] reading fit failed: ${result.message}`);
      return fits;
    }
    for (const row of result.rows) {
      const fit = toCompanyFit(row);
      if (fit)
        fits.set(fit.org_id, {
          level: fit.level,
          reasons: fit.reasons,
          checked_at: fit.checked_at,
        });
    }
  }
  return fits;
}

/**
 * Every inbound lead as a board card, by name. Cached for the request.
 * Call after requireInbound().
 */
export const listInboundLeads = cache(
  async (): Promise<InboundLoad<LeadCard[]>> => {
    const orgs = await selectRows<Record<string, unknown>>(
      TABLES.orgs,
      new URLSearchParams({
        select: LEAD_COLUMNS,
        source: `in.(${INBOUND_SOURCES.join(",")})`,
        stage: `in.(${INBOUND_STAGES.join(",")})`,
        order: "name.asc,id.asc",
        limit: "1000",
      }),
    );
    if (!orgs.ok) return readFailed("leads", orgs.message);
    const leads = orgs.rows.map(toLeadOrg);
    if (leads.length === 0) return { ok: true, value: [] };

    // Only these leads' events, and only the kinds that are for leads: the
    // agent also works on Outreach prospects now (prospect_kit,
    // signal_check), and none of that belongs on the board, its status
    // line or My day, even for a company that moved over from Outreach.
    // Each lead's events come in one part, newest first.
    const eventRows: Record<string, unknown>[] = [];
    for (const part of chunks(
      leads.map((lead) => lead.id),
      100,
    )) {
      // A page at a time (one read stops at 1,000 rows); newest first
      // below, since the pages come by id.
      const events = await selectPaged<
        Record<string, unknown> & { id: string }
      >(
        TABLES.events,
        new URLSearchParams({
          select: "id,org_id,kind,status,created_at,error,waiting_items",
          org_id: inList(part),
          kind: inList([...LEAD_EVENT_KINDS]),
        }),
      );
      if (!events.ok) return readFailed("events", events.message);
      eventRows.push(...events.rows);
    }
    eventRows.sort((a, b) => {
      const left = String(a.created_at ?? "");
      const right = String(b.created_at ?? "");
      return left < right ? 1 : left > right ? -1 : 0;
    });
    const fits = await readFits(leads.map((lead) => lead.id));
    const byOrg = new Map<
      string,
      {
        kind: EventKind;
        status: AgentEvent["status"];
        created_at: string;
        error: string;
        waiting: number;
      }[]
    >();
    for (const row of eventRows) {
      const event = toAgentEvent(row);
      const list = byOrg.get(event.org_id) ?? [];
      list.push({
        kind: event.kind,
        status: event.status,
        created_at: event.created_at,
        error: event.error,
        waiting: event.waiting_items.length,
      });
      byOrg.set(event.org_id, list);
    }

    const main = new Map<string, { name: string; email: string | null }>();
    for (const part of chunks(
      leads.map((lead) => lead.id),
      100,
    )) {
      const contacts = await selectRows<Record<string, unknown>>(
        TABLES.contacts,
        new URLSearchParams({
          select: CONTACT_COLUMNS,
          org_id: inList(part),
          order: "is_primary.desc,created_at.asc",
          limit: "1000",
        }),
      );
      if (!contacts.ok) return readFailed("contacts", contacts.message);
      for (const row of contacts.rows) {
        const contact = toLeadContact(row);
        if (!main.has(contact.org_id))
          main.set(contact.org_id, {
            name: contact.name,
            email: contact.email,
          });
      }
    }

    const cards: LeadCard[] = [];
    for (const org of leads) {
      const history = byOrg.get(org.id) ?? [];
      const column = boardColumn(org.stage, history);
      if (!column) continue;
      cards.push({
        org,
        column,
        fit: fits.get(org.id) ?? null,
        primaryContact: main.get(org.id) ?? null,
        // A lookup of the company is never the card's status (isSideRun).
        latest: history.find((event) => !isSideRun(event.kind)) ?? null,
      });
    }
    return { ok: true, value: cards };
  },
);

/**
 * One lead with its people, its events (newest first) and the files the
 * agent made. Null when there's no such inbound lead; "error" when it
 * couldn't be read. Call after requireInbound().
 */
async function readInboundLead(
  id: string,
): Promise<LeadDetail | null | "error"> {
  if (!isUuid(id)) return null;
  const org = await selectRows<Record<string, unknown>>(
    TABLES.orgs,
    new URLSearchParams({ select: LEAD_COLUMNS, id: `eq.${id}`, limit: "1" }),
  );
  if (!org.ok) {
    readFailed("a lead", org.message);
    return "error";
  }
  const row = org.rows[0];
  if (!row) return null;
  const lead = toLeadOrg(row);
  if (
    !INBOUND_SOURCES.includes(lead.source as (typeof INBOUND_SOURCES)[number])
  )
    return null;

  const [contacts, events, files] = await Promise.all([
    selectRows<Record<string, unknown>>(
      TABLES.contacts,
      new URLSearchParams({
        select: CONTACT_COLUMNS,
        org_id: `eq.${id}`,
        order: "is_primary.desc,name.asc",
        limit: "200",
      }),
    ),
    // The lead's kinds only: a prospect_kit or signal_check left from the
    // company's Outreach days is not part of its Inbound story.
    selectRows<Record<string, unknown>>(
      TABLES.events,
      new URLSearchParams({
        select: "*",
        org_id: `eq.${id}`,
        kind: inList([...LEAD_EVENT_KINDS]),
        order: "created_at.desc",
        limit: "500",
      }),
    ),
    selectRows<Record<string, unknown>>(
      TABLES.files,
      new URLSearchParams({
        select: "*",
        org_id: `eq.${id}`,
        order: "created_at.desc",
        limit: "500",
      }),
    ),
  ]);
  for (const result of [contacts, events, files]) {
    if (!result.ok) {
      readFailed("a lead's details", result.message);
      return "error";
    }
  }
  if (!contacts.ok || !events.ok || !files.ok) return "error";
  const eventList = events.rows.map(toAgentEvent);
  return {
    org: lead,
    column: boardColumn(lead.stage, eventList) ?? "new",
    threadId: threadIdFor(lead),
    contacts: contacts.rows.map(toLeadContact),
    events: eventList,
    files: files.rows.map(toAgentFile),
  };
}

/**
 * One lead (see readInboundLead), read once per request: the lead page's
 * title and its body both ask for it.
 */
export const getInboundLead = cache(readInboundLead);

/** The mail the sorter held back for a person to decide, newest first. Call after requireInbound(). */
export async function listHeldMail(): Promise<InboundLoad<InboundMail[]>> {
  const result = await selectRows<Record<string, unknown>>(
    TABLES.mail,
    new URLSearchParams({
      select: "*",
      held: "is.true",
      correction: "eq.",
      order: "received_at.desc",
      limit: "200",
    }),
  );
  if (!result.ok) return readFailed("held mail", result.message);
  return { ok: true, value: result.rows.map(toInboundMail) };
}

/** The agent's settings, with defaults for anything missing; null when they can't be read. */
async function readAgentSettings(): Promise<AgentSettings | null> {
  const result = await selectRows<Record<string, unknown>>(
    TABLES.settings,
    new URLSearchParams({ select: "key,value", limit: "50" }),
  );
  if (!result.ok) {
    if (!isMissingTable(result.message))
      console.error(`[inbound] reading settings failed: ${result.message}`);
    return null;
  }
  return toAgentSettings(result.rows);
}

/** The agent's settings, with defaults for anything missing. Call after requireInbound(). */
export async function getAgentSettings(): Promise<AgentSettings> {
  return (await readAgentSettings()) ?? structuredClone(DEFAULT_SETTINGS);
}

/**
 * A short-lived link (60 seconds) to a file in the private bucket. Call
 * after requireInbound(), and only with a file read through getInboundLead.
 */
export async function signedFileUrl(
  file: Pick<AgentFile, "storage_path">,
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!file.storage_path)
    return { ok: false, message: "That file isn't there." };
  const result = await createSignedUrl(FILES_BUCKET, file.storage_path, 60);
  if (!result.ok) {
    console.error(`[inbound] signing a file link failed: ${result.message}`);
    return {
      ok: false,
      message: "Couldn't open that file. Try again in a minute.",
    };
  }
  return result;
}

/** The most of one Markdown file the research page reads. */
export const MAX_MARKDOWN_BYTES = 512 * 1024;

/**
 * The text of one of a lead's Markdown files, for the research page. The
 * caller has checked the person and that the file is this lead's.
 */
export async function readAgentMarkdown(
  file: Pick<AgentFile, "id" | "storage_path" | "bytes">,
): Promise<{ ok: true; text: string; cut: boolean } | { ok: false; message: string }> {
  if (!file.storage_path) return { ok: false, message: "That file isn't there." };
  const result = await downloadFile(FILES_BUCKET, file.storage_path);
  if (!result.ok) {
    console.error(`[inbound] reading file ${file.id} failed: ${result.message}`);
    return {
      ok: false,
      message: result.notFound
        ? "That file isn't there any more."
        : "Couldn't read that file. Reload in a minute.",
    };
  }
  const bytes = new Uint8Array(result.body);
  const cut = bytes.byteLength > MAX_MARKDOWN_BYTES;
  const text = new TextDecoder("utf-8", { fatal: false }).decode(
    cut ? bytes.subarray(0, MAX_MARKDOWN_BYTES) : bytes,
  );
  return { ok: true, text, cut };
}

/* ---------------------------------------------------------------- writes */

/**
 * Adds one queued event, its payload already checked (validatePayload) and
 * its company already checked (eventFitsCompany) by the caller. A missing
 * company answers GONE; an event kind the table doesn't take yet (the GTM
 * migration not run: its kind check refuses prospect_kit and signal_check)
 * answers the migration's hint.
 */
export async function insertAgentEvent(
  orgId: string,
  kind: EventKind,
  payload: EventPayload,
  createdBy: string,
): Promise<InboundResult> {
  const id = crypto.randomUUID();
  const inserted = await insertRow(TABLES.events, {
    id,
    org_id: orgId,
    kind,
    payload,
    status: "queued",
    created_by: createdBy.slice(0, 254),
  });
  if (inserted.ok) return { ok: true, id };
  if (inserted.message.includes("23503")) return GONE;
  if (
    isProspectEventKind(kind) &&
    /23514|agent_events_kind_check/.test(inserted.message)
  )
    return { ok: false, message: GTM_MIGRATION_HINT };
  return writeFailed("an event", inserted.message);
}

/**
 * Queues something for the agent to do for a lead. `createdBy` is the
 * signed-in person's email (call after requireInbound()), or "webhook:cal"
 * or "sorter". The company must be an inbound lead (eventFitsCompany),
 * whoever asks: a prospect's own kinds (prospect_kit, signal_check) are
 * queued from Outreach (lib/internal/gtm/prospects.ts), never here. A
 * person's event must also suit the lead's stage (canQueue) and moves the
 * stage where it means one (a proposal sent, won, lost); the system's own
 * events skip that check. Writes an audit entry for a person.
 */
export async function queueEvent(
  orgId: string,
  kind: EventKind,
  payload: unknown,
  createdBy: string,
): Promise<InboundResult> {
  if (!isUuid(orgId)) return GONE;
  if (isProspectEventKind(kind))
    return {
      ok: false,
      message:
        "That is for Outreach prospects. Ask for it on the company's Outreach page.",
    };
  const checked = validatePayload(kind, payload);
  if (!checked.ok) return checked;
  const person = isPerson(createdBy);

  const org = await selectRows<{
    stage: string;
    source: string | null;
    kind: string | null;
    client_id: string | null;
  }>(
    TABLES.orgs,
    new URLSearchParams({
      select: "stage,source,kind,client_id",
      id: `eq.${orgId}`,
      limit: "1",
    }),
  );
  if (!org.ok) return writeFailed("an event", org.message);
  // Only an inbound lead: Inbound access must never reach an outreach
  // prospect or a client, which share this table.
  if (!org.rows[0] || !eventFitsCompany(kind, org.rows[0])) return GONE;
  const stage = org.rows[0].stage;
  if (person && !canQueue(stage, kind))
    return {
      ok: false,
      message: "The agent can't be asked that at this stage.",
    };

  const inserted = await insertAgentEvent(
    orgId,
    kind,
    checked.payload,
    createdBy,
  );
  if (!inserted.ok) return inserted;
  const id = inserted.id ?? "";

  const moveTo = person ? stageAfter(kind) : null;
  const patch: Record<string, unknown> = {};
  if (moveTo) {
    patch.stage = moveTo;
    if (moveTo !== "proposal") patch.closed_on = todayKey();
    if (moveTo === "lost") patch.lost_reason = checked.payload.reason ?? "";
  }
  // The follow-up date goes with the stage: "Proposal sent" sets it (or
  // clears it, when the field was left empty); a reply, a win or a loss
  // ends the wait, so it goes.
  if (person && kind === "proposal_sent")
    patch.follow_up_on = checked.payload.follow_up_on ?? null;
  if (clearsFollowUp(kind)) patch.follow_up_on = null;
  if (Object.keys(patch).length) {
    const moved = await updateRows(
      TABLES.orgs,
      new URLSearchParams({
        id: `eq.${orgId}`,
        source: inList([...INBOUND_SOURCES]),
      }),
      {
        ...patch,
        updated_by: createdBy.slice(0, 254),
        updated_at: new Date().toISOString(),
      },
    );
    if (!moved.ok)
      console.error(
        `[inbound] updating a lead after ${kind} failed: ${moved.message}`,
      );
  }
  if (person) {
    await audit({
      actor: createdBy,
      area: "inbound",
      action: "queued",
      subject: orgId,
      detail: {
        kind,
        event_id: id,
        stage_before: stage,
        ...(moveTo ? { stage_after: moveTo } : {}),
        ...("follow_up_on" in patch
          ? { follow_up_on: patch.follow_up_on }
          : {}),
      },
    });
  }
  return { ok: true, id };
}

/** An organisation found for a person, and how: by one of its contacts' exact email, or only by its domain. */
export type PersonMatch = {
  id: string;
  name: string;
  stage: string;
  source: string;
  kind: string | null;
  client_id: string | null;
  tags: string[] | null;
  /**
   * "email": exactly one company has a contact with this address;
   * "emails": several do, and this is the oldest contact's (which one was
   * meant is a person's call); "domain": no contact, only the domain.
   */
  matchedBy: "email" | "emails" | "domain";
};

type MatchedOrg = Omit<PersonMatch, "matchedBy">;
const MATCH_COLUMNS = "id,name,stage,source,kind,client_id,tags";

/**
 * The organisation a person is already known as: by a contact with exactly
 * this email (the oldest contact's, when several companies have one), else
 * by the company's domain. `matchedBy` says which: a domain match only
 * means someone typed an address at that domain.
 */
export async function findOrgForPerson(
  email: string,
  domain: string | null,
): Promise<PersonMatch | null | "error"> {
  if (email) {
    const contact = await selectRows<{ org_id: string }>(
      TABLES.contacts,
      new URLSearchParams({
        select: "org_id",
        email: `eq.${email}`,
        order: "created_at.asc",
        limit: "20",
      }),
    );
    if (!contact.ok) return "error";
    const orgId = contact.rows[0]?.org_id;
    const companies = new Set(contact.rows.map((row) => row.org_id)).size;
    if (orgId) {
      const org = await selectRows<MatchedOrg>(
        TABLES.orgs,
        new URLSearchParams({
          select: MATCH_COLUMNS,
          id: `eq.${orgId}`,
          limit: "1",
        }),
      );
      if (!org.ok) return "error";
      if (org.rows[0])
        return {
          ...org.rows[0],
          matchedBy: companies > 1 ? "emails" : "email",
        };
    }
  }
  if (domain) {
    const org = await selectRows<MatchedOrg>(
      TABLES.orgs,
      new URLSearchParams({
        select: MATCH_COLUMNS,
        domain: `eq.${domain}`,
        limit: "1",
      }),
    );
    if (!org.ok) return "error";
    return org.rows[0] ? { ...org.rows[0], matchedBy: "domain" } : null;
  }
  return null;
}

/** The filter that matches a row only while its source is still this value (null too). */
function sourceStill(source: string | null) {
  return source ? `eq.${source}` : "is.null";
}

/** The lead a booking belongs to, if there is one. For the webhook, after its signature check. */
export function findOrgForBooking(booking: Pick<CalBooking, "attendeeEmail">) {
  return findOrgForPerson(
    booking.attendeeEmail,
    companyDomainFromEmail(booking.attendeeEmail),
  );
}

export type BookingResult =
  | {
      ok: true;
      orgId: string;
      created: boolean;
      queued: boolean;
      /**
       * Set when the booking names a company that is not an inbound lead
       * and did not move it (see bookingHandsOff). Nothing was written for
       * it: the caller tells the founders, and a person confirms whose
       * booking it is. `movable` says whether "Move to Inbound" is on
       * offer on its Outreach page.
       */
      needsPerson?: { orgId: string; orgName: string; movable: boolean };
      /**
       * Set when an Outreach prospect booked from one of its own contacts'
       * exact address and moved into Inbound: the caller tells the founders.
       */
      movedFromOutreach?: { orgId: string; orgName: string };
    }
  | { ok: false; message: string };

/**
 * Turns a new or moved Cal.com booking into a lead. The attendee's email is
 * typed by whoever books and nobody has proved it, so a booking is trusted
 * to make a NEW company and to nudge a company that is already inbound, and
 * to do nothing else:
 *   - no company matches (by the attendee's company domain, else by a
 *     contact with the same email): a new org is made with source
 *     inbound_call at "call booked", the attendee is its contact. A
 *     free-mail attendee (gmail and the like) never makes a domain, so the
 *     company is named from the booking's company answer, else from their
 *     own name.
 *   - the match is already inbound: it may move to "call booked" (only from
 *     the early stages) and queue lead_created once. Its source is never
 *     changed and no contact is added, so a booking cannot widen who is on
 *     the company.
 *   - the founders switched on auto_start.outreach_move (off unless they
 *     do: a booking doesn't prove who typed the email), and the match is an
 *     Outreach client prospect, found by one of its contacts' exact email,
 *     not a client, early in Outreach (lead, contacted, replied, not now;
 *     see bookingHandsOff): it moves into Inbound. Source inbound_call, stage call booked, the tag
 *     from-outreach added (the others kept), audited, and the webhook tells
 *     the founders. No contact is added and nothing else changes: the
 *     booker only moves a prospect we were already writing to, at an
 *     address we already had for them.
 *   - the match is anything else (the switch is off or the settings can't
 *     be read, found by domain only, a client, won or lost, or further on
 *     in Outreach): this stops anyone booking with an
 *     address at a prospect's domain to rewrite that company. Nothing is
 *     written and no event is queued; the result says a person is needed,
 *     and the webhook tells the founders.
 * lead_created is queued only while auto_start.booking is on. Call from the
 * verified webhook only.
 */
export async function upsertLeadFromBooking(
  booking: CalBooking,
): Promise<BookingResult> {
  const domain = companyDomainFromEmail(booking.attendeeEmail);
  const by = "webhook:cal";
  // Read once per booking. Unreadable: no move from Outreach, and the agent
  // starts as it did before (the default).
  const settings = await readAgentSettings();
  const moveFromOutreach = settings?.auto_start.outreach_move === true;
  const startAgent = (settings ?? DEFAULT_SETTINGS).auto_start.booking;
  let existing = await findOrgForPerson(booking.attendeeEmail, domain);
  if (existing === "error")
    return { ok: false, message: "Couldn't look the company up" };

  let orgId = existing?.id ?? "";
  let created = false;
  if (!existing) {
    const name = oneLineText(
      booking.companyName ||
        (domain ? nameFromDomain(domain) : "") ||
        booking.attendeeName ||
        booking.attendeeEmail,
      140,
    );
    orgId = crypto.randomUUID();
    const inserted = await insertRow(TABLES.orgs, {
      id: orgId,
      name,
      website: domain ? `https://${domain}` : null,
      domain,
      kind: "client",
      stage: "call_booked",
      source: "inbound_call",
      created_by: by,
      updated_by: by,
    });
    if (inserted.ok) {
      created = true;
      // The attendee is the new company's first contact.
      const added = await insertRow(TABLES.contacts, {
        id: crypto.randomUUID(),
        org_id: orgId,
        name: booking.attendeeName || booking.attendeeEmail,
        email: booking.attendeeEmail,
        is_primary: true,
        created_by: by,
        updated_by: by,
      });
      if (!added.ok)
        return {
          ok: false,
          message: writeFailed("a booking's contact", added.message).message,
        };
    } else if (inserted.duplicate && domain) {
      // Two bookings at once for the same company: the other one won, and
      // this one is handled as a booking for an existing company.
      const again = await findOrgForPerson("", domain);
      if (!again || again === "error")
        return { ok: false, message: "Couldn't save the company" };
      existing = again;
      orgId = again.id;
    } else {
      const failed = writeFailed("a booking's company", inserted.message);
      return { ok: false, message: failed.message };
    }
  }

  let movedFromOutreach: { orgId: string; orgName: string } | undefined;
  if (existing && !isInboundSource(existing.source)) {
    const needsPerson = {
      ok: true as const,
      orgId,
      created: false,
      queued: false,
      needsPerson: {
        orgId,
        orgName: existing.name,
        movable: canMoveToInbound(existing),
      },
    };
    if (!moveFromOutreach || !bookingHandsOff(existing, existing.matchedBy))
      return needsPerson;
    // Only while it is still the row that was checked: same source, same
    // stage, still a client prospect and not a client.
    const moved = await updateRows(
      TABLES.orgs,
      new URLSearchParams({
        id: `eq.${orgId}`,
        source: sourceStill(existing.source),
        stage: `eq.${existing.stage}`,
        kind: "eq.client",
        client_id: "is.null",
      }),
      {
        source: "inbound_call",
        stage: "call_booked",
        tags: withTag(existing.tags, FROM_OUTREACH_TAG),
        // Outreach's own reminder date would read as a proposal's follow-up.
        follow_up_on: null,
        updated_by: by,
        updated_at: new Date().toISOString(),
      },
    );
    if (!moved.ok)
      return {
        ok: false,
        message: writeFailed("a booking's move to Inbound", moved.message)
          .message,
      };
    if (!moved.count) return needsPerson;
    await clearWatch(orgId, by);
    await audit({
      actor: by,
      area: "inbound",
      action: "moved from outreach",
      subject: orgId,
      detail: {
        from_source: existing.source,
        from_stage: existing.stage,
        stage_after: "call_booked",
        matched: "contact email",
        booking: booking.bookingUid,
      },
    });
    movedFromOutreach = { orgId, orgName: existing.name };
  } else if (existing) {
    if (bookingMovesStage(existing.stage)) {
      const moved = await updateRows(
        TABLES.orgs,
        new URLSearchParams({ id: `eq.${orgId}` }),
        {
          stage: "call_booked",
          updated_by: by,
          updated_at: new Date().toISOString(),
        },
      );
      if (!moved.ok)
        return {
          ok: false,
          message: writeFailed("a booking's stage", moved.message).message,
        };
    }
  }

  // lead_created once per lead, and only while bookings start the agent.
  // After a move from Outreach the booking is already saved: a failure
  // from here on is logged, never a failed webhook, so Cal.com doesn't
  // retry and the founders still hear of the move (the lead page's own
  // button can start the agent).
  const afterMove = (message: string) => {
    console.error(
      `[inbound] starting the agent after a move from Outreach failed: ${message}`,
    );
    return {
      ok: true as const,
      orgId,
      created,
      queued: false,
      movedFromOutreach: movedFromOutreach!,
    };
  };
  let queued = false;
  if (startAgent) {
    const earlier = await selectRows(
      TABLES.events,
      new URLSearchParams({
        select: "id",
        org_id: `eq.${orgId}`,
        kind: "eq.lead_created",
        limit: "1",
      }),
    );
    if (!earlier.ok) {
      if (movedFromOutreach) return afterMove(earlier.message);
      return {
        ok: false,
        message: writeFailed("a booking's event", earlier.message).message,
      };
    }
    if (earlier.rows.length === 0) {
      const result = await queueEvent(
        orgId,
        "lead_created",
        {
          contact_name: booking.attendeeName,
          call_at: booking.startTime,
          source: "inbound_call",
          message: booking.answers,
        },
        by,
      );
      if (!result.ok) {
        if (movedFromOutreach) return afterMove(result.message);
        return { ok: false, message: result.message };
      }
      queued = true;
    }
  }
  return movedFromOutreach
    ? { ok: true, orgId, created, queued, movedFromOutreach }
    : { ok: true, orgId, created, queued };
}

/**
 * Stores one received mail for the worker to sort: selected headers, body
 * text, de-duplicated by message id (a retried webhook adds nothing). Call
 * from the verified Resend webhook only.
 */
export async function recordInboundMail(
  mail: Parameters<typeof cleanMail>[0],
): Promise<{ ok: true; skipped?: string } | { ok: false; message: string }> {
  const clean = cleanMail(mail);
  if (!clean) return { ok: true, skipped: "No sender address or message id" };
  const saved = await upsertRows(
    TABLES.mail,
    [
      {
        message_id: clean.messageId,
        from_address: clean.fromAddress,
        from_name: clean.fromName,
        subject: clean.subject,
        headers: clean.headers,
        body_text: clean.bodyText,
        excerpt: clean.excerpt,
        sender_verified: clean.senderVerified,
        status: "new",
      },
    ],
    { onConflict: "message_id", keepExisting: true },
  );
  return saved.ok ? { ok: true } : { ok: false, message: saved.message };
}

type MailForDecision = {
  id: string;
  from_address: string;
  from_name: string;
  subject: string;
  excerpt: string;
  sender_verified: boolean;
  status: string;
  held: boolean;
  org_id: string | null;
  correction: string;
};

/**
 * A website a person typed: its domain and the address to keep. Empty text
 * is no website; anything without a usable host, or with a scheme other
 * than http(s), is refused.
 */
function typedWebsite(
  input: unknown,
):
  | { ok: true; domain: string | null; website: string | null }
  | { ok: false; message: string } {
  const text = oneLineText(input, 300);
  if (!text) return { ok: true, domain: null, website: null };
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1]?.toLowerCase();
  const domain = domainOf(text);
  if (
    !domain ||
    (scheme !== undefined && scheme !== "http" && scheme !== "https")
  )
    return { ok: false, message: "That website doesn't look right." };
  return { ok: true, domain, website: scheme ? text : `https://${text}` };
}

/** The company a person names for a mail on the Review page. */
export type MailCompany = { name: unknown; website: unknown };

/**
 * The company a person named, checked: a name, or a website (its name then
 * read off the domain), or both. A mail provider's domain is never a
 * company's website.
 */
function namedCompany(
  input: MailCompany,
):
  | { ok: true; name: string; domain: string | null; website: string | null }
  | { ok: false; message: string } {
  const site = typedWebsite(input.website);
  if (!site.ok) return site;
  if (site.domain && isFreeMailDomain(site.domain))
    return {
      ok: false,
      message: `${site.domain} is a mail provider, not the company's website.`,
    };
  const name =
    oneLineText(input.name, 140) ||
    (site.domain ? nameFromDomain(site.domain) : "");
  if (!name)
    return { ok: false, message: "Add the company's name or website." };
  return {
    ok: true,
    name,
    domain: site.domain,
    website: site.domain ? `https://${site.domain}` : null,
  };
}

/**
 * The lead a mail becomes once a person says it is one. When the person
 * named the company (the Review page's Lead form), that company is the lead:
 * the one already using its website if it is an inbound lead, else a new
 * one. Otherwise the sender's domain is kept as the company's identity only
 * when the receiving provider verified the sender (sender_verified); a mail
 * that only claims a domain gets a lead with a name and a contact, never the
 * domain. A sender who already belongs to an inbound lead is linked to it
 * and nothing about that lead changes. A company that is an outreach
 * prospect or a client is refused, for a person to follow up there.
 */
async function leadFromMail(
  mail: MailForDecision,
  staff: { email: string },
  company?: MailCompany,
): Promise<
  | { ok: true; orgId: string; created: boolean; note: string }
  | { ok: false; message: string }
> {
  const email = normalizeEmail(mail.from_address);
  const named = company ? namedCompany(company) : null;
  if (named && !named.ok) return named;
  const domain = named
    ? named.domain
    : mail.sender_verified
      ? companyDomainFromEmail(email)
      : null;
  // A named company is matched by its website alone: the sender may be
  // known elsewhere (an agency writing for a client), and the person chose.
  const existing = named
    ? domain
      ? await findOrgForPerson("", domain)
      : null
    : await findOrgForPerson(email ?? "", domain);
  if (existing === "error") return TRY_AGAIN;
  if (existing) {
    if (!isInboundSource(existing.source))
      return {
        ok: false,
        message: `${existing.name} is already in Outreach or Clients. Mark this as not a lead and follow it up there.`,
      };
    return {
      ok: true,
      orgId: existing.id,
      created: false,
      note: `Added to ${existing.name}, which is already a lead.`,
    };
  }

  const contactName = oneLineText(mail.from_name, 120);
  const name =
    named?.name ||
    (domain ? nameFromDomain(domain) : "") ||
    contactName ||
    oneLineText(email ?? mail.from_address, 140);
  if (!name)
    return {
      ok: false,
      message: "That mail has no sender to name the lead after.",
    };
  const message = plainText(
    [mail.subject, mail.excerpt].filter(Boolean).join("\n\n"),
    1000,
  );
  const by = staff.email.toLowerCase();
  const id = crypto.randomUUID();
  const inserted = await insertRow(TABLES.orgs, {
    id,
    name,
    website: domain ? `https://${domain}` : null,
    domain,
    kind: "client",
    stage: "lead",
    source: "inbound_email",
    interest: message,
    created_by: by,
    updated_by: by,
  });
  if (!inserted.ok) {
    if (inserted.duplicate)
      return {
        ok: false,
        message: "A company with that website already exists.",
      };
    return writeFailed("a lead from mail", inserted.message);
  }
  let note = "";
  if (email) {
    const added = await insertRow(TABLES.contacts, {
      id: crypto.randomUUID(),
      org_id: id,
      name: contactName || email,
      email,
      is_primary: true,
      created_by: by,
      updated_by: by,
    });
    if (!added.ok) note = "The lead was added, but its contact wasn't saved.";
  }
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "added lead",
    subject: id,
    detail: {
      name,
      source: "inbound_email",
      from: "mail",
      named: Boolean(named),
    },
  });
  return { ok: true, orgId: id, created: true, note };
}

/**
 * A person's decision on a sorted mail: it was a lead, or it wasn't. Mail
 * the sorter held takes either answer. Mail it skipped can only be turned
 * into a lead ("this was a lead"). Saying lead makes the lead here, at once
 * (leadFromMail), for the company the person named when they did, ties the
 * mail to it and, when the founders have switched on starting the agent for
 * mail, queues its research. Call after requireInbound(); `staff` is the
 * signed-in person. Writes an audit entry.
 */
export async function resolveHeldMail(
  id: string,
  decision: "lead" | "not_lead",
  staff: { email: string },
  company?: MailCompany,
): Promise<InboundResult> {
  if (!isUuid(id)) return GONE;
  if (decision !== "lead" && decision !== "not_lead")
    return { ok: false, message: "Choose lead or not a lead." };
  const found = await selectRows<MailForDecision>(
    TABLES.mail,
    new URLSearchParams({
      select:
        "id,from_address,from_name,subject,excerpt,sender_verified,status,held,org_id,correction",
      id: `eq.${id}`,
      limit: "1",
    }),
  );
  if (!found.ok) return writeFailed("a mail decision", found.message);
  const mail = found.rows[0];
  if (!mail) return GONE;
  if (mail.org_id)
    return { ok: false, message: "That mail already belongs to a lead." };
  if (!mail.held) {
    if (mail.status !== "sorted") return GONE;
    if (decision !== "lead" || mail.correction === "lead")
      return { ok: false, message: "That mail was already decided." };
  }

  let orgId: string | null = null;
  let created = false;
  let note = "";
  if (decision === "lead") {
    const lead = await leadFromMail(mail, staff, company);
    if (!lead.ok) return lead;
    ({ orgId, created, note } = lead);
  }

  const result = await updateRows(
    TABLES.mail,
    new URLSearchParams({
      id: `eq.${id}`,
      org_id: "is.null",
      held: mail.held ? "is.true" : "is.false",
    }),
    {
      correction: decision,
      held: false,
      org_id: orgId,
      resolved_by: staff.email.toLowerCase(),
      resolved_at: new Date().toISOString(),
    },
  );
  if (!result.ok) return writeFailed("a mail decision", result.message);
  if (!result.count) return GONE;
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "resolved mail",
    subject: id,
    detail: { decision, org_id: orgId, was_held: mail.held },
  });

  if (orgId && created) {
    const settings = await getAgentSettings();
    if (settings.auto_start.mail) {
      const queued = await queueEvent(
        orgId,
        "lead_created",
        {
          contact_name: oneLineText(mail.from_name, 120),
          message: plainText(
            [mail.subject, mail.excerpt].filter(Boolean).join("\n\n"),
            1000,
          ),
          source: "inbound_email",
        },
        staff.email.toLowerCase(),
      );
      if (!queued.ok)
        note = `${note} The agent wasn't started: ${queued.message}`.trim();
    }
  }
  const base = { ok: true as const, id: orgId ?? id };
  return note ? { ...base, message: note } : base;
}

/**
 * Changes one of the agent's settings. The founders control these, so it
 * checks that itself on top of requireInbound(): anyone else is refused.
 * Writes an audit entry.
 */
export async function setAgentSetting(
  key: SettingKey,
  value: unknown,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isOwner(staff.email))
    return { ok: false, message: "Only the founders can change these." };
  const checked = validateSetting(key, value);
  if (!checked.ok) return checked;
  const saved = await upsertRows(
    TABLES.settings,
    [
      {
        key,
        value: checked.value,
        updated_at: new Date().toISOString(),
        updated_by: staff.email.toLowerCase(),
      },
    ],
    { onConflict: "key" },
  );
  if (!saved.ok) return writeFailed("a setting", saved.message);
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "changed setting",
    subject: key,
    detail: { value: checked.value },
  });
  return { ok: true };
}

/* ----------------------------------------------- counts, files and new leads */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How many agent events were queued, are running or failed in the last 7
 * days, for the board's status line. Leads' events only: the agent's work
 * on Outreach prospects (its own kinds, or any event on a company that
 * isn't an inbound lead) is left out. Call after requireInbound().
 */
export async function agentActivity(
  now = new Date(),
): Promise<InboundLoad<{ queued: number; running: number; failed: number }>> {
  // Both a page at a time: one read stops at 1,000 rows, and a lead left
  // out of the second would drop its events from the count.
  const [result, leads] = await Promise.all([
    selectPaged<{ id: string; status: string; org_id: string }>(
      TABLES.events,
      new URLSearchParams({
        select: "id,status,org_id",
        status: "in.(queued,running,failed)",
        kind: inList([...LEAD_EVENT_KINDS]),
        created_at: `gte.${new Date(now.getTime() - 7 * DAY_MS).toISOString()}`,
      }),
    ),
    selectPaged<{ id: string }>(
      TABLES.orgs,
      new URLSearchParams({
        select: "id",
        source: inList([...INBOUND_SOURCES]),
      }),
    ),
  ]);
  if (!result.ok) return readFailed("agent activity", result.message);
  if (!leads.ok) return readFailed("agent activity", leads.message);
  const isLead = new Set(leads.rows.map((row) => row.id));
  const count = (status: string) =>
    result.rows.filter((row) => row.status === status && isLead.has(row.org_id))
      .length;
  return {
    ok: true,
    value: {
      queued: count("queued"),
      running: count("running"),
      failed: count("failed"),
    },
  };
}

/** How many held mails wait for a decision (the sidebar badge); 0 if it can't be read. */
export async function heldMailCount(): Promise<number> {
  const result = await selectRows<{ id: string }>(
    TABLES.mail,
    new URLSearchParams({
      select: "id",
      held: "is.true",
      correction: "eq.",
      limit: "200",
    }),
  );
  return result.ok ? result.rows.length : 0;
}

type FileOwner = {
  source: string | null;
  kind: string | null;
  client_id: string | null;
};

/** One agent file whose company passes `belongs`; null when not, "error" when it couldn't be read. */
async function readCompanyFile(
  id: string,
  belongs: (org: FileOwner) => boolean,
): Promise<AgentFile | null | "error"> {
  if (!isUuid(id)) return null;
  const file = await selectRows<Record<string, unknown>>(
    TABLES.files,
    new URLSearchParams({ select: "*", id: `eq.${id}`, limit: "1" }),
  );
  if (!file.ok) {
    readFailed("a file", file.message);
    return "error";
  }
  const row = file.rows[0];
  if (!row) return null;
  const found = toAgentFile(row);
  const org = await selectRows<FileOwner>(
    TABLES.orgs,
    new URLSearchParams({
      select: "source,kind,client_id",
      id: `eq.${found.org_id}`,
      limit: "1",
    }),
  );
  if (!org.ok) {
    readFailed("a file's lead", org.message);
    return "error";
  }
  return org.rows[0] && belongs(org.rows[0]) ? found : null;
}

/**
 * One file of an inbound lead, for a download. Null when there is no such
 * file or its lead isn't an inbound one; "error" when it couldn't be read.
 * Call after checking canSeeInbound.
 */
export function getInboundFile(id: string) {
  return readCompanyFile(id, (org) => isInboundSource(org.source));
}

/**
 * Whether these files' events are this company's own prospect_kit or
 * signal_check runs: the ids of the files that are, by event_id. A file
 * with no event, or made by any other run, is never a prospect's file, so
 * nothing a company made as a lead shows on Outreach whatever its row says
 * now. Null when it can't be read.
 */
export async function prospectFileIds(
  orgId: string,
  files: readonly Pick<AgentFile, "id" | "event_id">[],
): Promise<Set<string> | null> {
  const eventIds = [
    ...new Set(
      files
        .map((file) => file.event_id)
        .filter((id): id is string => Boolean(id && isUuid(id))),
    ),
  ];
  const mine = new Set<string>();
  for (const part of chunks(eventIds, 100)) {
    const events = await selectRows<{ id: string }>(
      TABLES.events,
      new URLSearchParams({
        select: "id",
        id: inList(part),
        org_id: `eq.${orgId}`,
        kind: inList([...PROSPECT_EVENT_KINDS]),
        limit: "1000",
      }),
    );
    if (!events.ok) {
      readFailed("a file's run", events.message);
      return null;
    }
    for (const event of events.rows) mine.add(event.id);
  }
  return new Set(
    files
      .filter((file) => file.event_id && mine.has(file.event_id))
      .map((file) => file.id),
  );
}

/**
 * One file of an Outreach prospect (isProspect), for a download from its
 * Outreach page: only a file one of its own prospect_kit or signal_check
 * runs made (prospectFileIds). Null otherwise. Call after checking
 * canSeeOutreach.
 */
export async function getProspectFile(
  id: string,
): Promise<AgentFile | null | "error"> {
  const file = await readCompanyFile(id, isProspect);
  if (!file || file === "error") return file;
  const mine = await prospectFileIds(file.org_id, [file]);
  if (!mine) return "error";
  return mine.has(file.id) ? file : null;
}

/**
 * Marks a file approved to send, or takes that back: a lead's file, or an
 * Outreach prospect's (its one-pager). Only the founders may: this checks
 * that itself, on top of the caller's own check. Writes an audit entry.
 */
export async function setFileApproval(
  fileId: string,
  approved: boolean,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isOwner(staff.email))
    return { ok: false, message: "Only the founders can approve a file." };
  // A lead's file, or a prospect's own (see getProspectFile).
  let file = await getInboundFile(fileId);
  if (file === null) file = await getProspectFile(fileId);
  if (file === "error") return TRY_AGAIN;
  if (!file) return GONE;
  const by = staff.email.toLowerCase();
  const result = await updateRows(
    TABLES.files,
    new URLSearchParams({ id: `eq.${file.id}` }),
    approved
      ? {
          approved_to_send: true,
          approved_by: by,
          approved_at: new Date().toISOString(),
        }
      : { approved_to_send: false, approved_by: null, approved_at: null },
  );
  if (!result.ok) return writeFailed("a file approval", result.message);
  if (!result.count) return GONE;
  await audit({
    actor: staff.email,
    area: "inbound",
    action: approved ? "approved file" : "withdrew approval",
    subject: file.org_id,
    detail: { file_id: file.id, name: file.name },
  });
  return { ok: true, id: file.id };
}

export type NewLead = {
  name: unknown;
  website: unknown;
  source: unknown;
  contactName: unknown;
  contactEmail: unknown;
  message: unknown;
  startAgent: unknown;
};

/**
 * Adds a lead by hand: the company, its first contact and, if asked, a
 * lead_created event for the agent. Refuses a website whose domain already
 * belongs to an organisation of any source (an outreach prospect or a
 * client too), and says which. Call after requireInbound(); `staff` is the
 * signed-in person. Writes an audit entry.
 */
export async function createInboundLead(
  input: NewLead,
  staff: { email: string },
): Promise<InboundResult> {
  const name = oneLineText(input.name, 140);
  if (!name) return { ok: false, message: "Add the company's name." };
  if (!isInboundSource(typeof input.source === "string" ? input.source : ""))
    return { ok: false, message: "Say how they reached us: call or mail." };
  const source = input.source as string;

  const site = typedWebsite(input.website);
  if (!site.ok) return site;
  const { domain, website } = site;

  const emailText = oneLineText(input.contactEmail, 254);
  const email = emailText ? normalizeEmail(emailText) : null;
  if (emailText && !email)
    return { ok: false, message: "That email address doesn't look right." };
  const contactName = oneLineText(input.contactName, 120);
  const message = plainText(input.message, 2000);

  if (domain) {
    const existing = await findOrgForPerson("", domain);
    if (existing === "error") return TRY_AGAIN;
    if (existing) {
      const where = isInboundSource(existing.source)
        ? "Inbound"
        : "Outreach or Clients";
      return {
        ok: false,
        message: `${existing.name} already uses ${domain} (it is in ${where}).`,
      };
    }
  }

  const by = staff.email.toLowerCase();
  const id = crypto.randomUUID();
  const inserted = await insertRow(TABLES.orgs, {
    id,
    name,
    website,
    domain,
    kind: "client",
    stage: "lead",
    source,
    interest: message.slice(0, 1000),
    created_by: by,
    updated_by: by,
  });
  if (!inserted.ok) {
    if (inserted.duplicate)
      return {
        ok: false,
        message: "A company with that website already exists.",
      };
    return writeFailed("a lead", inserted.message);
  }

  let warning = "";
  if (contactName || email) {
    const added = await insertRow(TABLES.contacts, {
      id: crypto.randomUUID(),
      org_id: id,
      name: contactName || email || name,
      email,
      is_primary: true,
      created_by: by,
      updated_by: by,
    });
    if (!added.ok)
      warning = "The lead was added, but its contact wasn't saved.";
  }

  await audit({
    actor: staff.email,
    area: "inbound",
    action: "added lead",
    subject: id,
    detail: { name, source },
  });

  if (input.startAgent === true) {
    const queued = await queueEvent(
      id,
      "lead_created",
      {
        contact_name: contactName,
        message,
        source,
      },
      staff.email,
    );
    if (!queued.ok)
      warning = `${warning} The agent wasn't started: ${queued.message}`.trim();
  }
  return warning ? { ok: true, id, message: warning } : { ok: true, id };
}

/* --------------------------------------------------- Outreach to Inbound */

/**
 * Takes a company off the agent's watch list once it stops being a
 * prospect (moved to Inbound, say), so it never holds one of the 100
 * places. Best effort: before the GTM migration there is no column, and
 * that is fine.
 */
export async function clearWatch(orgId: string, by: string) {
  const result = await updateRows(
    TABLES.orgs,
    new URLSearchParams({ id: `eq.${orgId}`, watch: "is.true" }),
    { watch: false, updated_by: by.slice(0, 254) },
  );
  if (!result.ok && !isMissingTable(result.message))
    console.error(`[inbound] clearing a watch mark failed: ${result.message}`);
}

/**
 * Moves an Outreach company into Inbound by a person's choice (a booking
 * that matched it only by domain, say). Conditions as canMoveToInbound: a
 * client prospect, not a client, not inbound yet, not won or lost. The
 * stage is kept when Inbound has it, else it starts as a lead. Source
 * inbound_call, the tag from-outreach added, Outreach's follow-up date
 * cleared. Call after checking the person may use both Inbound and
 * Outreach. Writes an audit entry.
 */
export async function moveOrgToInbound(
  orgId: string,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isUuid(orgId)) return GONE;
  const found = await selectRows<{
    id: string;
    name: string;
    stage: string;
    source: string | null;
    kind: string | null;
    client_id: string | null;
    tags: string[] | null;
  }>(
    TABLES.orgs,
    new URLSearchParams({
      select: "id,name,stage,source,kind,client_id,tags",
      id: `eq.${orgId}`,
      limit: "1",
    }),
  );
  if (!found.ok) return writeFailed("a move to Inbound", found.message);
  const org = found.rows[0];
  if (!org) return GONE;
  if (isInboundSource(org.source))
    return { ok: false, message: `${org.name} is already in Inbound.` };
  if (org.client_id)
    return {
      ok: false,
      message: `${org.name} is already a client, so it stays out of Inbound.`,
    };
  if (org.kind !== "client")
    return {
      ok: false,
      message:
        "Only a client prospect can move to Inbound. An influencer or partner stays in Outreach.",
    };
  if (!canMoveToInbound(org))
    return {
      ok: false,
      message: "Only a company that isn't won or lost can move to Inbound.",
    };
  const stage = inboundStageFor(org.stage);
  const by = staff.email.toLowerCase();
  const moved = await updateRows(
    TABLES.orgs,
    new URLSearchParams({
      id: `eq.${org.id}`,
      source: sourceStill(org.source),
      stage: `eq.${org.stage}`,
      kind: "eq.client",
      client_id: "is.null",
    }),
    {
      source: "inbound_call",
      stage,
      tags: withTag(org.tags, FROM_OUTREACH_TAG),
      // Outreach's own reminder date would read as a proposal's follow-up.
      follow_up_on: null,
      updated_by: by,
      updated_at: new Date().toISOString(),
    },
  );
  if (!moved.ok) return writeFailed("a move to Inbound", moved.message);
  if (!moved.count)
    return {
      ok: false,
      message: "It changed while you were looking. Reload the page.",
    };
  await clearWatch(org.id, by);
  await audit({
    actor: staff.email,
    area: "inbound",
    action: "moved to inbound",
    subject: org.id,
    detail: {
      from_source: org.source,
      from_stage: org.stage,
      stage_after: stage,
    },
  });
  return { ok: true, id: org.id, message: `${org.name} is now in Inbound` };
}

/* --------------------------------------------------------------- follow-up */

/**
 * Sets or clears the follow-up date of a lead at Proposal (`day` empty or
 * null clears it). Call after requireInbound(). Writes an audit entry,
 * which is also how the daily job knows the date was set after a reply.
 */
export async function setLeadFollowUp(
  orgId: string,
  day: unknown,
  staff: { email: string },
): Promise<InboundResult> {
  if (!isUuid(orgId)) return GONE;
  const checked = checkFollowUpDate(day);
  if (!checked.ok) return checked;
  const found = await selectRows<{
    stage: string;
    source: string;
    follow_up_on: string | null;
  }>(
    TABLES.orgs,
    new URLSearchParams({
      select: "stage,source,follow_up_on",
      id: `eq.${orgId}`,
      limit: "1",
    }),
  );
  if (!found.ok) return writeFailed("a follow-up date", found.message);
  const org = found.rows[0];
  if (!org || !isInboundSource(org.source)) return GONE;
  if (org.stage !== "proposal")
    return {
      ok: false,
      message: "A follow-up date is only for a lead at Proposal.",
    };
  const saved = await updateRows(
    TABLES.orgs,
    new URLSearchParams({
      id: `eq.${orgId}`,
      source: inList([...INBOUND_SOURCES]),
      stage: "eq.proposal",
    }),
    {
      follow_up_on: checked.value,
      updated_by: staff.email.toLowerCase(),
      updated_at: new Date().toISOString(),
    },
  );
  if (!saved.ok) return writeFailed("a follow-up date", saved.message);
  if (!saved.count) return GONE;
  await audit({
    actor: staff.email,
    area: "inbound",
    action: FOLLOW_UP_AUDIT,
    subject: orgId,
    detail: { before: org.follow_up_on, after: checked.value },
  });
  return {
    ok: true,
    id: orgId,
    message: checked.value ? "Follow-up date saved" : "Follow-up date cleared",
  };
}

/**
 * When a person last changed each lead's follow-up date (the audit trail),
 * newest per lead; null when it couldn't be read.
 */
export async function followUpSetAt(
  orgIds: readonly string[],
): Promise<Record<string, string> | null> {
  const newest: Record<string, string> = {};
  for (const part of chunks(orgIds, 100)) {
    const result = await selectRows<{ subject: string; created_at: string }>(
      TABLES.audit,
      new URLSearchParams({
        select: "subject,created_at",
        area: "eq.inbound",
        action: `eq.${FOLLOW_UP_AUDIT}`,
        subject: inList([...part]),
        order: "created_at.desc",
        limit: "1000",
      }),
    );
    if (!result.ok) {
      console.error(
        `[inbound] reading follow-up changes failed: ${result.message}`,
      );
      return null;
    }
    for (const row of result.rows)
      if (!newest[row.subject] || row.created_at > newest[row.subject])
        newest[row.subject] = row.created_at;
  }
  return newest;
}

export type FollowUpRun =
  | {
      ok: true;
      /** The leads a follow_up_due was queued for, to tell the founders. */
      queued: { id: string; name: string }[];
      /** Dates cleared because a reply came after they were set. */
      cleared: number;
      /**
       * Left for another day: one is already queued, the date changed, or
       * it wasn't set for a proposal (no "Proposal sent", nobody set it).
       */
      skipped: number;
      failed: number;
    }
  | { ok: false; message: string };

/**
 * The daily follow-up job (app/api/cron/inbound-follow-ups, after its
 * secret check). For each inbound lead at Proposal whose follow-up date is
 * today or earlier (IST), see planFollowUps: a reply (an event, or mail
 * tied to the lead) since the date was set clears it with nothing queued,
 * and a date with no proposal behind it is left alone. Each date is cleared first, only
 * if it is still the same (so two runs at once, or a second run the same
 * day, find nothing to do), then follow_up_due is queued with
 * created_by "cron:follow-up"; if queueing fails the date is put back.
 */
export async function queueDueFollowUps(
  now = new Date(),
): Promise<FollowUpRun> {
  const today = todayKey(now);
  const due = await selectRows<FollowUpLead & { name: string }>(
    TABLES.orgs,
    new URLSearchParams({
      select: "id,name,stage,source,follow_up_on",
      source: inList([...INBOUND_SOURCES]),
      stage: "eq.proposal",
      follow_up_on: `lte.${today}`,
      order: "follow_up_on.asc",
      limit: "500",
    }),
  );
  if (!due.ok) return writeFailed("due follow-ups", due.message);
  const run = {
    ok: true as const,
    queued: [] as { id: string; name: string }[],
    cleared: 0,
    skipped: 0,
    failed: 0,
  };
  if (!due.rows.length) return run;

  // The leads' proposals, replies and follow-ups, and the mail tied to
  // them: the sorter, left to label only, ties a reply to its lead without
  // queueing reply_received.
  const ids = due.rows.map((lead) => lead.id);
  const events: FollowUpEvent[] = [];
  for (const part of chunks(ids, 100)) {
    const [found, mail] = await Promise.all([
      selectPaged<FollowUpEvent & { id: string }>(
        TABLES.events,
        new URLSearchParams({
          select: "id,org_id,kind,status,created_at",
          org_id: inList(part),
          kind: "in.(follow_up_due,proposal_sent,reply_received)",
        }),
      ),
      selectPaged<{
        id: string;
        org_id: string | null;
        received_at: string;
        label: string | null;
      }>(
        TABLES.mail,
        new URLSearchParams({
          select: "id,org_id,received_at,label",
          org_id: inList(part),
        }),
      ),
    ]);
    if (!found.ok) return writeFailed("due follow-ups", found.message);
    if (!mail.ok) return writeFailed("due follow-ups", mail.message);
    events.push(...found.rows, ...mailReplies(mail.rows));
  }

  // When a person last set each date (the audit trail): a date set after a
  // reply stands, and a date nobody set for a proposal is left alone. If
  // that can't be read, the leads it would decide wait a day.
  const setAt = await followUpSetAt(ids);
  let plan = planFollowUps(due.rows, events, today, setAt ?? {});
  if (!setAt) {
    run.skipped += plan.replied.length;
    plan = { ...plan, replied: [] };
  }
  run.skipped += plan.unsent.length;
  run.skipped += plan.busy.length;

  const byId = new Map(due.rows.map((lead) => [lead.id, lead]));
  const clearIfSame = (lead: FollowUpLead) =>
    updateRows(
      TABLES.orgs,
      new URLSearchParams({
        id: `eq.${lead.id}`,
        source: inList([...INBOUND_SOURCES]),
        stage: "eq.proposal",
        follow_up_on: `eq.${lead.follow_up_on}`,
      }),
      {
        follow_up_on: null,
        updated_by: FOLLOW_UP_CRON,
        updated_at: new Date().toISOString(),
      },
    );

  for (const id of plan.replied) {
    const lead = byId.get(id);
    if (!lead) continue;
    const cleared = await clearIfSame(lead);
    if (!cleared.ok) {
      console.error(
        `[inbound] clearing a follow-up date failed: ${cleared.message}`,
      );
      run.failed += 1;
    } else if (cleared.count) run.cleared += 1;
    else run.skipped += 1;
  }

  for (const id of plan.queue) {
    const lead = byId.get(id);
    if (!lead?.follow_up_on) continue;
    const claimed = await clearIfSame(lead);
    if (!claimed.ok) {
      console.error(
        `[inbound] clearing a follow-up date failed: ${claimed.message}`,
      );
      run.failed += 1;
      continue;
    }
    if (!claimed.count) {
      run.skipped += 1;
      continue;
    }
    const queued = await queueEvent(
      lead.id,
      "follow_up_due",
      { due_on: lead.follow_up_on },
      FOLLOW_UP_CRON,
    );
    if (queued.ok) {
      run.queued.push({ id: lead.id, name: lead.name });
      continue;
    }
    // Put the date back for the next run, unless someone set a new one.
    run.failed += 1;
    console.error(`[inbound] queueing a follow-up failed: ${queued.message}`);
    const restored = await updateRows(
      TABLES.orgs,
      new URLSearchParams({ id: `eq.${lead.id}`, follow_up_on: "is.null" }),
      { follow_up_on: lead.follow_up_on },
    );
    if (!restored.ok)
      console.error(
        `[inbound] putting a follow-up date back failed: ${restored.message}`,
      );
  }
  return run;
}

/* ------------------------------------------------------------------ spend */

export type AgentSpend = {
  /** Known dollars this calendar month (IST); null when none is recorded. */
  monthUsd: number | null;
  /** Calls to each search provider this month, most first. */
  searchCalls: { provider: string; calls: number }[];
  /** Known dollars for the lead asked about, all time; null when none. */
  leadUsd: number | null;
  /** More rows than were read: the totals are "at least". */
  monthPartial: boolean;
  leadPartial: boolean;
};

const NOTHING_SPENT: AgentSpend = {
  monthUsd: null,
  searchCalls: [],
  leadUsd: null,
  monthPartial: false,
  leadPartial: false,
};

/**
 * What the agent has spent, from agent_usage, read a page at a time (up to
 * 20 pages of 1,000 rows; past that the totals are marked partial). Founders
 * only: call it only after canSeeMoney(staff) is true, so nobody else's page
 * ever holds the numbers. Rows with no known price count as nothing. Null
 * when it can't be read; nothing recorded (all null) before the table
 * exists.
 */
export async function agentSpend(
  options: {
    orgId?: string;
    now?: Date;
    /** Paging bounds, for tests. */
    pageSize?: number;
    maxPages?: number;
  } = {},
): Promise<AgentSpend | null> {
  const now = options.now ?? new Date();
  const paging = { pageSize: options.pageSize, maxPages: options.maxPages };
  const [month, lead] = await Promise.all([
    selectPaged<UsageRow & { id: string }>(
      TABLES.usage,
      new URLSearchParams({
        select: "id,source,provider,calls,usd",
        created_at: `gte.${monthStartIso(now)}`,
      }),
      paging,
    ),
    options.orgId && isUuid(options.orgId)
      ? selectPaged<UsageRow & { id: string }>(
          TABLES.usage,
          new URLSearchParams({
            select: "id,source,provider,calls,usd",
            org_id: `eq.${options.orgId}`,
          }),
          paging,
        )
      : null,
  ]);
  for (const result of [month, lead]) {
    if (result && !result.ok) {
      if (isMissingTable(result.message)) return { ...NOTHING_SPENT };
      console.error(`[inbound] reading agent spend failed: ${result.message}`);
      return null;
    }
  }
  if (!month.ok) return null;
  return {
    monthUsd: sumKnownUsd(month.rows),
    searchCalls: searchCallsByProvider(month.rows),
    leadUsd: lead?.ok ? sumKnownUsd(lead.rows) : null,
    monthPartial: month.truncated,
    leadPartial: Boolean(lead?.ok && lead.truncated),
  };
}

/**
 * What the lead page needs to show a follow-up date by the daily job's
 * rules: the mail tied to the lead, as replies, and when a person last set
 * the date. Null when either can't be read (the page then shows the date).
 */
export async function followUpFacts(
  orgId: string,
): Promise<{ replies: FollowUpEvent[]; setAt: string | null } | null> {
  if (!isUuid(orgId)) return null;
  const [mail, setAt] = await Promise.all([
    selectPaged<{
      id: string;
      org_id: string | null;
      received_at: string;
      label: string | null;
    }>(
      TABLES.mail,
      new URLSearchParams({
        select: "id,org_id,received_at,label",
        org_id: `eq.${orgId}`,
      }),
    ),
    followUpSetAt([orgId]),
  ]);
  if (!mail.ok || !setAt) return null;
  return { replies: mailReplies(mail.rows), setAt: setAt[orgId] ?? null };
}
