"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/internal/session";
import { addItem, changeItem, loadBoard, moveItem, removeItem } from "@/lib/internal/founders/board";
import { cleanItem, isStage, positionAtEnd } from "@/lib/internal/founders/shared";
import { isUuid, type TeamResult } from "@/lib/internal/team/shared";

/*
 * The founders' board changes. Founders only; server actions are public
 * endpoints, so every input is checked again here.
 */

function done(result: TeamResult) {
  if (result.ok) revalidatePath("/internal/founders");
  return result;
}

/** Adds an item (id null) or changes one. */
export async function saveFounderItem(id: unknown, input: unknown): Promise<TeamResult> {
  const staff = await requireOwner();
  const clean = cleanItem(input);
  if (!clean.ok) return clean;
  if (id === null) {
    const board = await loadBoard();
    const position = board.ok ? positionAtEnd(board.items, clean.item.stage) : Date.now();
    return done(await addItem(clean.item, position, staff.email));
  }
  if (typeof id !== "string" || !isUuid(id)) return { ok: false, message: "Unknown item." };
  return done(await changeItem(id, clean.item, staff.email));
}

/** Moves an item to another column (dragged, or from its menu). */
export async function moveFounderItem(id: unknown, stage: unknown, position: unknown): Promise<TeamResult> {
  const staff = await requireOwner();
  if (typeof id !== "string" || !isUuid(id)) return { ok: false, message: "Unknown item." };
  if (!isStage(stage)) return { ok: false, message: "Unknown column." };
  const place = typeof position === "number" && Number.isFinite(position) ? position : Date.now();
  return done(await moveItem(id, stage, place, staff.email));
}

export async function deleteFounderItem(id: unknown): Promise<TeamResult> {
  await requireOwner();
  if (typeof id !== "string" || !isUuid(id)) return { ok: false, message: "Unknown item." };
  return done(await removeItem(id));
}
