"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireCommunity } from "@/lib/internal/session";
import { listPeople } from "@/lib/internal/team/people";
import { notify } from "@/lib/internal/notifications/data";
import { OWNERS } from "@/lib/internal/roles";
import { displayName, formatMoney } from "@/lib/internal/team/shared";
import { markHackathonNoShows } from "@/lib/internal/data";
import { cleanField, isUuid } from "@/lib/internal/community/clean";
import { phaseOf } from "@/lib/internal/community/stats";
import {
  billUpload,
  startBillUpload,
  uploadedBill,
  type BillFile,
} from "@/lib/internal/community/bills";
import {
  MAX_CSV_BYTES,
  byteLength,
  guestsFromCsv,
} from "@/lib/internal/community/csv";
import {
  createRecord,
  deleteRecord,
  getRecord,
  importGuests,
  markNoShows,
  saveMetrics,
  touchFollowUp,
  updateRecord,
} from "@/lib/internal/community/data";
import {
  ENTITIES,
  channelKey,
  isDateKey,
  isEntityKey,
  quickField,
  todayKey,
  type ActionResult,
  type CommunityEvent,
  type Task,
} from "@/lib/internal/community/schema";
import {
  payRequest as payRequestRow,
  recordPayment as recordPaymentRow,
  rejectRequest as rejectRequestRow,
  removeRepayment as removeRepaymentRow,
  saveMonthBudget,
} from "@/lib/internal/community/repayments-sync";
import { isRepaymentMethod, paise } from "@/lib/internal/community/repayments";
import {
  canActOnTask,
  writesMoney,
} from "@/lib/internal/community/visibility";

/**
 * Community area writes. Server actions are public endpoints, so each one
 * checks the session: managers (and admins) change anything; interns (the
 * viewer access) can only move their own tasks along. Every other write,
 * money included (budgets, asks, sponsorships, expenses), is manager-only.
 */

const DENIED: ActionResult = {
  ok: false,
  message: "You can read the community pages but not change them.",
};

function refresh() {
  revalidatePath("/internal/community", "layout");
}

async function manager() {
  const staff = await requireCommunity();
  return staff.community === "manager" ? staff : null;
}

function asInput(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * The first step of adding a cost's bill: a one-off link the browser PUTs
 * the file to (bills.ts). `ext` is pdf, png, jpg or webp.
 */
export async function startBill(
  ext: unknown,
): Promise<{ ok: true; id: string; url: string } | { ok: false; message: string }> {
  const staff = await manager();
  if (!staff) return { ok: false, message: "You can read the community pages but not change them." };
  return startBillUpload(staff.email, ext);
}

/**
 * Who can be picked as having paid a cost: the active People list, by
 * name. Managers only (they're the ones who can save a cost).
 */
export async function payerChoices(): Promise<{ value: string; label: string }[]> {
  const staff = await manager();
  if (!staff) return [];
  const people = await listPeople({ activeOnly: true });
  if (!people.ok) return [];
  return people.people
    .map((person) => ({ value: person.email, label: displayName(person) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Adds a record (no id) or changes one. A cost may come with `bill_upload`
 * ({ id, ext, name } from startBill): the file is checked before the cost
 * points at it.
 */
export async function saveRecord(
  entity: unknown,
  id: unknown,
  values: unknown,
): Promise<ActionResult> {
  if (!isEntityKey(entity))
    return { ok: false, message: "Unknown record type." };
  const staff = await manager();
  if (!staff) return DENIED;
  const { bill_upload: upload, ...input } = asInput(values);
  let bill: BillFile | undefined;
  if (entity === "expense" && upload !== undefined && upload !== null) {
    const given = billUpload(upload);
    if (!given) return { ok: false, message: "Add the bill again." };
    const checked = await uploadedBill(staff.email, given);
    if (!checked.ok) return checked;
    bill = checked.file;
  }
  const result =
    typeof id === "string" && id
      ? await updateRecord(entity, id, input, staff.email, bill)
      : await createRecord(entity, input, staff.email, bill);
  if (result.ok) {
    refresh();
    const noun = ENTITIES[entity].noun;
    return {
      ...result,
      message: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} ${id ? "saved" : "added"}`,
    };
  }
  return result;
}

const cleanText = (value: unknown, max: number) =>
  typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The payment form's fields, checked; or why they can't be saved. */
function paymentFields(input: Record<string, unknown>, request: boolean) {
  const amount =
    typeof input.amount === "number" ? input.amount : Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000)
    return { ok: false as const, message: "Enter the amount." };
  const method = request ? "bank" : input.method;
  if (!isRepaymentMethod(method))
    return { ok: false as const, message: "Pick how it's paid." };
  const viaPayroll = !request && method === "payroll";
  const paidOn = !request && !viaPayroll ? input.paid_on : null;
  if (paidOn !== null && (!isDateKey(paidOn) || paidOn > todayKey()))
    return {
      ok: false as const,
      message: "Pick the day it was paid (not in the future).",
    };
  const payrollMonth = viaPayroll ? input.payroll_month : null;
  if (
    viaPayroll &&
    (typeof payrollMonth !== "string" || !MONTH.test(payrollMonth))
  )
    return { ok: false as const, message: "Pick the payslip month." };
  const reference = cleanText(input.reference, 120);
  if (!request && !viaPayroll && method !== "cash" && !reference)
    return {
      ok: false as const,
      message:
        "Add the transaction reference (UTR or UPI id) so it can be traced.",
    };
  return {
    ok: true as const,
    amount: paise(amount),
    method,
    paidOn: paidOn as string | null,
    payrollMonth: payrollMonth as string | null,
    reference,
  };
}

/**
 * Logs a payment to someone for community spend: money given upfront
 * (an advance) or paid back for costs they paid. `request` logs an ask to
 * decide later; otherwise it's paid now, or scheduled into a payroll month.
 * Managers only.
 */
export async function recordRepayment(values: unknown): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  const input = asInput(values);
  const request = input.request === true;
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@"))
    return { ok: false, message: "Pick who it's for." };
  const fields = paymentFields(input, request);
  if (!fields.ok) return fields;
  const kind = input.kind === "advance" ? "advance" : "repayment";
  const eventId =
    typeof input.event_id === "string" && isUuid(input.event_id)
      ? input.event_id
      : null;
  const forMonth =
    typeof input.for_month === "string" && MONTH.test(input.for_month)
      ? input.for_month
      : null;
  const purpose = cleanText(input.purpose, 160);
  if (kind === "advance" && !purpose)
    return { ok: false, message: "Say what the upfront money is for." };
  const tags = Array.isArray(input.tags)
    ? [
        ...new Set(
          input.tags
            .map((tag) => cleanText(tag, 40).toLowerCase())
            .filter(Boolean),
        ),
      ].slice(0, 12)
    : [];
  const result = await recordPaymentRow({
    email,
    amount: fields.amount,
    kind,
    request,
    paidOn: fields.paidOn,
    method: fields.method,
    payrollMonth: fields.payrollMonth,
    reference: fields.reference,
    notes: cleanText(input.notes, 500),
    eventId,
    forMonth,
    purpose,
    tags,
    by: staff.email,
  });
  if (!result.ok) return result;
  // Someone has to say yes to this: the founders hear about it in the bell
  // (whoever logged it is left out).
  if (request) {
    const name = staff.person ? displayName(staff.person) : staff.email.split("@")[0];
    after(() =>
      notify(OWNERS, staff.email, {
        kind: "other",
        title: `${name} asked for ${formatMoney(fields.amount)}${kind === "advance" ? " upfront" : ""}`,
        body: purpose || "Community budget",
        href: "/community/budget",
      }),
    );
  }
  refresh();
  revalidatePath("/internal/money", "layout");
  return result;
}

/** Pays a requested payment now, or puts it into a payroll month. Managers only. */
export async function payPaymentRequest(
  id: unknown,
  values: unknown,
): Promise<ActionResult> {
  if (typeof id !== "string" || !isUuid(id))
    return { ok: false, message: "Unknown request." };
  const staff = await manager();
  if (!staff) return DENIED;
  const fields = paymentFields(asInput(values), false);
  if (!fields.ok) return fields;
  const result = await payRequestRow(id, { ...fields, by: staff.email });
  if (!result.ok) return result;
  refresh();
  revalidatePath("/internal/money", "layout");
  return result;
}

/** Turns down a requested payment. Managers only. */
export async function rejectPaymentRequest(id: unknown): Promise<ActionResult> {
  if (typeof id !== "string" || !isUuid(id))
    return { ok: false, message: "Unknown request." };
  const staff = await manager();
  if (!staff) return DENIED;
  const result = await rejectRequestRow(id, staff.email);
  if (!result.ok) return result;
  refresh();
  return { ok: true, message: "Request turned down" };
}

/** Deletes a payment logged by mistake; the costs it covered are owed again. Managers only. */
export async function deleteRepayment(id: unknown): Promise<ActionResult> {
  if (typeof id !== "string" || !isUuid(id))
    return { ok: false, message: "Unknown payment." };
  const staff = await manager();
  if (!staff) return DENIED;
  const result = await removeRepaymentRow(id);
  if (!result.ok) return result;
  console.info(`[community] ${staff.email} deleted payment ${id}`);
  refresh();
  revalidatePath("/internal/money", "layout");
  return { ok: true, message: "Payment deleted" };
}

/** Sets a month's community budget ("2026-12"); a blank amount clears it. Managers only. */
export async function setMonthBudget(
  month: unknown,
  amount: unknown,
): Promise<ActionResult> {
  if (typeof month !== "string" || !MONTH.test(month))
    return { ok: false, message: "Unknown month." };
  const staff = await manager();
  if (!staff) return DENIED;
  const value = amount === null || amount === "" ? null : Number(amount);
  if (
    value !== null &&
    (!Number.isFinite(value) || value < 0 || value > 100_000_000)
  )
    return { ok: false, message: "Enter the month's budget in rupees." };
  const result = await saveMonthBudget(month, value, staff.email);
  if (!result.ok) return result;
  refresh();
  return { ok: true, message: "Budget saved" };
}

/**
 * Adds an event's costs in one go, from the rows the CSV import read and
 * the manager checked. Each row is saved like a cost added by hand; the
 * ones that fail come back with why. Managers only.
 */
export async function importCosts(
  eventId: unknown,
  rows: unknown,
): Promise<ActionResult & { failed?: { row: number; message: string }[] }> {
  if (typeof eventId !== "string" || !isUuid(eventId))
    return { ok: false, message: "Unknown event." };
  if (!Array.isArray(rows) || !rows.length)
    return { ok: false, message: "No costs to add." };
  if (rows.length > 300)
    return { ok: false, message: "Up to 300 costs at a time." };
  const staff = await manager();
  if (!staff) return DENIED;
  const failed: { row: number; message: string }[] = [];
  let added = 0;
  for (const [index, row] of rows.entries()) {
    const input = asInput(row);
    const result = await createRecord(
      "expense",
      { ...input, event_id: eventId },
      staff.email,
    );
    if (result.ok) added += 1;
    else
      failed.push({
        row: index + 1,
        message: result.message ?? "Couldn't save.",
      });
  }
  if (added) refresh();
  return added
    ? {
        ok: true,
        message: failed.length
          ? `Added ${added} of ${rows.length} costs. ${failed.length} need fixing.`
          : `Added ${added} ${added === 1 ? "cost" : "costs"}`,
        failed,
      }
    : {
        ok: false,
        message: failed[0]?.message ?? "Couldn't add the costs.",
        failed,
      };
}

export async function removeRecord(
  entity: unknown,
  id: unknown,
): Promise<ActionResult> {
  if (!isEntityKey(entity) || typeof id !== "string")
    return { ok: false, message: "Unknown record." };
  const staff = await manager();
  if (!staff) return DENIED;
  const result = await deleteRecord(entity, id);
  if (result.ok) refresh();
  return result.ok ? { ok: true, message: "Deleted" } : result;
}

/**
 * The quick menus: an event's status, a sponsor's stage, a task's column…
 * Viewers may move tasks they own.
 */
export async function setQuickField(
  entity: unknown,
  id: unknown,
  value: unknown,
): Promise<ActionResult> {
  if (!isEntityKey(entity) || typeof id !== "string" || !isUuid(id))
    return { ok: false, message: "Unknown record." };
  const quick = quickField(entity);
  if (!quick) return { ok: false, message: "That can't be changed here." };
  const staff = await requireCommunity();
  if (staff.community !== "manager") {
    // An intern: nothing but their own tasks, and nothing that is money.
    if (entity !== "task" || writesMoney(entity, { [quick.key]: value }))
      return DENIED;
    const task = await getRecord<Task>("task", id, staff.community);
    if (!task || !canActOnTask(task, staff))
      return { ok: false, message: "You can only move your own tasks." };
  }
  const result = await updateRecord(
    entity,
    id,
    { [quick.key]: value },
    staff.email,
  );
  if (result.ok) refresh();
  return result.ok
    ? {
        ok: true,
        message: quick.options.find((option) => option.value === value)?.label,
      }
    : result;
}

/** Imports a guest list from CSV text (a Luma, Meetup or Forms export). */
export async function importGuestList(
  eventId: unknown,
  csv: unknown,
): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (typeof eventId !== "string" || !isUuid(eventId))
    return { ok: false, message: "Unknown event." };
  if (typeof csv !== "string" || !csv.trim())
    return { ok: false, message: "Pick a CSV file or paste the list first." };
  // Bytes, not characters: names in other scripts take more than one.
  if (byteLength(csv) > MAX_CSV_BYTES)
    return {
      ok: false,
      message: "That file is too big. Split it into smaller ones.",
    };
  const parsed = guestsFromCsv(csv);
  if (!parsed.ok) return parsed;
  if (!parsed.guests.length)
    return {
      ok: false,
      message: "No rows with an email address in that file.",
    };
  const result = await importGuests(eventId, parsed.guests, staff.email);
  if (!result.ok) return result;
  refresh();
  const parts = [`${result.added} added`, `${result.updated} updated`];
  if (parsed.skipped) parts.push(`${parsed.skipped} skipped without an email`);
  return {
    ok: true,
    message: `Guest list imported: ${parts.join(", ")}`,
    warning: parsed.unreadCheckIns
      ? `${parsed.unreadCheckIns} check-in ${parsed.unreadCheckIns === 1 ? "value" : "values"} couldn't be read, so those guests were left as not checked in. Use yes/no or a date like 2026-11-13 18:30.`
      : undefined,
  };
}

/**
 * Logs a note, email, call or meeting on a sponsor, partner or event. For
 * sponsors and partners it also stamps the last contact (for anything but a
 * plain note) and can set the next follow-up date.
 */
export async function logActivity(
  values: unknown,
  followUpOn: unknown,
): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  const input: Record<string, unknown> = {
    happened_on: todayKey(),
    ...asInput(values),
  };
  const result = await createRecord("activity", input, staff.email);
  if (!result.ok) return result;
  const followUp =
    typeof followUpOn === "string" && isDateKey(followUpOn)
      ? followUpOn
      : undefined;
  const day =
    typeof input.happened_on === "string" && isDateKey(input.happened_on)
      ? input.happened_on
      : todayKey();
  const contacted = input.kind && input.kind !== "note" ? day : null;
  // The entry is saved by now. If the dates on the sponsor or partner
  // don't save, say so rather than claim the follow-up is set.
  let missed = false;
  for (const entity of ["sponsor", "partner"] as const) {
    const parentId = input[`${entity}_id`];
    if (
      typeof parentId === "string" &&
      isUuid(parentId) &&
      (followUp !== undefined || contacted)
    ) {
      const touched = await touchFollowUp(
        entity,
        parentId,
        { followUpOn: followUp, contactedOn: contacted },
        staff.email,
      );
      if (!touched.ok) missed = true;
    }
  }
  refresh();
  if (missed) {
    return {
      ok: true,
      message: "Logged",
      warning:
        followUp !== undefined
          ? "Logged, but the follow-up date didn't save. Set it again from Edit."
          : "Logged, but the last-contact date didn't save.",
    };
  }
  return { ok: true, message: followUp ? "Logged, follow-up set" : "Logged" };
}

/** Clears a sponsor's or partner's follow-up date ("Done"). */
export async function clearFollowUp(
  entity: unknown,
  id: unknown,
): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (
    (entity !== "sponsor" && entity !== "partner") ||
    typeof id !== "string" ||
    !isUuid(id)
  ) {
    return { ok: false, message: "Unknown record." };
  }
  const result = await touchFollowUp(
    entity,
    id,
    { followUpOn: null },
    staff.email,
  );
  if (!result.ok) return result;
  refresh();
  return { ok: true, message: "Follow-up cleared" };
}

/** Growth numbers for a date: [{ channel: "discord", value: "1520" }, …]. */
export async function logGrowth(
  day: unknown,
  entries: unknown,
): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (typeof day !== "string" || !isDateKey(day))
    return { ok: false, message: "Pick a valid date." };
  if (day > todayKey())
    return { ok: false, message: "Numbers can't be from the future." };
  const list = Array.isArray(entries) ? entries.slice(0, 30) : [];
  // One number per channel: "X" and "Twitter" are the same one, and the
  // later row wins.
  const byChannel = new Map<string, number>();
  const intField = ENTITIES.metric.fields.find(
    (field) => field.key === "value",
  )!;
  for (const entry of list) {
    const item = asInput(entry);
    // A blank number means "skip this channel"; a number for a channel
    // we can't name is a mistake to fix, not something to drop quietly.
    if (item.value === "" || item.value === undefined || item.value === null)
      continue;
    const channel = channelKey(item.channel);
    if (!channel)
      return {
        ok: false,
        message: `"${String(item.channel ?? "").slice(0, 40)}" can't be a channel name. Use letters and numbers, like Discord or LinkedIn.`,
      };
    const value = cleanField(intField, item.value);
    if (!value.ok || value.value === null)
      return {
        ok: false,
        message: `The number for ${String(item.channel)} needs to be a whole number.`,
      };
    byChannel.set(channel, value.value as number);
  }
  const values = [...byChannel].map(([channel, value]) => ({ channel, value }));
  if (!values.length)
    return { ok: false, message: "Type at least one number." };
  const result = await saveMetrics(day, values, staff.email);
  if (result.ok) refresh();
  return result.ok
    ? {
        ok: true,
        message: `Saved ${values.length} ${values.length === 1 ? "number" : "numbers"}`,
      }
    : result;
}

/** After an event: marks everyone not checked in as a no-show. */
export async function markRestNoShow(eventId: unknown): Promise<ActionResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (typeof eventId !== "string")
    return { ok: false, message: "Unknown event." };
  // Only once it's over (the page only offers it then): this can't be
  // undone, and before the event it would mark everyone who registered.
  const event = await getRecord<CommunityEvent>("event", eventId, staff.community);
  if (!event) return { ok: false, message: "Unknown event." };
  if (phaseOf(event) !== "past")
    return { ok: false, message: "You can mark no-shows once the event is over." };
  const result = await markNoShows(eventId, staff.email);
  if (!result.ok) return result;
  // A hackathon event's site registrations are on its door list too.
  let fromSite = 0;
  if (event?.hackathon_slug) {
    const site = await markHackathonNoShows(event.hackathon_slug);
    if (!site.ok) {
      refresh();
      return { ok: false, message: `${result.count ?? 0} guests marked as no-show, but the site registrations weren't. ${site.message}` };
    }
    fromSite = site.count;
    revalidatePath("/internal", "layout");
  }
  refresh();
  return { ok: true, message: `${(result.count ?? 0) + fromSite} marked as no-show` };
}
