"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CheckCircle, Tray, X } from "@/components/internal/icons";
import {
  DraftDetail,
  draftKindLine,
} from "@/components/internal/gtm/draft-view";
import { Card, CardTitle, relativeDate } from "@/components/internal/ui";
import {
  draftLine,
  type Draft,
  type DraftStatus,
  type DraftWithCompany,
} from "@/lib/internal/gtm/drafts-shared";
import { cn } from "@/lib/utils";

/** lg and up: the draft opens beside the list; below, over it. */
const WIDE = "(min-width: 1024px)";

function subscribeWide(listener: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function useWide() {
  return useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

const EMPTY: Record<DraftStatus, { title: string; text: string }> = {
  waiting: {
    title: "Nothing is waiting for you",
    text: "When the agent writes a message for someone outside, it waits here for a founder.",
  },
  approved: {
    title: "No approved drafts",
    text: "Approved drafts stay here to copy.",
  },
  dropped: {
    title: "No dropped drafts",
    text: "A dropped draft can be brought back from here.",
  },
};

function DraftRow({
  draft,
  selected,
  onOpen,
}: {
  draft: DraftWithCompany;
  selected: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex w-full min-w-0 flex-col gap-0.5 px-5 py-3 text-left transition-colors",
          selected ? "bg-[var(--i-selected)]" : "hover:bg-[var(--i-hover)]",
        )}
      >
        <span className="flex min-w-0 items-center justify-between gap-3">
          <span className="min-w-0 truncate text-[13.5px] font-medium">
            {draft.company.name}
          </span>
          <span className="shrink-0 text-[12px] text-[var(--i-muted)]">
            {relativeDate(draft.created_at)}
          </span>
        </span>
        <span className="truncate text-[12.5px] text-[var(--i-muted)]">
          {draftKindLine(draft)}
          {draft.replaced ? " · Replaced by a newer draft" : ""}
        </span>
        <span className="truncate text-[13px] text-[var(--i-ink-2)]">
          {draftLine(draft)}
        </span>
      </button>
    </li>
  );
}

/**
 * The Approvals page's drafts: the list on the left, and the draft that is
 * open beside it from lg (over it, in a dialog, on smaller screens). A
 * decision updates the open draft at once, so an approved one stays open
 * with Copy and Open in mail even after it leaves the waiting list. `files`
 * sits under the list.
 */
export function ApprovalsView({
  drafts,
  status,
  files,
}: {
  drafts: DraftWithCompany[];
  status: DraftStatus;
  files: ReactNode;
}) {
  const wide = useWide();
  const [current, setCurrent] = useState<DraftWithCompany | null>(
    drafts[0] ?? null,
  );
  const [open, setOpen] = useState(false);
  const empty = EMPTY[status];

  const choose = (draft: DraftWithCompany) => {
    setCurrent(draft);
    if (!wide) setOpen(true);
  };
  const changed = (draft: Draft) =>
    setCurrent((was) =>
      was && was.id === draft.id ? { ...was, ...draft } : was,
    );

  const detail = (close?: ReactNode) =>
    current ? (
      <DraftDetail
        key={current.id}
        draft={current}
        company={current.company}
        canDecide
        contactEmail={current.company.contactEmail}
        onChange={changed}
        close={close}
      />
    ) : null;

  return (
    <div className="grid gap-4 lg:h-[clamp(28rem,calc(100dvh-15.75rem),56rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:grid-rows-[minmax(0,1fr)]">
      <div className="flex min-h-0 min-w-0 flex-col gap-4">
        <Card className="flex min-h-0 flex-col overflow-hidden lg:flex-1">
          <CardTitle
            action={
              <span className="text-[12.5px] tabular-nums text-[var(--i-muted)]">
                {drafts.length}
              </span>
            }
          >
            Drafts
          </CardTitle>
          {drafts.length ? (
            <ul className="internal-scroll-fade min-h-0 flex-1 divide-y divide-[var(--i-line)] overflow-y-auto border-t border-[var(--i-line)] max-lg:max-h-[26rem]">
              {drafts.map((draft) => (
                <DraftRow
                  key={draft.id}
                  draft={draft}
                  selected={wide && current?.id === draft.id}
                  onOpen={() => choose(draft)}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-8 pt-4 text-center">
              <span className="flex size-10 items-center justify-center rounded-xl border border-[var(--i-line)] bg-[var(--i-sunken)] text-[var(--i-muted)]">
                {status === "waiting" ? (
                  <CheckCircle size={18} />
                ) : (
                  <Tray size={18} />
                )}
              </span>
              <p className="text-[13.5px] font-medium">{empty.title}</p>
              <p className="max-w-xs text-[12.5px] leading-relaxed text-[var(--i-muted)]">
                {empty.text}
              </p>
            </div>
          )}
        </Card>
        {files}
      </div>

      {/* Beside the list from lg. */}
      <Card className="hidden min-h-0 min-w-0 flex-col overflow-hidden lg:flex">
        {current ? (
          detail()
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center text-[13px] text-[var(--i-muted)]">
            {drafts.length
              ? "Pick a draft to read it."
              : "Nothing to read here."}
          </div>
        )}
      </Card>

      {/* Over the list below lg. */}
      <Dialog.Root
        open={open && !wide && Boolean(current)}
        onOpenChange={setOpen}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
          <Dialog.Content className="internal-pop internal-dialog fixed inset-x-3 bottom-3 top-[8dvh] z-50 flex flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
            <Dialog.Title className="sr-only">
              {current ? `Draft for ${current.company.name}` : "Draft"}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              The draft in full, with its buttons. Nothing is sent from here.
            </Dialog.Description>
            {detail(
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="-mr-2 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
                >
                  <X size={16} />
                </button>
              </Dialog.Close>,
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
