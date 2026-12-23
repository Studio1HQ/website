/**
 * The founders' board: things for later, to keep in mind and talk over.
 * Pure rules and types, safe for client components; board.ts reads and
 * writes. Only the founders reach it (requireOwner).
 */

export const FOUNDERS_MIGRATION_HINT =
  "The founders' board needs supabase/migrations/20261218120000_founders_board.sql run in Supabase first.";

export const STAGES = [
  { value: "later", label: "Someday", hint: "Ideas to keep in mind" },
  { value: "discuss", label: "To discuss", hint: "Bring up next time we talk" },
  { value: "next", label: "Up next", hint: "Agreed, starting soon" },
  { value: "done", label: "Decided", hint: "Done or settled" },
] as const;

export type Stage = (typeof STAGES)[number]["value"];

export function isStage(value: unknown): value is Stage {
  return STAGES.some((stage) => stage.value === value);
}

export type FounderItem = {
  id: string;
  title: string;
  notes: string;
  stage: Stage;
  tags: string[];
  discuss_on: string | null;
  position: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
};

export type ItemInput = {
  title: string;
  notes: string;
  stage: Stage;
  tags: string[];
  discuss_on: string | null;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Checks and tidies what the form sent. */
export function cleanItem(
  value: unknown,
): { ok: true; item: ItemInput } | { ok: false; message: string } {
  const input = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const text = (key: string) => (typeof input[key] === "string" ? (input[key] as string) : "");
  const title = text("title").replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, message: "Give it a title." };
  if (title.length > 200) return { ok: false, message: "Keep the title under 200 characters." };
  const notes = text("notes").replace(/\r\n/g, "\n").trim();
  if (notes.length > 8000) return { ok: false, message: "Keep the notes under 8,000 characters." };
  const stage = isStage(input.stage) ? input.stage : "later";
  const rawTags = Array.isArray(input.tags) ? input.tags.map(String) : text("tags").split(",");
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const raw of rawTags) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, 32);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    tags.push(tag);
    if (tags.length === 8) break;
  }
  const day = text("discuss_on").trim();
  if (day && !DAY.test(day)) return { ok: false, message: "Pick a date to bring it up, or leave it empty." };
  return { ok: true, item: { title, notes, stage, tags, discuss_on: day || null } };
}

/** A card's place between its neighbours after a drop: the end of the column unless placed. */
export function positionAtEnd(items: readonly Pick<FounderItem, "stage" | "position">[], stage: Stage) {
  const inStage = items.filter((item) => item.stage === stage);
  return inStage.length ? Math.max(...inStage.map((item) => item.position)) + 1 : 1;
}

/** Column order: earliest "bring up" date first, then the order they were placed in. */
export function sortItems<T extends Pick<FounderItem, "discuss_on" | "position" | "created_at">>(items: readonly T[]) {
  return [...items].sort(
    (a, b) =>
      (a.discuss_on ?? "9999").localeCompare(b.discuss_on ?? "9999") ||
      a.position - b.position ||
      a.created_at.localeCompare(b.created_at),
  );
}

/** Items to talk about by `today`: a "bring up" date that has come. */
export function dueToDiscuss(items: readonly Pick<FounderItem, "discuss_on" | "stage">[], today: string) {
  return items.filter((item) => item.stage !== "done" && item.discuss_on !== null && item.discuss_on <= today).length;
}
