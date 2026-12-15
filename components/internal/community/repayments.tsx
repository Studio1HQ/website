"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { DateField } from "@/components/internal/pickers";
import { Select } from "@/components/internal/select";
import { CaretDown, DownloadSimple, Plus, Trash, X } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { Card, CardTitle, buttonClass, inputClass } from "@/components/internal/ui";
import { Muted } from "@/components/internal/community/ui";
import {
  deleteRepayment as deleteRepaymentAction,
  recordRepayment as recordRepaymentAction,
} from "@/app/internal/(dashboard)/community/actions";
import {
  REPAYMENT_METHODS,
  costDay,
  methodLabel,
  type CostStanding,
  type PersonLedger,
  type RepaymentMethod,
} from "@/lib/internal/community/repayments";
import { EXPENSE_CATEGORIES, labelOf, todayKey } from "@/lib/internal/community/schema";
import { cn } from "@/lib/utils";

const recordRepayment = guarded(recordRepaymentAction);
const deleteRepayment = guarded(deleteRepaymentAction);

const rupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const day = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${value.slice(0, 10)}T00:00:00Z`),
      )
    : "—";

const STATE: Record<CostStanding["state"], { label: string; tone: string }> = {
  owed: { label: "Owed", tone: "text-rose-700 dark:text-rose-300" },
  part: { label: "Partly repaid", tone: "text-amber-700 dark:text-amber-300" },
  repaid: { label: "Repaid", tone: "text-emerald-700 dark:text-emerald-300" },
  unrecorded: { label: "Marked paid, no repayment recorded", tone: "text-amber-700 dark:text-amber-300" },
};

/**
 * Everyone who paid event costs from their own pocket: what they paid,
 * every repayment made to them, and what's still owed, to the rupee.
 */
export function OwedToPeople({
  ledgers,
  names,
  eventNames,
  people,
  canEdit,
  missing,
  exportHref,
}: {
  ledgers: PersonLedger[];
  names: Record<string, string>;
  eventNames: Record<string, string>;
  people: { value: string; label: string }[];
  canEdit: boolean;
  /** The repayments migration hasn't run: show the costs, but repayments can't be recorded. */
  missing: boolean;
  exportHref: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const owed = ledgers.reduce((sum, ledger) => sum + ledger.owed, 0);
  const repaid = ledgers.reduce((sum, ledger) => sum + ledger.repaidDirect + ledger.repaidPayroll, 0);
  const unrecorded = ledgers.reduce((sum, ledger) => sum + ledger.unrecorded, 0);
  const nameOf = (email: string) => names[email] ?? email;

  return (
    <Card className="mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pr-5">
        <div>
          <CardTitle>Owed to people</CardTitle>
          <p className="px-5 text-[12.5px] text-[var(--i-muted)]">
            Event costs people paid themselves, every repayment to them, and what&apos;s left.{" "}
            {ledgers.length
              ? `${rupees(owed)} still owed · ${rupees(repaid)} repaid so far.`
              : "Nobody has paid for an event themselves yet."}
          </p>
        </div>
        <div className="flex gap-2 pt-4">
          <a href={exportHref} className={buttonClass("secondary", "sm")}>
            <DownloadSimple size={14} /> Ledger (CSV)
          </a>
          {canEdit && !missing ? (
            <RepaymentDialog people={people} trigger={
              <button type="button" className={buttonClass("accent", "sm")}>
                <Plus size={14} /> Record repayment
              </button>
            } />
          ) : null}
        </div>
      </div>
      {missing ? (
        <p className="mx-5 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          Recording repayments needs supabase/migrations/20261216120000_event_cost_repayments.sql run in Supabase.
        </p>
      ) : null}
      {unrecorded > 0.004 ? (
        <p className="mx-5 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {rupees(unrecorded)} of costs are marked paid with no repayment on record. Record how each was repaid so the
          books balance.
        </p>
      ) : null}
      {ledgers.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead>
              <tr className="border-y border-[var(--i-line)] text-left text-[12px] text-[var(--i-muted)]">
                <th className="px-5 py-2 font-medium">Person</th>
                <th className="px-3 py-2 text-right font-medium">Paid for Studio1</th>
                <th className="px-3 py-2 text-right font-medium">Repaid</th>
                <th className="px-3 py-2 text-right font-medium">Still owed</th>
                <th className="px-3 py-2 font-medium">Last repaid</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            {ledgers.map((ledger) => {
              const expanded = open === ledger.email;
              return (
                <tbody key={ledger.email} className="border-b border-[var(--i-line)]">
                  <tr
                    className="cursor-pointer hover:bg-[var(--i-hover)]"
                    onClick={() => setOpen(expanded ? null : ledger.email)}
                  >
                    <td className="px-5 py-2.5">
                      <span className="flex items-center gap-2 font-medium">
                        <CaretDown
                          size={14}
                          className={cn("text-[var(--i-muted)] transition-transform", !expanded && "-rotate-90")}
                        />
                        {nameOf(ledger.email)}
                      </span>
                      <span className="block pl-[22px] text-[12px] text-[var(--i-muted)]">
                        {ledger.costs.length} {ledger.costs.length === 1 ? "cost" : "costs"} ·{" "}
                        {ledger.repayments.length} {ledger.repayments.length === 1 ? "repayment" : "repayments"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{rupees(ledger.fronted)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {rupees(ledger.repaidDirect + ledger.repaidPayroll)}
                      {ledger.repaidPayroll > 0 ? (
                        <span className="block text-[12px] text-[var(--i-muted)]">
                          {rupees(ledger.repaidPayroll)} via payroll
                        </span>
                      ) : null}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2.5 text-right font-medium tabular-nums",
                        ledger.owed > 0.004 && "text-rose-700 dark:text-rose-300",
                      )}
                    >
                      {rupees(ledger.owed)}
                      {ledger.advance > 0 ? (
                        <span className="block text-[12px] font-normal text-[var(--i-muted)]">
                          {rupees(ledger.advance)} advance
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--i-muted)]">{day(ledger.lastRepaid)}</td>
                    <td className="px-5 py-2.5 text-right" onClick={(event) => event.stopPropagation()}>
                      {canEdit && !missing && ledger.owed > 0.004 ? (
                        <RepaymentDialog
                          people={people}
                          email={ledger.email}
                          owed={ledger.owed}
                          trigger={
                            <button type="button" className={buttonClass("secondary", "sm")}>
                              Repay
                            </button>
                          }
                        />
                      ) : null}
                    </td>
                  </tr>
                  {expanded ? (
                    <tr>
                      <td colSpan={6} className="bg-[var(--i-hover)]/40 px-5 pb-4 pt-1">
                        <PersonDetail ledger={ledger} eventNames={eventNames} names={names} canEdit={canEdit} />
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              );
            })}
          </table>
        </div>
      ) : (
        <p className="px-5 py-5 text-[13px] text-[var(--i-muted)]">
          When a cost says who paid it, it shows here until they&apos;re repaid.
        </p>
      )}
    </Card>
  );
}

function PersonDetail({
  ledger,
  eventNames,
  names,
  canEdit,
}: {
  ledger: PersonLedger;
  eventNames: Record<string, string>;
  names: Record<string, string>;
  canEdit: boolean;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div>
        <p className="mb-1.5 mt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--i-muted)]">
          What they paid
        </p>
        <ul className="divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)] bg-[var(--i-panel)]">
          {ledger.costs.map((standing) => (
            <li key={standing.cost.id} className="flex items-start gap-3 px-3 py-2">
              <span className="w-24 shrink-0 text-[12px] text-[var(--i-muted)]">{day(costDay(standing.cost))}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{standing.cost.description}</span>
                <span className="block truncate text-[12px] text-[var(--i-muted)]">
                  {[
                    standing.cost.event_id ? (eventNames[standing.cost.event_id] ?? "Event") : "General",
                    labelOf(EXPENSE_CATEGORIES, standing.cost.category),
                    standing.cost.vendor,
                    standing.cost.receipt_path || standing.cost.receipt_url ? "Voucher on file" : "No voucher",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="text-right">
                <span className="block tabular-nums">{rupees(standing.amount)}</span>
                <span className={cn("block text-[12px]", STATE[standing.state].tone)}>
                  {standing.state === "part"
                    ? `${rupees(standing.amount - standing.outstanding)} repaid · ${rupees(standing.outstanding)} owed`
                    : STATE[standing.state].label}
                </span>
              </span>
            </li>
          ))}
          {ledger.costs.length ? null : <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">No costs.</li>}
        </ul>
      </div>
      <div>
        <p className="mb-1.5 mt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--i-muted)]">
          Repayments to them
        </p>
        <ul className="divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)] bg-[var(--i-panel)]">
          {ledger.repayments.map((repayment) => (
            <li key={repayment.id} className="flex items-start gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block tabular-nums font-medium">{rupees(repayment.amount)}</span>
                <span className="block text-[12px] text-[var(--i-muted)]">
                  {[day(repayment.paid_on), methodLabel(repayment.method), repayment.reference]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {repayment.notes ? (
                  <span className="block text-[12px] text-[var(--i-muted)]">{repayment.notes}</span>
                ) : null}
                <span className="block text-[11.5px] text-[var(--i-muted)]">
                  Recorded by {names[repayment.created_by] ?? repayment.created_by}
                </span>
              </span>
              {canEdit ? <DeleteRepayment id={repayment.id} /> : null}
            </li>
          ))}
          {ledger.repaidPayroll > 0 ? (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              {rupees(ledger.repaidPayroll)} repaid through payroll claims.
            </li>
          ) : null}
          {ledger.repayments.length || ledger.repaidPayroll > 0 ? null : (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              <Muted>Nothing repaid yet.</Muted>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function DeleteRepayment({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      aria-label="Delete repayment"
      disabled={busy}
      onClick={() => {
        if (!window.confirm("Delete this repayment? The costs it covered show as owed again.")) return;
        start(async () => {
          const result = await deleteRepayment(id);
          toast(result.ok ? "success" : "error", result.message ?? (result.ok ? "Deleted" : "Couldn't delete"));
          if (result.ok) router.refresh();
        });
      }}
      className="flex size-7 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-rose-600"
    >
      <Trash size={14} />
    </button>
  );
}

function RepaymentDialog({
  people,
  email: fixedEmail,
  owed,
  trigger,
}: {
  people: { value: string; label: string }[];
  email?: string;
  owed?: number;
  trigger: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [saving, start] = useTransition();
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [amount, setAmount] = useState(owed ? String(owed) : "");
  const [paidOn, setPaidOn] = useState(todayKey());
  const [method, setMethod] = useState<RepaymentMethod>("bank");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    start(async () => {
      const result = await recordRepayment({
        email,
        amount: Number(amount.replace(/[,₹\s]/g, "")),
        paid_on: paidOn,
        method,
        reference,
        notes,
      });
      if (!result.ok) {
        setError(result.message ?? "Couldn't save.");
        return;
      }
      toast("success", result.message ?? "Repayment saved");
      setOpen(false);
      setReference("");
      setNotes("");
      router.refresh();
    });
  };

  const label = "mb-1 block text-[12.5px] font-medium text-[var(--i-muted)]";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <form onSubmit={submit}>
            <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
              <Dialog.Title className="text-[15px] font-medium">Record a repayment</Dialog.Title>
              <Dialog.Description className="sr-only">
                Money repaid to someone who paid event costs themselves.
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
            <div className="space-y-3.5 px-5 py-4">
              <div>
                <span className={label}>Repaid to</span>
                {fixedEmail ? (
                  <p className="text-[13.5px]">
                    {people.find((person) => person.value === fixedEmail)?.label ?? fixedEmail}
                    {owed ? <span className="text-[var(--i-muted)]"> · {rupees(owed)} owed</span> : null}
                  </p>
                ) : (
                  <Select value={email} onChange={setEmail} options={people} placeholder="Pick a person" aria-label="Repaid to" />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label>
                  <span className={label}>Amount (₹)</span>
                  <input
                    inputMode="decimal"
                    required
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    className={inputClass()}
                    placeholder="10000"
                  />
                </label>
                <div>
                  <span className={label}>Paid on</span>
                  <DateField value={paidOn} onChange={setPaidOn} max={todayKey()} required aria-label="Paid on" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className={label}>How</span>
                  <Select
                    value={method}
                    onChange={(value) => setMethod(value as RepaymentMethod)}
                    options={REPAYMENT_METHODS.map((item) => ({ value: item.value, label: item.label }))}
                    aria-label="How it was paid"
                  />
                </div>
                <label>
                  <span className={label}>Reference {method === "cash" ? "(optional)" : ""}</span>
                  <input
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    className={inputClass()}
                    placeholder="UTR or UPI transaction id"
                    maxLength={120}
                  />
                </label>
              </div>
              <label className="block">
                <span className={label}>Note (optional)</span>
                <input
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className={inputClass()}
                  placeholder="First part of the hackathon food bill"
                  maxLength={500}
                />
              </label>
              <p className="text-[12px] leading-snug text-[var(--i-muted)]">
                It goes against their oldest unpaid costs first. Costs it fully covers are marked paid; any payroll
                claim drops to what&apos;s still owed.
              </p>
              {error ? <p className="text-[12.5px] text-rose-700 dark:text-rose-300">{error}</p> : null}
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--i-line)] px-5 py-3">
              <Dialog.Close asChild>
                <button type="button" className={buttonClass("ghost")}>
                  Cancel
                </button>
              </Dialog.Close>
              <button type="submit" disabled={saving} className={buttonClass("accent")}>
                {saving ? "Saving…" : "Save repayment"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
