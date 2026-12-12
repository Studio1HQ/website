"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/internal/community/clean";
import { todayKey } from "@/lib/internal/community/schema";
import {
  createInboundLead,
  getAgentSettings,
  getInboundLead,
  moveOrgToInbound,
  queueEvent,
  resolveHeldMail,
  setAgentSetting,
  setFileApproval,
  setLeadFollowUp,
} from "@/lib/internal/inbound/data";
import {
  ASKABLE_KINDS,
  RETRYABLE_KINDS,
} from "@/lib/internal/inbound/lead-page";
import {
  canQueue,
  isEventKind,
  validatePayload,
  validateSetting,
  withAsker,
} from "@/lib/internal/inbound/rules";
import type {
  AgentSettings,
  EventPayload,
  InboundResult,
} from "@/lib/internal/inbound/schema";
import {
  canSeeInbound,
  canSeeMoney,
  canSeeOutreach,
  requireMember,
} from "@/lib/internal/session";

/**
 * Inbound writes. Server actions are public endpoints, so every one checks
 * the session here: people given Inbound (the founders always are; Admin
 * alone isn't enough). Prices and scope (founder answers, file approval,
 * settings) are the founders' only, checked again here and in the data
 * helpers. Nothing here sends anything outside.
 */

const DENIED: InboundResult = {
  ok: false,
  message: "You don't have access to Inbound.",
};
const FOUNDERS_ONLY: InboundResult = {
  ok: false,
  message: "Only the founders can do that.",
};
const UNKNOWN: InboundResult = {
  ok: false,
  message: "That isn't there any more. Reload the page.",
};

/** The signed-in person, if they may use this area; null otherwise. */
async function allowed() {
  const staff = await requireMember();
  return canSeeInbound(staff) ? staff : null;
}

function refresh() {
  // The layout too: the sidebar badge counts mail waiting for a decision.
  revalidatePath("/internal", "layout");
}

function asInput(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * The events the lead page can ask for (a reply is logged by mail, not
 * here), and the ones "Try again" takes: those and a follow-up the daily
 * job queued. One list with the page (lib/internal/inbound/lead-page.ts).
 */
const ASKABLE = ASKABLE_KINDS;
const RETRYABLE = RETRYABLE_KINDS;

/**
 * A failed "Proposal sent" tried again carries the lead's follow-up date as
 * it is now (a person may have changed it since), so trying again never
 * moves the date. A date already past is left out of the payload.
 */
function withCurrentFollowUp(
  payload: EventPayload,
  current: string | null,
): EventPayload {
  const { follow_up_on: _old, ...rest } = payload;
  void _old;
  return current && current >= todayKey()
    ? { ...rest, follow_up_on: current }
    : rest;
}

export async function addLead(values: unknown): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  const input = asInput(values);
  const result = await createInboundLead(
    {
      name: input.name,
      website: input.website,
      source: input.source,
      contactName: input.contactName,
      contactEmail: input.contactEmail,
      message: input.message,
      startAgent: input.startAgent === true,
    },
    staff,
  );
  if (result.ok) refresh();
  return result;
}

/** Asks the agent to do something for a lead (or marks it proposal sent, won, lost). */
export async function askAgent(
  orgId: unknown,
  kind: unknown,
  values: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (typeof orgId !== "string" || !isUuid(orgId)) return UNKNOWN;
  if (!isEventKind(kind) || !ASKABLE.includes(kind))
    return { ok: false, message: "That isn't something you can ask for here." };
  if (kind === "founder_answers" && !canSeeMoney(staff)) return FOUNDERS_ONLY;
  const checked = validatePayload(kind, asInput(values));
  if (!checked.ok) return checked;
  const result = await queueEvent(
    orgId.toLowerCase(),
    kind,
    withAsker(kind, checked.payload, canSeeMoney(staff)),
    staff.email,
  );
  if (result.ok) refresh();
  return result;
}

/** Queues a failed event's kind again, with what it was given. */
export async function retryEvent(
  orgId: unknown,
  eventId: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (
    typeof orgId !== "string" ||
    !isUuid(orgId) ||
    typeof eventId !== "string" ||
    !isUuid(eventId)
  )
    return UNKNOWN;
  const lead = await getInboundLead(orgId.toLowerCase());
  if (lead === "error")
    return {
      ok: false,
      message: "Couldn't load that lead. Try again in a minute.",
    };
  if (!lead) return UNKNOWN;
  const event = lead.events.find((item) => item.id === eventId.toLowerCase());
  if (!event) return UNKNOWN;
  if (event.status !== "failed")
    return { ok: false, message: "Only a failed run can be tried again." };
  if (!RETRYABLE.includes(event.kind))
    return { ok: false, message: "That can't be tried again here." };
  if (event.kind === "founder_answers" && !canSeeMoney(staff))
    return FOUNDERS_ONLY;
  if (!canQueue(lead.org.stage, event.kind))
    return {
      ok: false,
      message: "The agent can't be asked that at this stage.",
    };
  const payload =
    event.kind === "proposal_sent"
      ? withCurrentFollowUp(event.payload, lead.org.follow_up_on)
      : event.payload;
  const result = await queueEvent(
    lead.org.id,
    event.kind,
    withAsker(event.kind, payload, canSeeMoney(staff)),
    staff.email,
  );
  if (result.ok) refresh();
  return result;
}

/** Sets, changes or clears (empty) the follow-up date of a lead at Proposal. */
export async function setFollowUp(
  orgId: unknown,
  day: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (typeof orgId !== "string" || !isUuid(orgId)) return UNKNOWN;
  if (day !== null && day !== "" && typeof day !== "string")
    return { ok: false, message: "The follow-up date isn't a date." };
  const result = await setLeadFollowUp(orgId.toLowerCase(), day, staff);
  if (result.ok) refresh();
  return result;
}

/**
 * Moves an Outreach company into Inbound (the button on its Outreach page,
 * for a booking that matched it by domain only). Needs both areas.
 */
export async function moveToInbound(orgId: unknown): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff || !canSeeOutreach(staff)) return DENIED;
  if (typeof orgId !== "string" || !isUuid(orgId)) return UNKNOWN;
  const result = await moveOrgToInbound(orgId.toLowerCase(), staff);
  // refresh() covers the whole dashboard, Outreach's page too.
  if (result.ok) refresh();
  return result;
}

export async function resolveMail(
  id: unknown,
  decision: unknown,
  company?: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (typeof id !== "string" || !isUuid(id)) return UNKNOWN;
  if (decision !== "lead" && decision !== "not_lead")
    return { ok: false, message: "Choose lead or not a lead." };
  // The company the person named in the Lead form; checked by resolveHeldMail.
  const named =
    decision === "lead" && company && typeof company === "object"
      ? {
          name: (company as Record<string, unknown>).name,
          website: (company as Record<string, unknown>).website,
        }
      : undefined;
  const result = await resolveHeldMail(
    id.toLowerCase(),
    decision,
    staff,
    named,
  );
  if (result.ok) refresh();
  return result;
}

export async function approveFile(
  fileId: unknown,
  approved: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (!canSeeMoney(staff)) return FOUNDERS_ONLY;
  if (typeof fileId !== "string" || !isUuid(fileId)) return UNKNOWN;
  const result = await setFileApproval(
    fileId.toLowerCase(),
    approved === true,
    staff,
  );
  if (result.ok) refresh();
  return result;
}

/** Saves the settings that changed, and only those. Founders only. */
export async function saveSettings(values: unknown): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (!canSeeMoney(staff)) return FOUNDERS_ONLY;
  const input = asInput(values);
  const current = await getAgentSettings();
  const sorter = { apply: input.sorterApply === true };
  const autoStart = {
    booking: input.startOnBooking === true,
    mail: input.startOnMail === true,
    outreach_move: input.moveFromOutreach === true,
  };
  const rules = (Array.isArray(input.rules) ? input.rules : [])
    .filter((rule): rule is string => typeof rule === "string")
    .map((rule) => rule.trim())
    .filter(Boolean);
  const caps = asInput(input.caps) as Partial<AgentSettings["caps"]>;
  // Check the limits before saving anything, so a bad number saves nothing.
  if (input.caps !== undefined) {
    const checked = validateSetting("caps", {
      events_per_lead_per_day: caps.events_per_lead_per_day,
      usd_per_lead: caps.usd_per_lead ?? null,
      usd_per_month: caps.usd_per_month ?? null,
    });
    if (!checked.ok) return checked;
  }
  let changed = 0;
  if (sorter.apply !== current.sorter.apply) {
    const result = await setAgentSetting("sorter", sorter, staff);
    if (!result.ok) return result;
    changed += 1;
  }
  if (
    autoStart.booking !== current.auto_start.booking ||
    autoStart.mail !== current.auto_start.mail ||
    autoStart.outreach_move !== current.auto_start.outreach_move
  ) {
    const result = await setAgentSetting("auto_start", autoStart, staff);
    if (!result.ok) return result;
    changed += 1;
  }
  if (JSON.stringify(rules) !== JSON.stringify(current.house_rules.rules)) {
    const result = await setAgentSetting("house_rules", { rules }, staff);
    if (!result.ok) return result;
    changed += 1;
  }
  // Older pages send no caps: those leave the limits as they are.
  if (
    input.caps !== undefined &&
    (caps.events_per_lead_per_day !== current.caps.events_per_lead_per_day ||
      (caps.usd_per_lead ?? null) !== current.caps.usd_per_lead ||
      (caps.usd_per_month ?? null) !== current.caps.usd_per_month)
  ) {
    const result = await setAgentSetting(
      "caps",
      {
        events_per_lead_per_day: caps.events_per_lead_per_day,
        usd_per_lead: caps.usd_per_lead ?? null,
        usd_per_month: caps.usd_per_month ?? null,
      },
      staff,
    );
    if (!result.ok) return result;
    changed += 1;
  }
  if (changed) refresh();
  return { ok: true, message: changed ? "Saved" : "Nothing was changed" };
}

/**
 * Saves the watch rules and the good-fit words, only what changed, after
 * checking both. Founders only. values: { watch: { enabled, per_day,
 * every_days }, fitText }.
 */
export async function saveProspectSettings(
  values: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (!canSeeMoney(staff)) return FOUNDERS_ONLY;
  const input = asInput(values);
  const watch = validateSetting("watch", asInput(input.watch));
  if (!watch.ok) return watch;
  const fit = validateSetting("fit_profile", {
    text: typeof input.fitText === "string" ? input.fitText : "",
  });
  if (!fit.ok) return fit;
  const current = await getAgentSettings();
  let changed = 0;
  if (JSON.stringify(watch.value) !== JSON.stringify(current.watch)) {
    const result = await setAgentSetting("watch", watch.value, staff);
    if (!result.ok) return result;
    changed += 1;
  }
  if (JSON.stringify(fit.value) !== JSON.stringify(current.fit_profile)) {
    const result = await setAgentSetting("fit_profile", fit.value, staff);
    if (!result.ok) return result;
    changed += 1;
  }
  if (changed) refresh();
  return { ok: true, message: changed ? "Saved" : "Nothing was changed" };
}

/**
 * Saves what the founders change about the search router: the order of
 * providers for a tool, a monthly limit per provider, providers switched
 * off. Cleaned on the server (unknown names dropped, limits checked); the
 * server's own file decides everything left out. Keys and addresses are
 * never here. Founders only.
 */
export async function saveSearchSettings(
  values: unknown,
): Promise<InboundResult> {
  const staff = await allowed();
  if (!staff) return DENIED;
  if (!canSeeMoney(staff)) return FOUNDERS_ONLY;
  const checked = validateSetting("search", asInput(values));
  if (!checked.ok) return checked;
  const current = await getAgentSettings();
  if (JSON.stringify(checked.value) === JSON.stringify(current.search))
    return { ok: true, message: "Nothing was changed" };
  const result = await setAgentSetting("search", checked.value, staff);
  if (!result.ok) return result;
  refresh();
  return { ok: true, message: "Saved" };
}
