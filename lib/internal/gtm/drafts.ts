import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { isMissingTable } from "@/lib/internal/community/data";
import { isUuid } from "@/lib/internal/community/clean";
import {
  DRAFT_COLUMNS,
  GTM_MIGRATION_HINT,
  addresseeEmail,
  canDo,
  checkDraftEdit,
  finalFields,
  refusal,
  companyArea,
  countWaiting,
  draftArea,
  inStatusList,
  replacedIds,
  statusAfter,
  toDraft,
  withReplaced,
  type AddresseeContact,
  type Draft,
  type DraftAction,
  type DraftCompany,
  type DraftFilters,
  type DraftResult,
  type DraftWithCompany,
} from "@/lib/internal/gtm/drafts-shared";
import { isInboundSource } from "@/lib/internal/inbound/rules";
import { isOwner } from "@/lib/internal/roles";
import {
  canSeeInbound,
  canSeeOutreach,
  type Staff,
} from "@/lib/internal/session";
import { audit } from "@/lib/internal/team/audit";
import { inList, selectRows, updateRows } from "@/lib/supabase-server";

/**
 * Drafts the agent wrote for someone outside, read and decided with the
 * service client. Nothing here sends anything anywhere.
 *
 *   - Deciding (approve, edit, drop, bring back) is the founders' only: the
 *     actions (app/internal/(dashboard)/gtm/actions.ts) check that, and
 *     decideDraft checks it again here.
 *   - The Approvals page lists every draft: call listDrafts only after
 *     requireOwner().
 *   - A company's page reads its own drafts with listOrgDrafts, which checks
 *     the person may use each draft's area itself: by the event that made
 *     it (a prospect kit's draft is Outreach's, any other event's is
 *     Inbound's), and by the company only when that event is gone.
 *
 * Before the migration has run every read answers "missing" (or nothing,
 * for the sidebar's count and the panel), never an error page.
 */

export const DRAFTS_TABLE = "agent_drafts";
const ORGS = "outreach_orgs";
const CONTACTS = "outreach_contacts";
const FILES = "agent_files";

export type GtmLoad<T> =
  { ok: true; value: T } | { ok: false; missing: boolean; message: string };

function readFailed<T>(what: string, message: string): GtmLoad<T> {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[gtm] reading ${what} failed: ${message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? GTM_MIGRATION_HINT
      : "Couldn't load this just now. Reload in a minute.",
  };
}

const FOUNDERS_ONLY = {
  ok: false as const,
  message: "Only the founders can do that.",
};
const GONE = {
  ok: false as const,
  message: "That draft isn't there any more. Reload the page.",
};
const TRY_AGAIN = {
  ok: false as const,
  message: "Couldn't save. Try again in a minute.",
};

function chunks<T>(items: readonly T[], size: number) {
  const parts: T[][] = [];
  for (let index = 0; index < items.length; index += size)
    parts.push(items.slice(index, index + size));
  return parts;
}

/* ------------------------------------------------------------- companies */

type OrgRow = { id: string; name: string; source: string; stage: string };

function companyOf(org: OrgRow, contactEmail: string | null): DraftCompany {
  const area = companyArea(org.source);
  return {
    id: org.id,
    name: org.name || "Unnamed company",
    area,
    href: `/${area}/${org.id}`,
    contactEmail,
  };
}

/**
 * The companies behind these ids, each with the address its messages go to
 * (addresseeEmail: the person the kit greets, never anyone marked do not
 * contact). Null when they can't be read.
 */
async function companies(
  ids: readonly string[],
): Promise<Map<string, DraftCompany> | null> {
  const found = new Map<string, DraftCompany>();
  for (const part of chunks([...new Set(ids)].filter(isUuid), 100)) {
    const [orgs, contacts] = await Promise.all([
      selectRows<OrgRow>(
        ORGS,
        new URLSearchParams({
          select: "id,name,source,stage",
          id: inList(part),
          limit: "1000",
        }),
      ),
      selectRows<AddresseeContact & { org_id: string }>(
        CONTACTS,
        new URLSearchParams({
          select: "org_id,email,is_primary,created_at,do_not_contact",
          org_id: inList(part),
          order: "is_primary.desc,created_at.asc",
          limit: "1000",
        }),
      ),
    ]);
    if (!orgs.ok) {
      readFailed("companies", orgs.message);
      return null;
    }
    const people = new Map<string, AddresseeContact[]>();
    if (contacts.ok) {
      for (const contact of contacts.rows)
        people.set(contact.org_id, [
          ...(people.get(contact.org_id) ?? []),
          contact,
        ]);
    } else {
      // Without contacts the drafts still show; only "Open in mail" goes.
      readFailed("contacts", contacts.message);
    }
    for (const org of orgs.rows)
      found.set(
        org.id,
        companyOf(org, addresseeEmail(people.get(org.id) ?? [])),
      );
  }
  return found;
}

/**
 * The kind of each event these drafts were made by, by event id. An event
 * that is gone is simply not in the map. Null when they can't be read.
 */
async function eventKinds(
  drafts: readonly Pick<Draft, "event_id">[],
): Promise<Map<string, string> | null> {
  const kinds = new Map<string, string>();
  const ids = [
    ...new Set(
      drafts
        .map((draft) => draft.event_id)
        .filter((id): id is string => isUuid(id)),
    ),
  ];
  for (const part of chunks(ids, 100)) {
    const result = await selectRows<{ id: string; kind: string }>(
      "agent_events",
      new URLSearchParams({
        select: "id,kind",
        id: inList(part),
        limit: "1000",
      }),
    );
    if (!result.ok) {
      readFailed("drafts' events", result.message);
      return null;
    }
    for (const row of result.rows) kinds.set(row.id, row.kind);
  }
  return kinds;
}

/* ----------------------------------------------------------- replaced */

type DraftKey = Pick<Draft, "id" | "org_id" | "name" | "status" | "created_at">;
const KEY_COLUMNS = "id,org_id,name,status,created_at";

/**
 * Every draft of these companies, any status, with only the columns that
 * tell which one is the newest of its name (replacedIds). Null when they
 * can't be read; "missing" before the migration.
 */
async function draftsOf(
  orgIds: readonly string[],
): Promise<DraftKey[] | "missing" | null> {
  const rows: DraftKey[] = [];
  for (const part of chunks([...new Set(orgIds)].filter(isUuid), 100)) {
    const result = await selectRows<DraftKey>(
      DRAFTS_TABLE,
      new URLSearchParams({
        select: KEY_COLUMNS,
        org_id: inList(part),
        limit: "5000",
      }),
    );
    if (!result.ok) {
      if (isMissingTable(result.message)) return "missing";
      readFailed("drafts", result.message);
      return null;
    }
    rows.push(...result.rows);
  }
  return rows;
}

/**
 * How many drafts really wait for a founder: waiting, and not replaced by
 * a newer draft of the same name (countWaiting). The one count behind the
 * sidebar badge, the Overview and the Monday review.
 */
export async function countWaitingDrafts(): Promise<
  { ok: true; count: number } | { ok: false; missing: boolean }
> {
  const waiting = await selectRows<DraftKey>(
    DRAFTS_TABLE,
    new URLSearchParams({
      select: KEY_COLUMNS,
      status: "eq.waiting",
      limit: "1000",
    }),
  );
  if (!waiting.ok) {
    const missing = isMissingTable(waiting.message);
    if (!missing) readFailed("waiting drafts", waiting.message);
    return { ok: false, missing };
  }
  if (!waiting.rows.length) return { ok: true, count: 0 };
  const all = await draftsOf(waiting.rows.map((draft) => draft.org_id));
  if (all === null || all === "missing")
    return { ok: false, missing: all === "missing" };
  return { ok: true, count: countWaiting(all) };
}

/* ----------------------------------------------------------------- reads */

/**
 * The drafts a status filter shows (inStatusList: Waiting leaves out the
 * replaced ones, Dropped shows them too, marked), newest first, with their
 * company. For the Approvals page: call after requireOwner().
 */
export async function listDrafts(
  filters: DraftFilters,
  limit = 200,
): Promise<GtmLoad<DraftWithCompany[]>> {
  const statuses =
    filters.status === "dropped" ? ["dropped", "waiting"] : [filters.status];
  const query = new URLSearchParams({
    select: DRAFT_COLUMNS,
    status: `in.(${statuses.join(",")})`,
    order: "created_at.desc,id.asc",
    limit: String(limit),
  });
  if (filters.kind) query.set("kind", `eq.${filters.kind}`);
  if (filters.channel) query.set("channel", `eq.${filters.channel}`);
  const result = await selectRows<Record<string, unknown>>(DRAFTS_TABLE, query);
  if (!result.ok) return readFailed("drafts", result.message);
  const read = result.rows.map(toDraft);
  if (!read.length) return { ok: true, value: [] };
  // Which of them a newer draft of the same name replaced: every draft of
  // those companies decides, not only the ones read here.
  const all =
    filters.status === "approved"
      ? []
      : await draftsOf(read.map((draft) => draft.org_id));
  if (all === null || all === "missing")
    return {
      ok: false,
      missing: all === "missing",
      message: "Couldn't load this just now. Reload in a minute.",
    };
  const replaced = replacedIds(all);
  const drafts = inStatusList(
    read.map((draft) => ({ ...draft, replaced: replaced.has(draft.id) })),
    filters.status,
  );
  if (!drafts.length) return { ok: true, value: [] };
  const known = await companies(drafts.map((draft) => draft.org_id));
  if (!known)
    return {
      ok: false,
      missing: false,
      message: "Couldn't load this just now. Reload in a minute.",
    };
  return {
    ok: true,
    value: drafts.flatMap((draft) => {
      const company = known.get(draft.org_id);
      return company ? [{ ...draft, company }] : [];
    }),
  };
}

/** Whether this person may read the drafts of a company in this area. */
export function canReadArea(
  staff: Pick<Staff, "roles">,
  area: DraftCompany["area"],
) {
  return area === "inbound" ? canSeeInbound(staff) : canSeeOutreach(staff);
}

/**
 * One company's drafts, for its page, with the address its messages go to.
 * Only the drafts the person may read: each draft's area by the event that
 * made it (draftArea), so a lead's draft needs Inbound and a prospect
 * kit's needs Outreach whatever the company looks like today. Null when
 * none is left, when there are none, or before the migration; "error"
 * when it couldn't be read.
 */
export async function listOrgDrafts(
  orgId: string,
  staff: Pick<Staff, "roles">,
): Promise<{ company: DraftCompany; drafts: Draft[] } | null | "error"> {
  if (!isUuid(orgId)) return null;
  const result = await selectRows<Record<string, unknown>>(
    DRAFTS_TABLE,
    new URLSearchParams({
      select: DRAFT_COLUMNS,
      org_id: `eq.${orgId.toLowerCase()}`,
      order: "created_at.desc,id.asc",
      limit: "100",
    }),
  );
  if (!result.ok) {
    const failed = readFailed("a company's drafts", result.message);
    return !failed.ok && failed.missing ? null : "error";
  }
  if (!result.rows.length) return null;
  // All of the company's drafts are here, so the newest of each name is too.
  const all = withReplaced(result.rows.map(toDraft));
  const [known, kinds] = await Promise.all([
    companies([orgId.toLowerCase()]),
    eventKinds(all),
  ]);
  if (!known || !kinds) return "error";
  const company = known.get(orgId.toLowerCase());
  if (!company) return null;
  const drafts = all.filter((draft) =>
    canReadArea(
      staff,
      draftArea(
        draft.event_id ? kinds.get(draft.event_id) : null,
        company.area,
      ),
    ),
  );
  return drafts.length ? { company, drafts } : null;
}

/**
 * How many drafts wait for a founder, for the sidebar's Approvals badge.
 * Kept for 30 seconds like the sidebar's other counts, so it never slows a
 * page; 0 before the migration (kept too) and 0 when it can't be read
 * (not kept, so the next page tries again).
 */
const keptWaitingCount = unstable_cache(
  async () => {
    const result = await countWaitingDrafts();
    if (result.ok) return result.count;
    if (result.missing) return 0;
    throw new Error("counting waiting drafts failed");
  },
  ["gtm-drafts-waiting"],
  { tags: ["gtm-drafts"], revalidate: 30 },
);

/** Drafts waiting for a founder; 0 when unknown. Call only for the founders. */
export async function waitingDraftCount(): Promise<number> {
  try {
    return await keptWaitingCount();
  } catch {
    return 0;
  }
}

/** After a draft changes: the next count goes to the database. */
export function draftsChanged() {
  try {
    revalidateTag("gtm-drafts", { expire: 0 });
  } catch {
    // Outside a request (a test, a script): nothing is kept there anyway.
  }
}

/* ----------------------------------------------------- files to approve */

/** The files a founder marks approved to send: decks, proposals and one-pagers. */
export const SENDABLE_FILE_KINDS = [
  "deck_pdf",
  "deck_pptx",
  "proposal",
  "one_pager",
] as const;

export type FileToApprove = {
  id: string;
  created_at: string;
  name: string;
  kind: string;
  bytes: number;
  company: DraftCompany;
};

/**
 * The agent's sendable files not yet approved to send: the newest version
 * of each file of each company (an older version doesn't wait once a newer
 * one is there), for companies not won or lost. Newest first. Call after
 * requireOwner().
 */
export async function listFilesToApprove(
  limit = 1000,
): Promise<GtmLoad<FileToApprove[]>> {
  const result = await selectRows<{
    id: string;
    created_at: string;
    org_id: string;
    name: string;
    kind: string;
    bytes: number | string | null;
    approved_to_send: boolean | null;
  }>(
    FILES,
    new URLSearchParams({
      select: "id,created_at,org_id,name,kind,bytes,approved_to_send",
      kind: `in.(${SENDABLE_FILE_KINDS.join(",")})`,
      order: "created_at.desc,id.asc",
      limit: String(limit),
    }),
  );
  if (!result.ok) return readFailed("files", result.message);
  const newest = new Map<string, (typeof result.rows)[number]>();
  for (const file of result.rows) {
    const key = `${file.org_id}\n${file.name}`;
    if (!newest.has(key)) newest.set(key, file);
  }
  const waiting = [...newest.values()].filter(
    (file) => file.approved_to_send !== true,
  );
  if (!waiting.length) return { ok: true, value: [] };
  const orgs = await selectRows<
    OrgRow & { kind: string | null; client_id: string | null }
  >(
    ORGS,
    new URLSearchParams({
      select: "id,name,source,stage,kind,client_id",
      id: inList(
        [...new Set(waiting.map((file) => file.org_id))].filter(isUuid),
      ),
      limit: "1000",
    }),
  );
  if (!orgs.ok) return readFailed("companies", orgs.message);
  // Leads and prospects (a client prospect not yet a client) still open.
  const open = new Map(
    orgs.rows
      .filter((org) => org.stage !== "won" && org.stage !== "lost")
      .filter(
        (org) =>
          isInboundSource(org.source) ||
          (org.kind === "client" && !org.client_id),
      )
      .map((org) => [org.id, companyOf(org, null)]),
  );
  return {
    ok: true,
    value: waiting.flatMap((file) => {
      const company = open.get(file.org_id);
      return company
        ? [
            {
              id: file.id,
              created_at: file.created_at,
              name: file.name,
              kind: file.kind,
              bytes: Number(file.bytes) || 0,
              company,
            },
          ]
        : [];
    }),
  };
}

/* ---------------------------------------------------------------- writes */

/**
 * Approves, drops or brings back a draft, or saves a founder's edit of a
 * waiting one (`edit`: the subject and body typed). Founders only, checked
 * here on top of the action's own check. The change is conditional on the
 * status read, so two founders deciding at once can't both win. Writes an
 * audit entry; the agent's own words are never changed.
 */
export async function decideDraft(
  id: string,
  action: DraftAction,
  staff: { email: string },
  edit?: { subject: unknown; body: unknown },
): Promise<DraftResult> {
  if (!isOwner(staff.email)) return FOUNDERS_ONLY;
  if (!isUuid(id)) return GONE;
  const found = await selectRows<Record<string, unknown>>(
    DRAFTS_TABLE,
    new URLSearchParams({
      select: DRAFT_COLUMNS,
      id: `eq.${id.toLowerCase()}`,
      limit: "1",
    }),
  );
  if (!found.ok) {
    if (isMissingTable(found.message))
      return { ok: false, message: GTM_MIGRATION_HINT };
    console.error(`[gtm] reading a draft failed: ${found.message}`);
    return TRY_AGAIN;
  }
  if (!found.rows[0]) return GONE;
  const draft = toDraft(found.rows[0]);
  // A newer draft of the same name for the same company replaces a
  // waiting one: it can't be approved, edited or dropped any more.
  let replaced = false;
  if (draft.status === "waiting") {
    const siblings = await draftsOf([draft.org_id]);
    if (siblings === null) return TRY_AGAIN;
    replaced = siblings !== "missing" && replacedIds(siblings).has(draft.id);
  }
  if (!canDo(draft.status, action, replaced))
    return { ok: false, message: refusal(draft.status, action, replaced) };

  const by = staff.email.toLowerCase();
  let patch: Record<string, unknown>;
  if (action === "edit") {
    const checked = checkDraftEdit(
      edit ?? { subject: undefined, body: undefined },
      draft.channel,
    );
    if (!checked.ok) return checked;
    patch = finalFields(draft, checked);
  } else if (action === "restore") {
    // Waiting again, undecided; a founder's earlier edit stays.
    patch = { status: "waiting", decided_by: null, decided_at: null };
  } else {
    patch = {
      status: statusAfter(action),
      decided_by: by,
      decided_at: new Date().toISOString(),
    };
  }

  const saved = await updateRows(
    DRAFTS_TABLE,
    new URLSearchParams({ id: `eq.${draft.id}`, status: `eq.${draft.status}` }),
    patch,
  );
  if (!saved.ok) {
    if (isMissingTable(saved.message))
      return { ok: false, message: GTM_MIGRATION_HINT };
    console.error(`[gtm] saving a draft failed: ${saved.message}`);
    return TRY_AGAIN;
  }
  if (!saved.count)
    return {
      ok: false,
      message: "Someone changed this draft just now. Reload the page.",
    };

  // A lead's or a prospect's draft by the event that made it (draftArea);
  // by the company only when that event is gone.
  const [org, kinds] = await Promise.all([
    selectRows<{ source: string }>(
      ORGS,
      new URLSearchParams({
        select: "source",
        id: `eq.${draft.org_id}`,
        limit: "1",
      }),
    ),
    eventKinds([draft]),
  ]);
  const lead =
    draftArea(
      draft.event_id ? kinds?.get(draft.event_id) : null,
      companyArea(org.ok ? org.rows[0]?.source : null),
    ) === "inbound";
  const after: Draft = { ...draft, ...(patch as Partial<Draft>) };
  await audit({
    actor: by,
    // The audit trail takes "inbound" for the agent's work; it has no
    // Outreach area yet, so a prospect's draft is kept there too, marked.
    area: "inbound",
    action:
      action === "edit"
        ? "edited draft"
        : action === "restore"
          ? "brought back draft"
          : `${statusAfter(action)} draft`,
    subject: draft.org_id,
    detail: {
      draft_id: draft.id,
      name: draft.name,
      kind: draft.kind,
      channel: draft.channel,
      company: lead ? "lead" : "prospect",
      ...(action === "edit"
        ? {
            subject_edited: after.final_subject !== null,
            body_edited: after.final_body !== null,
          }
        : { status_before: draft.status, status_after: after.status }),
    },
  });
  return {
    ok: true,
    id: draft.id,
    draft: after,
    message:
      action === "approve"
        ? "Approved. Copy it or open it in your mail to send it."
        : action === "drop"
          ? "Dropped"
          : action === "restore"
            ? "Back in the waiting list"
            : "Saved your changes",
  };
}
