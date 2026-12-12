"use server";

import { revalidatePath } from "next/cache";
import { isMailerConfigured } from "@/lib/mailer";
import { parseSendAt } from "@/lib/email-delivery";
import {
  callRpc,
  deleteRows,
  insertRow,
  updateRows,
} from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/community/data";
import { isUuid } from "@/lib/internal/community/clean";
import { mailAccess, requireMail } from "@/lib/internal/mail/access";
import {
  chunks,
  loadCampaign,
  selectAll,
  sendPlan,
} from "@/lib/internal/mail/data";
import {
  IMPORT_CHUNK,
  MAIL_MIGRATION_HINT,
  MAIL_SOURCES,
  cleanImportContact,
  cleanMailTag,
  cleanMailTags,
  cleanName,
  isMailSource,
  starterFor,
} from "@/lib/internal/mail/schema";
import { sendStep, sendTest, type StepResult } from "@/lib/internal/mail/send";

/**
 * Mail writes: people, their tags, campaigns and sending. Server actions
 * are public endpoints, so each checks the session itself: the founders and
 * community managers change things; community viewers only read.
 *
 * People are one row per address (a unique index in the database).
 * Importing someone who's already there adds the new tags to their row.
 */

export type MailResult =
  { ok: true; id?: string; message?: string } | { ok: false; message: string };

const DENIED = {
  ok: false as const,
  message: "You can read Mail but not change it.",
};

async function sender() {
  const staff = await requireMail();
  return mailAccess(staff) === "send" ? staff : null;
}

function failure(
  message: string,
  what = "save that",
): { ok: false; message: string } {
  if (
    isMissingTable(message) ||
    /mail_import_contacts|mail_tag|function .* does not exist|PGRST202/.test(
      message,
    )
  ) {
    return { ok: false, message: MAIL_MIGRATION_HINT };
  }
  console.error(`[mail] write failed: ${message}`);
  return { ok: false, message: `Couldn't ${what}. Try again in a moment.` };
}

function refresh() {
  revalidatePath("/internal/mail", "layout");
}

const asText = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const fieldsOf = (input: unknown) =>
  (typeof input === "object" && input !== null ? input : {}) as Record<
    string,
    unknown
  >;

/* --------------------------------------------------------------- people */

export type ImportResult =
  | { ok: true; added: number; updated: number; invalid: number }
  | { ok: false; message: string };

/**
 * Adds up to IMPORT_CHUNK people (the import dialog sends a big file in
 * parts), each with the import's `tags` plus any of their own. Every row is
 * checked again here. Someone already in Mail keeps their row: the new tags
 * are added to it, and a name only fills an empty one.
 */
export async function importContacts(
  contacts: unknown,
  tags: unknown,
): Promise<ImportResult> {
  const staff = await sender();
  if (!staff) return DENIED;
  const rows = Array.isArray(contacts)
    ? contacts.slice(0, IMPORT_CHUNK + 1)
    : [];
  if (rows.length === 0)
    return { ok: false, message: "There's nobody to add." };
  if (rows.length > IMPORT_CHUNK)
    return {
      ok: false,
      message: `Send at most ${IMPORT_CHUNK} people at a time.`,
    };
  const shared = cleanMailTags(tags);
  if (shared.length === 0)
    return {
      ok: false,
      message: "Add at least one tag, so you can find these people later.",
    };
  const valid = rows.map(cleanImportContact).filter((row) => row !== null);
  if (valid.length === 0)
    return { ok: true, added: 0, updated: 0, invalid: rows.length };
  const saved = await callRpc<{ added: number; updated: number }[]>(
    "mail_import_contacts",
    {
      rows: valid.map((row) => ({
        email: row.email,
        name: row.name,
        fields: row.fields,
        tags: cleanMailTags([...shared, ...(row.tags ?? [])]),
      })),
      actor: staff.email,
    },
  );
  if (!saved.ok) return failure(saved.message, "add those people");
  refresh();
  const counts = saved.data?.[0] ?? { added: 0, updated: 0 };
  return {
    ok: true,
    added: counts.added,
    updated: counts.updated,
    invalid: rows.length - valid.length,
  };
}

/**
 * Adds the people from one of the dashboard's own lists (the waitlist,
 * sign-ups who want updates, subscribers), tagged with that list's tag. A
 * copy, taken now: people who join later aren't added by themselves.
 */
export async function addFromSource(sourceKey: unknown): Promise<ImportResult> {
  const staff = await sender();
  if (!staff) return DENIED;
  if (!isMailSource(sourceKey))
    return { ok: false, message: "Unknown source." };
  const source = MAIL_SOURCES[sourceKey];
  const found = await selectAll<{ email: string | null; name: string | null }>(
    source.table,
    new URLSearchParams({
      select: "email,name",
      ...source.filter,
      order: "email.asc",
    }),
  );
  if (!found.ok)
    return failure(found.message, `read the ${source.label.toLowerCase()}`);
  const people = found.rows
    .map((row) =>
      cleanImportContact({
        email: row.email,
        name: cleanName(row.name),
        fields: {},
      }),
    )
    .filter((row) => row !== null);
  if (people.length === 0)
    return {
      ok: false,
      message: `The ${source.label.toLowerCase()} has nobody to add.`,
    };
  let added = 0;
  let updated = 0;
  for (const part of chunks(people, IMPORT_CHUNK)) {
    const result = await importContacts(part, [source.tag]);
    if (!result.ok) return result;
    added += result.added;
    updated += result.updated;
  }
  return { ok: true, added, updated, invalid: 0 };
}

/** Adds and removes tags on the picked people. */
export async function tagContacts(
  ids: unknown,
  add: unknown,
  remove: unknown,
): Promise<MailResult> {
  if (!(await sender())) return DENIED;
  const idList = Array.isArray(ids) ? ids.filter(isUuid).slice(0, 1000) : [];
  const adding = cleanMailTags(add);
  const removing = cleanMailTags(remove);
  if (idList.length === 0)
    return { ok: false, message: "Pick some people first." };
  if (adding.length === 0 && removing.length === 0)
    return { ok: false, message: "Pick a tag to add or remove." };
  const saved = await callRpc<number>("mail_tag_contacts", {
    ids: idList,
    add_tags: adding,
    remove_tags: removing,
  });
  if (!saved.ok) return failure(saved.message, "change their tags");
  refresh();
  return { ok: true, message: `Updated ${saved.data ?? 0}.` };
}

/** Renames a tag on everyone who has it. Campaigns keep the tags they were given. */
export async function renameTag(
  from: unknown,
  to: unknown,
): Promise<MailResult> {
  if (!(await sender())) return DENIED;
  const oldTag = cleanMailTag(from);
  const newTag = cleanMailTag(to);
  if (!oldTag || !newTag) return { ok: false, message: "Give the tag a name." };
  if (oldTag === newTag) return { ok: true };
  const saved = await callRpc<number>("mail_rename_tag", {
    old_tag: oldTag,
    new_tag: newTag,
  });
  if (!saved.ok) return failure(saved.message, "rename the tag");
  refresh();
  return { ok: true, message: `Renamed on ${saved.data ?? 0} people.` };
}

/** Removes people from Mail entirely. Their past emails stay in the log. */
export async function deleteContacts(ids: unknown): Promise<MailResult> {
  if (!(await sender())) return DENIED;
  const idList = Array.isArray(ids) ? ids.filter(isUuid).slice(0, 200) : [];
  if (idList.length === 0) return { ok: false, message: "Pick who to remove." };
  const removed = await deleteRows(
    "mail_contacts",
    new URLSearchParams({ id: `in.(${idList.join(",")})` }),
  );
  if (!removed.ok) return failure(removed.message, "remove them");
  refresh();
  return { ok: true, message: `Removed ${removed.count}.` };
}

/* ------------------------------------------------------------ campaigns */

function campaignDetails(input: unknown) {
  const values = fieldsOf(input);
  const name = asText(values.name, 200);
  const subject = asText(values.subject, 400);
  const body =
    typeof values.body === "string"
      ? values.body.replace(/\r\n/g, "\n").trim()
      : "";
  const reason = asText(values.reason, 400);
  if (!name) return { error: "Give the campaign a name." } as const;
  if (name.length > 120)
    return { error: "Keep the name under 120 characters." } as const;
  if (subject.length > 200)
    return { error: "Keep the subject under 200 characters." } as const;
  if (body.length > 10_000)
    return { error: "Keep the email under 10,000 characters." } as const;
  if (reason.length > 300)
    return { error: "Keep the footer line under 300 characters." } as const;
  return {
    name,
    tags: cleanMailTags(values.tags),
    exclude_tags: cleanMailTags(values.excludeTags),
    stream: values.stream === "hackathons" ? "hackathons" : "studio1",
    subject,
    body,
    reason,
  } as const;
}

/** A new draft, filled from a starter (a Buildathon invite, or blank). */
export async function createCampaign(input: unknown): Promise<MailResult> {
  const staff = await sender();
  if (!staff) return DENIED;
  const values = fieldsOf(input);
  const starter = starterFor(values.starter);
  const details = campaignDetails({
    name: values.name,
    tags: values.tags,
    excludeTags: values.excludeTags,
    stream: starter.stream,
    subject: starter.subject,
    body: starter.body,
    reason: starter.reason,
  });
  if ("error" in details) return { ok: false, message: String(details.error) };
  const id = crypto.randomUUID();
  const saved = await insertRow("mail_campaigns", {
    id,
    ...details,
    starter: starter.key,
    created_by: staff.email,
  });
  if (!saved.ok) return failure(saved.message, "make the campaign");
  refresh();
  return { ok: true, id };
}

/** Saves a draft. Once sending starts, nothing about it can change. */
export async function saveCampaign(
  id: unknown,
  input: unknown,
): Promise<MailResult> {
  if (!(await sender())) return DENIED;
  if (!isUuid(id)) return { ok: false, message: "Unknown campaign." };
  const details = campaignDetails(input);
  if ("error" in details) return { ok: false, message: String(details.error) };
  const saved = await updateRows(
    "mail_campaigns",
    new URLSearchParams({ id: `eq.${id}`, status: "eq.draft" }),
    {
      ...details,
      updated_at: new Date().toISOString(),
    },
  );
  if (!saved.ok) return failure(saved.message);
  if (saved.count === 0)
    return {
      ok: false,
      message: "This campaign has started sending, so it can't be changed.",
    };
  refresh();
  return { ok: true, id };
}

export async function deleteCampaign(id: unknown): Promise<MailResult> {
  if (!(await sender())) return DENIED;
  if (!isUuid(id)) return { ok: false, message: "Unknown campaign." };
  const removed = await deleteRows(
    "mail_campaigns",
    new URLSearchParams({ id: `eq.${id}`, status: "eq.draft" }),
  );
  if (!removed.ok) return failure(removed.message, "delete it");
  if (removed.count === 0)
    return { ok: false, message: "Only drafts can be deleted." };
  refresh();
  return { ok: true };
}

export type AudienceResult =
  | {
      ok: true;
      listed: number;
      toSend: number;
      already: number;
      duplicate: number;
      unsubscribed: number;
      blocked: number;
    }
  | { ok: false; message: string };

/**
 * Who a draft would reach with these tags: everyone with any of them, minus
 * the excluded tags, anyone who already got this or an email that counts
 * as it, the unsubscribed, and addresses that bounced or complained.
 */
export async function previewAudience(
  id: unknown,
  tags: unknown,
  excludeTags: unknown,
): Promise<AudienceResult> {
  await requireMail();
  if (!isUuid(id)) return { ok: false, message: "Unknown campaign." };
  const loaded = await loadCampaign(id);
  if (!loaded.ok || !loaded.campaign)
    return { ok: false, message: "Couldn't load the campaign." };
  const plan = await sendPlan({
    ...loaded.campaign,
    tags: cleanMailTags(tags),
    exclude_tags: cleanMailTags(excludeTags),
  });
  if (!plan.ok) return failure(plan.message, "count who it reaches");
  return {
    ok: true,
    listed: plan.listed,
    toSend: plan.pending.length,
    already: plan.already,
    duplicate: plan.duplicate,
    unsubscribed: plan.unsubscribed,
    blocked: plan.blocked,
  };
}

/** Saves the draft as shown, then sends it to the signed-in person only. */
export async function sendCampaignTest(
  id: unknown,
  input: unknown,
): Promise<{ ok: true; to: string } | { ok: false; message: string }> {
  const staff = await sender();
  if (!staff) return DENIED;
  if (!isMailerConfigured())
    return {
      ok: false,
      message: "Sending email isn't set up yet (RESEND_API_KEY).",
    };
  if (!isUuid(id)) return { ok: false, message: "Unknown campaign." };
  const loaded = await loadCampaign(id);
  if (!loaded.ok || !loaded.campaign)
    return { ok: false, message: "Couldn't load the campaign." };
  let campaign = loaded.campaign;
  if (campaign.status === "draft") {
    const saved = await saveCampaign(id, input);
    if (!saved.ok) return saved;
    const reloaded = await loadCampaign(id);
    if (reloaded.ok && reloaded.campaign) campaign = reloaded.campaign;
  }
  return sendTest(staff, campaign);
}

/**
 * One step of sending (lib/internal/mail/send.ts); the page calls it until
 * it says done. `sendAt` (a time up to 30 days ahead) only counts on the
 * first step: every email goes to Resend now, held until then.
 */
export async function sendCampaignStep(
  id: unknown,
  sendAt?: unknown,
): Promise<StepResult> {
  const staff = await sender();
  if (!staff) return DENIED;
  if (!isMailerConfigured())
    return {
      ok: false,
      message: "Sending email isn't set up yet (RESEND_API_KEY).",
    };
  if (!isUuid(id)) return { ok: false, message: "Unknown campaign." };
  const at = parseSendAt(sendAt);
  if (!at.ok) return { ok: false, message: at.message };
  const result = await sendStep(staff, id, at.at);
  refresh();
  return result;
}
