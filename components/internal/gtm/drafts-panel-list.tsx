"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@/components/internal/icons";
import {
  DraftDetail,
  DraftStatusPill,
  draftKindLine,
} from "@/components/internal/gtm/draft-view";
import { relativeDate } from "@/components/internal/ui";
import { draftLine, type Draft } from "@/lib/internal/gtm/drafts-shared";

/**
 * A company's drafts as one line each; a line opens the draft in full over
 * the page, with its buttons (the founders') or Copy once approved. A
 * decision updates the line at once; the page refreshes behind it.
 */
export function DraftsPanelList({
  drafts,
  canDecide,
  contactEmail,
}: {
  drafts: Draft[];
  canDecide: boolean;
  contactEmail: string | null;
}) {
  // Decisions made here, shown before the page's own refresh arrives.
  const [changed, setChanged] = useState<Record<string, Draft>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const shown = drafts.map((draft) => changed[draft.id] ?? draft);
  const open = shown.find((draft) => draft.id === openId) ?? null;

  return (
    <>
      <ul className="divide-y divide-[var(--i-line)]">
        {shown.map((draft) => (
          <li key={draft.id}>
            <button
              type="button"
              onClick={() => setOpenId(draft.id)}
              className="flex w-full min-w-0 flex-col gap-1 px-5 py-2.5 text-left transition-colors hover:bg-[var(--i-hover)]"
            >
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[12.5px] text-[var(--i-muted)]">
                  {draftKindLine(draft)} · {relativeDate(draft.created_at)}
                </span>
                <DraftStatusPill
                  status={draft.status}
                  replaced={draft.replaced}
                />
              </span>
              <span className="truncate text-[13px] text-[var(--i-ink)]">
                {draftLine(draft)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Dialog.Root
        open={Boolean(open)}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
          <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex h-[min(44rem,88dvh)] w-[min(640px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
            <Dialog.Title className="sr-only">Draft</Dialog.Title>
            <Dialog.Description className="sr-only">
              The draft in full, with its buttons. Nothing is sent from here.
            </Dialog.Description>
            {open ? (
              <DraftDetail
                key={open.id}
                draft={open}
                canDecide={canDecide}
                contactEmail={contactEmail}
                onChange={(draft) =>
                  setChanged((was) => ({ ...was, [draft.id]: draft }))
                }
                close={
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close"
                      className="-mr-2 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
                    >
                      <X size={16} />
                    </button>
                  </Dialog.Close>
                }
              />
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
