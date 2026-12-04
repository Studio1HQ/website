"use client";

import { useState, useTransition } from "react";
import { CheckCircle, Tray } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";
import { LabelledField } from "@/components/internal/inbound/form-dialog";
import { ReviewMailItem } from "@/components/internal/inbound/review-mail-item";
import { resolveMail as resolveMailAction } from "@/app/internal/(dashboard)/inbound/actions";
import type { ReviewMail } from "@/lib/internal/inbound/review";
import { cn } from "@/lib/utils";

const resolveMail = guarded(resolveMailAction);

/** The quiet, centred note a list shows when nothing is in it. */
function ReviewEmpty({
  skipped,
  keepDays,
}: {
  skipped: boolean;
  keepDays: number;
}) {
  return (
    <div className="flex h-full min-h-[14rem] flex-col items-center justify-center px-6 py-10 text-center">
      <span className="mb-3 flex size-10 items-center justify-center rounded-xl border border-[var(--i-line)] bg-[var(--i-sunken)] text-[var(--i-muted)]">
        {skipped ? <Tray size={18} /> : <CheckCircle size={18} />}
      </span>
      <p className="text-[13.5px] font-medium">
        {skipped ? "Nothing was skipped" : "Nothing is waiting for you"}
      </p>
      <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-[var(--i-muted)]">
        {skipped
          ? `Mail the sorter didn't make into a lead stays here for ${keepDays} days, in case one was wrong.`
          : "When the sorter isn't sure about a mail, it waits here for you to decide."}
      </p>
    </div>
  );
}

type Company = { name: string; website: string };

/**
 * The Lead form: which company the mail is about, before a lead is made.
 * It starts from the worker's guess, or a verified sender's own domain, and
 * says which, because a mail from a gmail address names no company.
 */
function LeadForm({
  mail,
  busy,
  onSubmit,
  onCancel,
}: {
  mail: ReviewMail;
  busy: boolean;
  onSubmit: (company: Company) => void;
  onCancel: () => void;
}) {
  const [company, setCompany] = useState<Company>({
    name: mail.company.name,
    website: mail.company.website,
  });
  const hint = mail.company.guessed
    ? "Filled in from the sorter's guess. Check it: the agent researches this website."
    : mail.company.website
      ? "Filled in from the sender's address."
      : "The mail doesn't say which company it is. Add its website so the agent can research it.";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(company);
      }}
      className="rounded-lg border border-[var(--i-line)] bg-[var(--i-panel)] p-3"
    >
      <p className="mb-2.5 text-[12.5px] leading-snug text-[var(--i-muted)]">
        {hint}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <LabelledField label="Company name">
          <input
            value={company.name}
            onChange={(event) =>
              setCompany((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            maxLength={140}
            autoComplete="off"
            autoFocus
            className={inputClass("sm")}
          />
        </LabelledField>
        <LabelledField label="Website">
          <input
            value={company.website}
            onChange={(event) =>
              setCompany((current) => ({
                ...current,
                website: event.target.value,
              }))
            }
            maxLength={300}
            inputMode="url"
            autoComplete="off"
            placeholder="example.com"
            className={inputClass("sm")}
          />
        </LabelledField>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={busy || !(company.name.trim() || company.website.trim())}
          className={buttonClass("primary", "sm")}
        >
          Make it a lead
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className={buttonClass("ghost", "sm")}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

/**
 * Sorted mail with its buttons: "Lead" and "Not a lead" for mail the sorter
 * held, and one "This was a lead" for mail it skipped. Lead opens the Lead
 * form under the mail, to say which company it is. A decision removes the
 * mail from the list at once (the action refreshes the page itself) and the
 * answer shows as a message; a refusal stays under the mail so it can be
 * tried again.
 */
export function ReviewHeldList({
  mail,
  skipped = false,
  keepDays,
}: {
  mail: ReviewMail[];
  /** The skipped log: these can only be turned into a lead. */
  skipped?: boolean;
  /** How long mail is kept, for the empty note. */
  keepDays: number;
}) {
  const toast = useToast();
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  /** The mail whose Lead form is open. */
  const [asking, setAsking] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const decide = (
    id: string,
    decision: "lead" | "not_lead",
    company?: Company,
  ) => {
    setBusy(id);
    setErrors((current) => ({ ...current, [id]: "" }));
    startTransition(async () => {
      const result = await resolveMail(id, decision, company);
      setBusy(null);
      if (!result.ok) {
        setErrors((current) => ({ ...current, [id]: result.message }));
        return;
      }
      setAsking((current) => (current === id ? null : current));
      setGone((current) => new Set(current).add(id));
      toast(
        "success",
        result.message ??
          (decision === "lead"
            ? "Added to the board as a lead."
            : "Marked as not a lead."),
      );
    });
  };

  const shown = mail.filter((item) => !gone.has(item.id));
  if (!shown.length)
    return <ReviewEmpty skipped={skipped} keepDays={keepDays} />;
  return (
    <ul className="divide-y divide-[var(--i-line)]">
      {shown.map((item) => (
        <ReviewMailItem
          key={item.id}
          mail={item}
          compact={skipped}
          busy={busy === item.id}
          actions={
            // Open, the form takes the whole row, also beside the sorter's box.
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                asking === item.id && "basis-full",
              )}
            >
              {asking === item.id ? (
                <div className="basis-full">
                  <LeadForm
                    mail={item}
                    busy={busy === item.id}
                    onSubmit={(company) => decide(item.id, "lead", company)}
                    onCancel={() => {
                      setAsking(null);
                      setErrors((current) => ({ ...current, [item.id]: "" }));
                    }}
                  />
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy === item.id}
                  onClick={() => setAsking(item.id)}
                  className={buttonClass(
                    skipped ? "secondary" : "primary",
                    "sm",
                  )}
                >
                  {skipped ? "This was a lead" : "Lead"}
                </button>
              )}
              {skipped || asking === item.id ? null : (
                <button
                  type="button"
                  disabled={busy === item.id}
                  onClick={() => decide(item.id, "not_lead")}
                  className={buttonClass("secondary", "sm")}
                >
                  Not a lead
                </button>
              )}
              {errors[item.id] ? (
                <span
                  role="alert"
                  className="basis-full text-[12.5px] text-rose-700 dark:text-rose-300"
                >
                  {errors[item.id]}
                </span>
              ) : null}
            </div>
          }
        />
      ))}
    </ul>
  );
}
