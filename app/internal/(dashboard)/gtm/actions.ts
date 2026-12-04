"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/internal/community/clean";
import {
  decideDraft as saveDecision,
  draftsChanged,
} from "@/lib/internal/gtm/drafts";
import type { DraftResult } from "@/lib/internal/gtm/drafts-shared";
import { canSeeMoney, requireMember } from "@/lib/internal/session";

/**
 * GTM writes: a founder approves, edits, drops or brings back a draft the
 * agent wrote. Server actions are public endpoints, so each one checks the
 * session here, and the data helper checks again that it is a founder.
 * Nothing here sends anything outside: an approved draft is copied or
 * opened in the founder's own mail by the founder.
 */

const FOUNDERS_ONLY: DraftResult = {
  ok: false,
  message: "Only the founders can do that.",
};
const UNKNOWN: DraftResult = {
  ok: false,
  message: "That draft isn't there any more. Reload the page.",
};

/** The signed-in founder; null for anyone else. */
async function founder() {
  const staff = await requireMember();
  return canSeeMoney(staff) ? staff : null;
}

function refresh() {
  // The layout too: the sidebar's Approvals badge counts drafts waiting.
  draftsChanged();
  revalidatePath("/internal", "layout");
}

/** Approve, drop, or bring back a draft. */
export async function decideDraft(
  id: unknown,
  action: unknown,
): Promise<DraftResult> {
  const staff = await founder();
  if (!staff) return FOUNDERS_ONLY;
  if (typeof id !== "string" || !isUuid(id)) return UNKNOWN;
  if (action !== "approve" && action !== "drop" && action !== "restore")
    return {
      ok: false,
      message: "That isn't something you can do to a draft.",
    };
  const result = await saveDecision(id.toLowerCase(), action, staff);
  if (result.ok) refresh();
  return result;
}

/** Save a founder's own wording of a waiting draft; the agent's words are kept. */
export async function editDraft(
  id: unknown,
  subject: unknown,
  body: unknown,
): Promise<DraftResult> {
  const staff = await founder();
  if (!staff) return FOUNDERS_ONLY;
  if (typeof id !== "string" || !isUuid(id)) return UNKNOWN;
  const result = await saveDecision(id.toLowerCase(), "edit", staff, {
    subject,
    body,
  });
  if (result.ok) refresh();
  return result;
}
