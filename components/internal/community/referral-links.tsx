"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, Plus, X } from "@/components/internal/icons";
import {
  createReferralLink as createAction,
  setReferralLinkArchived as archiveAction,
  updateReferralLink as updateAction,
} from "@/app/internal/(dashboard)/community/referrals/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass, textareaClass } from "@/components/internal/ui";
import { Muted } from "@/components/internal/community/ui";
import { cleanCode, suggestCode } from "@/lib/internal/community/referrals";
import { cn } from "@/lib/utils";

const createReferralLink = guarded(createAction);
const updateReferralLink = guarded(updateAction);
const setReferralLinkArchived = guarded(archiveAction);

export type ReferralRow = {
  id: string;
  partner_name: string;
  contact: string;
  notes: string;
  code: string;
  url: string;
  archived: boolean;
  /** Preformatted on the server, e.g. "10 Dec" and who made it. */
  added: string;
  by: string;
  /** null when that source isn't available. */
  visits: number | null;
  clicks: number | null;
  signups: number | null;
};

const num = (value: number | null) =>
  value === null ? "–" : value.toLocaleString("en-IN");

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  return (
    <button
      type="button"
      className={buttonClass("secondary", "sm")}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          toast("error", "Couldn't copy. Select the link and copy it by hand.");
        }
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? "Copied" : label}
    </button>
  );
}

const labelClass = "mb-1 block text-[12px] text-[var(--i-muted)]";

function LinkForm({
  campaign,
  row,
  close,
}: {
  campaign: string;
  row?: ReferralRow;
  close: () => void;
}) {
  const [name, setName] = useState(row?.partner_name ?? "");
  const [code, setCode] = useState(row?.code ?? "");
  const [touched, setTouched] = useState(false);
  const [contact, setContact] = useState(row?.contact ?? "");
  const [notes, setNotes] = useState(row?.notes ?? "");
  const [error, setError] = useState("");
  const [made, setMade] = useState<{ partner_name: string; url: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const toast = useToast();

  const codeOk = cleanCode(code) !== null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    startSaving(async () => {
      if (row) {
        const result = await updateReferralLink(row.id, {
          partner_name: name,
          contact,
          notes,
        });
        if (!result.ok) return setError(result.message);
        toast("success", result.message ?? "Saved");
        close();
        return;
      }
      const result = await createReferralLink(campaign, {
        partner_name: name,
        code,
        contact,
        notes,
      });
      if (!result.ok) return setError(result.message);
      if (result.link) setMade(result.link);
      else close();
    });
  };

  if (made) {
    return (
      <div className="px-5 py-5">
        <Dialog.Title className="text-[15px] font-medium">
          Link ready for {made.partner_name}
        </Dialog.Title>
        <Dialog.Description className="mt-1 text-[13px] text-[var(--i-muted)]">
          Send them this link. Their visits and sign-ups show up here.
        </Dialog.Description>
        <div className="mt-4 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg border border-[var(--i-line)] bg-[var(--i-sunken)] px-3 py-2 text-[12.5px]">
            {made.url}
          </code>
          <CopyButton text={made.url} />
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" className={buttonClass("accent")} onClick={close}>
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
        <Dialog.Title className="text-[15px] font-medium">
          {row ? "Edit referral link" : "New referral link"}
        </Dialog.Title>
        <Dialog.Description className="sr-only">
          {row
            ? "Change the partner's name, contact and notes."
            : "Make a referral link for a community partner."}
        </Dialog.Description>
        <Dialog.Close asChild>
          <button
            type="button"
            aria-label="Close"
            className="flex size-8 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
          >
            <X size={16} />
          </button>
        </Dialog.Close>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div>
          <label htmlFor="ref-name" className={labelClass}>
            Partner name
          </label>
          <input
            id="ref-name"
            className={inputClass()}
            value={name}
            maxLength={120}
            required
            autoFocus
            onChange={(event) => {
              setName(event.target.value);
              if (!row && !touched) setCode(suggestCode(event.target.value));
            }}
          />
        </div>
        <div>
          <label htmlFor="ref-code" className={labelClass}>
            Code
          </label>
          <input
            id="ref-code"
            className={cn(inputClass(), "font-mono")}
            value={code}
            maxLength={40}
            required
            disabled={Boolean(row)}
            aria-invalid={code !== "" && !codeOk}
            onChange={(event) => {
              setTouched(true);
              setCode(event.target.value.toLowerCase());
            }}
          />
          <p className="mt-1 text-[12px] text-[var(--i-muted)]">
            {row
              ? "The code can't change once made, because it's already been handed out."
              : code && !codeOk
                ? "Use 2 to 40 lowercase letters, numbers or hyphens."
                : "Lowercase letters, numbers and hyphens. It can't change once made."}
          </p>
        </div>
        <div>
          <label htmlFor="ref-contact" className={labelClass}>
            Contact (optional)
          </label>
          <input
            id="ref-contact"
            className={inputClass()}
            value={contact}
            maxLength={160}
            placeholder="Who you're talking to there"
            onChange={(event) => setContact(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="ref-notes" className={labelClass}>
            Notes (optional)
          </label>
          <textarea
            id="ref-notes"
            className={textareaClass}
            rows={3}
            maxLength={300}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="text-[12.5px] text-rose-700 dark:text-rose-300">
            {error}
          </p>
        ) : null}
      </div>
      <div className="flex justify-end gap-2 border-t border-[var(--i-line)] px-5 py-3">
        <Dialog.Close asChild>
          <button type="button" className={buttonClass("ghost")}>
            Cancel
          </button>
        </Dialog.Close>
        <button
          type="submit"
          disabled={saving || !name.trim() || (!row && !codeOk)}
          className={buttonClass("accent")}
        >
          {saving ? "Saving…" : row ? "Save" : "Make link"}
        </button>
      </div>
    </form>
  );
}

function LinkDialog({
  campaign,
  row,
  trigger,
}: {
  campaign: string;
  row?: ReferralRow;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Each opening is its own session: a save still running from an earlier
  // one finishes without closing the dialog opened since.
  const [session, setSession] = useState(0);
  const current = useRef(0);
  const change = (next: boolean) => {
    if (next) setSession((current.current += 1));
    setOpen(next);
  };
  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(480px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          {/* Mounted only while open, so every opening starts fresh. */}
          <LinkForm
            key={session}
            campaign={campaign}
            row={row}
            close={() => {
              if (current.current === session) setOpen(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function NewReferralButton({ campaign }: { campaign: string }) {
  return (
    <LinkDialog
      campaign={campaign}
      trigger={
        <button type="button" className={buttonClass("accent")}>
          <Plus size={14} /> New referral link
        </button>
      }
    />
  );
}

function ArchiveButton({ row }: { row: ReferralRow }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <button
      type="button"
      disabled={pending}
      className={buttonClass("ghost", "sm")}
      onClick={() =>
        start(async () => {
          const result = await setReferralLinkArchived(row.id, !row.archived);
          toast(result.ok ? "success" : "error", result.message ?? "Done");
        })
      }
    >
      {row.archived ? "Restore" : "Archive"}
    </button>
  );
}

export function ReferralTable({
  rows,
  campaign,
  canEdit,
}: {
  rows: ReferralRow[];
  campaign: string;
  canEdit: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-[var(--i-line)] text-[12px] text-[var(--i-muted)] [&>th]:whitespace-nowrap [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
            <th>Partner</th>
            <th>Link</th>
            <th className="text-right">Visits</th>
            <th className="text-right">Register clicks</th>
            <th className="text-right">Sign-ups</th>
            <th>Added</th>
            {canEdit ? <th aria-label="Actions" /> : null}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-4 [&>tr>td]:py-2.5 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
          {rows.map((row) => (
            <tr key={row.id} className="align-middle transition-colors hover:bg-[var(--i-hover)]">
              <td className="max-w-[16rem]">
                <span className="block truncate font-medium">{row.partner_name}</span>
                {row.contact ? (
                  <span className="mt-0.5 block truncate text-[12px] text-[var(--i-muted)]">
                    {row.contact}
                  </span>
                ) : null}
              </td>
              <td>
                <div className="flex items-center gap-2">
                  <code className="rounded bg-[var(--i-sunken)] px-1.5 py-0.5 font-mono text-[12px]">
                    {row.code}
                  </code>
                  <CopyButton text={row.url} />
                </div>
              </td>
              <td className="text-right tabular-nums">{num(row.visits)}</td>
              <td className="text-right tabular-nums">{num(row.clicks)}</td>
              <td className="text-right tabular-nums">{num(row.signups)}</td>
              <td className="whitespace-nowrap">
                {row.added}
                {row.by ? (
                  <>
                    {" "}
                    <Muted>by {row.by}</Muted>
                  </>
                ) : null}
              </td>
              {canEdit ? (
                <td className="whitespace-nowrap text-right">
                  <LinkDialog
                    campaign={campaign}
                    row={row}
                    trigger={
                      <button type="button" className={buttonClass("ghost", "sm")}>
                        Edit
                      </button>
                    }
                  />
                  <ArchiveButton row={row} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
