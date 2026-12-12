"use server";

import { revalidatePath } from "next/cache";
import { requireCommunity } from "@/lib/internal/session";
import { insertRow, updateRows } from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/community/data";
import { isUuid } from "@/lib/internal/community/clean";
import {
  REFERRAL_MIGRATION_HINT,
  campaignOf,
  cleanCode,
  referralLink,
} from "@/lib/internal/community/referrals";
import { findReferralByCode } from "@/lib/internal/community/referrals-data";

/**
 * Referral link writes. Server actions are public endpoints, so each one
 * checks the session: community managers (and admins) only. Viewers (the
 * intern) read the page and change nothing.
 */

const DENIED = {
  ok: false as const,
  message: "You can read the community pages but not change them.",
};

export type ReferralResult =
  | {
      ok: true;
      message?: string;
      link?: { partner_name: string; code: string; url: string };
    }
  | { ok: false; message: string };

async function manager() {
  const staff = await requireCommunity();
  return staff.community === "manager" ? staff : null;
}

function refresh() {
  revalidatePath("/internal/community/referrals");
}

const asText = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The partner name, contact and notes, checked against the table's limits. */
function details(input: unknown) {
  const values =
    input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const partner_name = asText(values.partner_name);
  const contact = asText(values.contact);
  const notes = asText(values.notes);
  if (!partner_name) return { error: "Add the partner's name." } as const;
  if (partner_name.length > 120)
    return { error: "Keep the partner's name under 120 characters." } as const;
  if (contact.length > 160)
    return { error: "Keep the contact under 160 characters." } as const;
  if (notes.length > 300)
    return { error: "Keep the notes under 300 characters." } as const;
  return { partner_name, contact, notes, code: values.code } as const;
}

function failure(message: string): ReferralResult {
  if (isMissingTable(message)) return { ok: false, message: REFERRAL_MIGRATION_HINT };
  console.error(`[referrals] write failed: ${message}`);
  return { ok: false, message: "Couldn't save that. Try again in a moment." };
}

export async function createReferralLink(
  campaignKey: unknown,
  input: unknown,
): Promise<ReferralResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  const campaign = typeof campaignKey === "string" ? campaignOf(campaignKey) : null;
  if (!campaign) return { ok: false, message: "Unknown campaign." };
  const given = details(input);
  if ("error" in given) return { ok: false, message: String(given.error) };
  const code = cleanCode(given.code);
  if (!code)
    return {
      ok: false,
      message: "The code needs 2 to 40 lowercase letters, numbers or hyphens.",
    };
  const now = new Date().toISOString();
  const result = await insertRow("community_referral_links", {
    campaign: campaign.key,
    partner_name: given.partner_name,
    code,
    contact: given.contact,
    notes: given.notes,
    created_by: staff.email,
    updated_by: staff.email,
    updated_at: now,
  });
  if (!result.ok) {
    if (result.duplicate) {
      const owner = await findReferralByCode(campaign.key, code);
      return {
        ok: false,
        message: owner
          ? `The code "${code}" already belongs to ${owner.partner_name}${owner.archived_at ? " (archived)" : ""}. Pick another.`
          : `The code "${code}" is already taken. Pick another.`,
      };
    }
    return failure(result.message);
  }
  console.info(
    `[referrals] ${staff.email} made ${campaign.key} link "${code}" for ${given.partner_name}`,
  );
  refresh();
  return {
    ok: true,
    message: "Referral link made",
    link: {
      partner_name: given.partner_name,
      code,
      url: referralLink(campaign, code),
    },
  };
}

/** Changes the partner's name, contact and notes. The code never changes: it's already been handed out. */
export async function updateReferralLink(
  id: unknown,
  input: unknown,
): Promise<ReferralResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (!isUuid(id)) return { ok: false, message: "That link wasn't found." };
  const given = details(input);
  if ("error" in given) return { ok: false, message: String(given.error) };
  const result = await updateRows(
    "community_referral_links",
    new URLSearchParams({ id: `eq.${id}` }),
    {
      partner_name: given.partner_name,
      contact: given.contact,
      notes: given.notes,
      updated_by: staff.email,
      updated_at: new Date().toISOString(),
    },
  );
  if (!result.ok) return failure(result.message);
  if (result.count === 0) return { ok: false, message: "That link wasn't found." };
  console.info(`[referrals] ${staff.email} edited link ${id}`);
  refresh();
  return { ok: true, message: "Saved" };
}

export async function setReferralLinkArchived(
  id: unknown,
  archived: unknown,
): Promise<ReferralResult> {
  const staff = await manager();
  if (!staff) return DENIED;
  if (!isUuid(id)) return { ok: false, message: "That link wasn't found." };
  const now = new Date().toISOString();
  const result = await updateRows(
    "community_referral_links",
    new URLSearchParams({ id: `eq.${id}` }),
    {
      archived_at: archived === true ? now : null,
      updated_by: staff.email,
      updated_at: now,
    },
  );
  if (!result.ok) return failure(result.message);
  if (result.count === 0) return { ok: false, message: "That link wasn't found." };
  console.info(
    `[referrals] ${staff.email} ${archived === true ? "archived" : "restored"} link ${id}`,
  );
  refresh();
  return { ok: true, message: archived === true ? "Archived" : "Restored" };
}
