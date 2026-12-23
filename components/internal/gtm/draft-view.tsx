"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "@/components/internal/link";
import {
  decideDraft as decideDraftAction,
  editDraft as editDraftAction,
} from "@/app/internal/(dashboard)/gtm/actions";
import {
  ArrowCounterClockwise,
  ArrowSquareOut,
  CaretRight,
  Check,
  Copy,
  EnvelopeSimple,
  PencilSimple,
  X,
} from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { Pill } from "@/components/internal/community/ui";
import {
  FormDialog,
  LabelledField,
} from "@/components/internal/inbound/form-dialog";
import { useToast } from "@/components/internal/toast";
import {
  buttonClass,
  formatDate,
  inputClass,
  relativeDate,
  textareaClass,
} from "@/components/internal/ui";
import { ownerName } from "@/lib/internal/community/schema";
import {
  DRAFT_CHANNEL_LABELS,
  DRAFT_KIND_LABELS,
  DRAFT_LIMITS,
  DRAFT_STATUS_LABELS,
  copyText,
  draftMailto,
  draftText,
  type Draft,
  type DraftCompany,
  type DraftStatus,
} from "@/lib/internal/gtm/drafts-shared";
import { cn } from "@/lib/utils";

const decideDraft = guarded(decideDraftAction);
const editDraft = guarded(editDraftAction);

/**
 * One draft the agent wrote for someone outside, read in full, with what a
 * founder can do to it. Everything in it came from a model reading outside
 * material, so it is shown as plain text only, never as HTML or Markdown.
 * Nothing here sends anything: after approval it is copied, or opened in
 * the founder's own mail.
 */

const STATUS_TONE: Record<DraftStatus, "orange" | "emerald" | "stone"> = {
  waiting: "orange",
  approved: "emerald",
  dropped: "stone",
};

export function DraftStatusPill({
  status,
  replaced = false,
}: {
  status: DraftStatus;
  replaced?: boolean;
}) {
  // A waiting draft a newer one of the same name replaced: it waits no more.
  if (replaced) return <Pill tone="stone">Replaced</Pill>;
  return <Pill tone={STATUS_TONE[status]}>{DRAFT_STATUS_LABELS[status]}</Pill>;
}

/** "First message · Email", for a list or a heading. */
export function draftKindLine(draft: Pick<Draft, "kind" | "channel">) {
  return `${DRAFT_KIND_LABELS[draft.kind]} · ${DRAFT_CHANNEL_LABELS[draft.channel]}`;
}

function Plain({ value, className }: { value: string; className?: string }) {
  return (
    <p className={cn("whitespace-pre-wrap break-words", className)}>{value}</p>
  );
}

/** Who decided and when, in a few words. */
function decidedLine(draft: Draft): string | null {
  if (draft.status === "waiting" || !draft.decided_at) return null;
  const who = draft.decided_by ? ownerName(draft.decided_by) : "";
  return `${draft.status === "approved" ? "Approved" : "Dropped"}${who ? ` by ${who}` : ""}, ${relativeDate(draft.decided_at)}`;
}

/** The founder's own wording of a waiting draft. The agent's words are kept. */
function EditDraftDialog({
  draft,
  onOpenChange,
  onSaved,
}: {
  draft: Draft;
  onOpenChange: (open: boolean) => void;
  onSaved: (draft: Draft) => void;
}) {
  const shown = draftText(draft);
  const [subject, setSubject] = useState(shown.subject);
  const [body, setBody] = useState(shown.body);
  const email = draft.channel === "email";
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title="Edit the draft"
      description="Your wording is saved beside the agent's, which is kept. Nothing is sent from here: approve it, then copy it or open it in your mail."
      submitLabel="Save changes"
      disabled={!body.trim()}
      submit={async () => {
        const result = await editDraft(draft.id, email ? subject : "", body);
        if (result.ok && result.draft) onSaved(result.draft);
        return result;
      }}
    >
      {email ? (
        <LabelledField label="Subject">
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            maxLength={DRAFT_LIMITS.subject}
            autoComplete="off"
            className={inputClass()}
          />
        </LabelledField>
      ) : null}
      <LabelledField
        label="Message"
        hint={
          email
            ? undefined
            : `For ${DRAFT_CHANNEL_LABELS[draft.channel]}: you paste it there yourself.`
        }
      >
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={14}
          maxLength={DRAFT_LIMITS.body}
          required
          className={textareaClass}
        />
      </LabelledField>
    </FormDialog>
  );
}

/**
 * The buttons for a draft: Approve, Edit and Drop while it waits (the
 * founders only), Bring back once dropped, and Copy and Open in mail once
 * approved (Open in mail only for an email draft whose company has a
 * primary contact with a plain address).
 */
function DraftActions({
  draft,
  canDecide,
  contactEmail,
  onChange,
}: {
  draft: Draft;
  canDecide: boolean;
  contactEmail: string | null;
  onChange: (draft: Draft) => void;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState(0);

  const decide = (action: "approve" | "drop" | "restore") =>
    start(async () => {
      const result = await decideDraft(draft.id, action);
      if (!result.ok) {
        toast("error", result.message);
        return;
      }
      if (result.draft) onChange(result.draft);
      toast("success", result.message ?? "Saved");
    });

  const copy = () => {
    const text = copyText(draft);
    navigator.clipboard
      .writeText(text)
      .then(() => toast("success", "Copied"))
      .catch(() =>
        toast("error", "Couldn't copy. Select the text and copy it yourself."),
      );
  };

  if (draft.replaced)
    return (
      <p className="text-[12.5px] text-[var(--i-muted)]">
        Replaced by a newer draft. Use the newer one.
      </p>
    );
  if (draft.status === "approved") {
    const mailto = draftMailto(draft, contactEmail);
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copy}
          className={buttonClass("accent", "sm")}
        >
          <Copy size={14} /> Copy
        </button>
        {mailto ? (
          <a href={mailto} className={buttonClass("secondary", "sm")}>
            <EnvelopeSimple size={14} /> Open in mail
          </a>
        ) : null}
      </div>
    );
  }
  if (!canDecide)
    return (
      <p className="text-[12.5px] text-[var(--i-muted)]">
        {draft.status === "waiting"
          ? "Waiting for a founder to approve it."
          : "A founder dropped this draft."}
      </p>
    );
  if (draft.status === "dropped")
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => decide("restore")}
        className={buttonClass("secondary", "sm")}
      >
        <ArrowCounterClockwise size={14} /> {busy ? "Saving…" : "Bring back"}
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => decide("approve")}
        className={buttonClass("accent", "sm")}
      >
        <Check size={14} /> {busy ? "Saving…" : "Approve"}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setEditing((round) => round + 1)}
        className={buttonClass("secondary", "sm")}
      >
        <PencilSimple size={14} /> Edit
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => decide("drop")}
        className={buttonClass("ghost", "sm")}
      >
        <X size={14} /> Drop
      </button>
      {editing ? (
        <EditDraftDialog
          key={editing}
          draft={draft}
          onOpenChange={(open) => {
            if (!open) setEditing(0);
          }}
          onSaved={onChange}
        />
      ) : null}
    </div>
  );
}

/**
 * A draft in full: what it is and for whom, its subject and message, and
 * its buttons. `company` links back to the company (the Approvals page);
 * leave it out on the company's own page.
 */
export function DraftDetail({
  draft,
  company,
  canDecide,
  contactEmail,
  onChange,
  close,
}: {
  draft: Draft;
  company?: DraftCompany;
  canDecide: boolean;
  contactEmail: string | null;
  onChange: (draft: Draft) => void;
  /** A close button, when the draft is open over the list. */
  close?: ReactNode;
}) {
  const shown = draftText(draft);
  const decided = decidedLine(draft);
  const email = draft.channel === "email";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-[var(--i-line)] px-5 pb-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {company ? (
              <Link
                href={company.href}
                className="inline-flex max-w-full items-center gap-1.5 text-[15px] font-medium hover:text-[var(--i-accent-text)]"
              >
                <span className="truncate">{company.name}</span>
                <ArrowSquareOut
                  size={13}
                  className="shrink-0 text-[var(--i-faint)]"
                />
              </Link>
            ) : null}
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[var(--i-muted)]">
              <DraftStatusPill
                status={draft.status}
                replaced={draft.replaced}
              />
              <span>{draftKindLine(draft)}</span>
              <span aria-hidden>·</span>
              <span title={formatDate(draft.created_at)}>
                {relativeDate(draft.created_at)}
              </span>
              {shown.edited ? (
                <>
                  <span aria-hidden>·</span>
                  <span>Edited</span>
                </>
              ) : null}
            </p>
          </div>
          {close}
        </div>
        {email ? (
          <div className="mt-3">
            <p className="text-[12px] text-[var(--i-muted)]">Subject</p>
            <Plain
              value={shown.subject || "No subject"}
              className={cn(
                "mt-0.5 text-[14px] font-medium",
                !shown.subject && "font-normal text-[var(--i-faint)]",
              )}
            />
          </div>
        ) : null}
      </div>

      <div className="internal-scroll-fade min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <Plain
          value={shown.body}
          className="text-[13.5px] leading-relaxed text-[var(--i-ink)]"
        />
        {shown.edited ? (
          <details className="group/fold mt-4 border-t border-[var(--i-line)] pt-3">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12.5px] text-[var(--i-muted)] hover:text-[var(--i-ink)] [&::-webkit-details-marker]:hidden">
              <CaretRight
                size={12}
                className="shrink-0 transition-transform group-open/fold:rotate-90"
              />
              The agent&apos;s own version
            </summary>
            {email && draft.subject !== shown.subject ? (
              <Plain
                value={draft.subject}
                className="mt-2 text-[13px] font-medium text-[var(--i-ink-2)]"
              />
            ) : null}
            <Plain
              value={draft.body}
              className="mt-2 rounded-lg bg-[var(--i-sunken)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--i-ink-2)]"
            />
          </details>
        ) : null}
      </div>

      <div className="shrink-0 space-y-2 border-t border-[var(--i-line)] px-5 py-3">
        {decided ? (
          <p className="text-[12.5px] text-[var(--i-muted)]">{decided}.</p>
        ) : null}
        {!email && draft.status !== "dropped" ? (
          <p className="text-[12.5px] text-[var(--i-muted)]">
            {draft.channel === "other"
              ? "Not an email: once it is approved, copy it and send it yourself."
              : `For ${DRAFT_CHANNEL_LABELS[draft.channel]}: once it is approved, copy it and send it there yourself.`}
          </p>
        ) : null}
        <DraftActions
          draft={draft}
          canDecide={canDecide}
          contactEmail={contactEmail}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
