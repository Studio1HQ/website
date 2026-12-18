import type { Metadata } from "next";
import { Notice, PageHeader } from "@/components/internal/ui";
import { FoundersBoard } from "@/components/internal/founders/board";
import { requireOwner } from "@/lib/internal/session";
import { loadBoard } from "@/lib/internal/founders/board";
import { istNow } from "@/lib/internal/team/shared";

export const metadata: Metadata = { title: "Founders board" };

/**
 * The founders' board: plans and ideas that aren't for now, kept in one place
 * to talk over. Only the two founders see it; it's linked to nothing else.
 */
export default async function FoundersPage() {
  await requireOwner();
  const board = await loadBoard();
  const today = istNow().date;
  return (
    <>
      <PageHeader
        title="Founders board"
        description="Ideas and plans for later, so nothing gets lost. Only you two can see this."
      />
      {board.ok ? (
        <FoundersBoard items={board.items} today={today} />
      ) : (
        <Notice tone={board.missing ? "warning" : "error"}>{board.message}</Notice>
      )}
    </>
  );
}
