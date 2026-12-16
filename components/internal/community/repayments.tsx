"use client";

import {
  useMemo,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { DateField } from "@/components/internal/pickers";
import { Select } from "@/components/internal/select";
import { CaretDown, DownloadSimple, Plus, Trash, X } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { Card, buttonClass, inputClass } from "@/components/internal/ui";
import {
  deleteRepayment as deleteRepaymentAction,
  payPaymentRequest as payPaymentRequestAction,
  recordRepayment as recordRepaymentAction,
  rejectPaymentRequest as rejectPaymentRequestAction,
} from "@/app/internal/(dashboard)/community/actions";
import {
  REPAYMENT_METHODS,
  costDay,
  kindOf,
  methodLabel,
  monthName,
  statusOf,
  type CostStanding,
  type PaymentKind,
  type PersonLedger,
  type Repayment,
  type RepaymentMethod,
} from "@/lib/internal/community/repayments";
import { EXPENSE_CATEGORIES, labelOf, todayKey } from "@/lib/internal/community/schema";
import { cn } from "@/lib/utils";

const recordRepayment = guarded(recordRepaymentAction);
const deleteRepayment = guarded(deleteRepaymentAction);
const payPaymentRequest = guarded(payPaymentRequestAction);
const rejectPaymentRequest = guarded(rejectPaymentRequestAction);

type Option = { value: string; label: string };

export const rupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const day = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${value.slice(0, 10)}T00:00:00Z`),
      )
    : "—";

const thisMonth = () => todayKey().slice(0, 7);

const COST_STATE: Record<
  CostStanding["state"],
  { label: string; tone: string }
> = {
  owed: { label: "Owed", tone: "text-rose-700 dark:text-rose-300" },
  part: { label: "Partly paid", tone: "text-amber-700 dark:text-amber-300" },
  repaid: { label: "Paid", tone: "text-emerald-700 dark:text-emerald-300" },
  unrecorded: {
    label: "Marked paid, no payment on record",
    tone: "text-amber-700 dark:text-amber-300",
  },
};

const PAYMENT_STATE = {
  requested: {
    label: "Requested",
    tone: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200",
  },
  scheduled: {
    label: "In payroll",
    tone: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-200",
  },
  paid: {
    label: "Paid",
    tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200",
  },
  rejected: {
    label: "Turned down",
    tone: "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-stone-300",
  },
} as const;

function Chip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 text-[11.5px] font-medium leading-[20px]",
        className,
      )}
    >
      {children}
    </span>
  );
}

function TagList({
  tags,
  onPick,
}: {
  tags?: string[] | null;
  onPick?: (tag: string) => void;
}) {
  if (!tags?.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <button
          key={tag}
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onPick?.(tag);
          }}
          className="rounded-full border border-[var(--i-line)] px-1.5 text-[11px] leading-[18px] text-[var(--i-muted)] hover:border-[var(--i-line-strong)] hover:text-[var(--i-ink)]"
        >
          #{tag}
        </button>
      ))}
    </span>
  );
}

/**
 * Everyone who paid for events themselves or got money for them: upfront
 * money given, costs they paid, every payment (direct or through payroll),
 * and what's still owed or still in hand, to the rupee.
 */
export function OwedToPeople({
  ledgers,
  names,
  eventNames,
  events,
  people,
  canEdit,
  missing,
  exports,
}: {
  ledgers: PersonLedger[];
  names: Record<string, string>;
  eventNames: Record<string, string>;
  events: Option[];
  people: Option[];
  canEdit: boolean;
  /** The payments migrations haven't run: costs show, but payments can't be logged. */
  missing: boolean;
  exports: { key: string; label: string; href: string }[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const nameOf = (email: string) => names[email] ?? email;
  const sum = (pick: (ledger: PersonLedger) => number) =>
    ledgers.reduce((total, ledger) => total + pick(ledger), 0);
  const owed = sum((ledger) => ledger.owed);
  const advance = sum((ledger) => ledger.advance);
  const scheduled = sum((ledger) => ledger.scheduled);
  const unrecorded = sum((ledger) => ledger.unrecorded);
  const requests = ledgers.flatMap((ledger) =>
    ledger.payments.filter((payment) => statusOf(payment) === "requested"),
  );
  const allTags = useMemo(
    () =>
      [
        ...new Set(
          ledgers.flatMap((ledger) => [
            ...ledger.payments.flatMap((payment) => payment.tags ?? []),
            ...ledger.costs.flatMap((standing) => standing.cost.tags ?? []),
          ]),
        ),
      ].sort(),
    [ledgers],
  );
  const shared = { names, eventNames, events, people, canEdit, onTag: setTag };

  return (
    <Card className="mb-5 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0 max-w-2xl">
          <h2 className="text-[14.5px] font-medium">Payments to people</h2>
          <p className="mt-1 text-[12.5px] leading-snug text-[var(--i-muted)]">
            Upfront money given for events, costs people paid themselves, and
            every payment to them, directly or through payroll. Upfront money is
            used up by the costs they add later.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ExportMenu exports={exports} />
          {canEdit && !missing ? (
            <>
              <PaymentDialog
                {...shared}
                mode="request"
                trigger={
                  <button
                    type="button"
                    className={buttonClass("secondary", "sm")}
                  >
                    Log a request
                  </button>
                }
              />
              <PaymentDialog
                {...shared}
                mode="pay"
                trigger={
                  <button type="button" className={buttonClass("accent", "sm")}>
                    <Plus size={14} /> Pay someone
                  </button>
                }
              />
            </>
          ) : null}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden border-y border-[var(--i-line)] bg-[var(--i-line)] sm:grid-cols-4">
        {[
          {
            label: "Still owed to people",
            value: owed,
            tone: owed > 0.004 ? "text-rose-700 dark:text-rose-300" : "",
          },
          { label: "Upfront money in hand", value: advance, tone: "" },
          { label: "Going out with payroll", value: scheduled, tone: "" },
          {
            label: "Requested",
            value: requests.reduce(
              (total, payment) => total + payment.amount,
              0,
            ),
            tone: "",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="min-w-0 bg-[var(--i-panel)] px-5 py-3"
          >
            <p className="text-[12px] text-[var(--i-muted)]">{item.label}</p>
            <p
              className={cn(
                "mt-1 text-[17px] font-medium tabular-nums",
                item.tone,
              )}
            >
              {rupees(item.value)}
            </p>
          </div>
        ))}
      </div>

      {missing ? (
        <p className="mx-5 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 [overflow-wrap:anywhere] dark:bg-amber-500/10 dark:text-amber-200">
          Logging payments needs
          supabase/migrations/20261216120000_event_cost_repayments.sql and
          20261216140000_upfront_payments_budgets_tags.sql run in Supabase.
        </p>
      ) : null}
      {unrecorded > 0.004 ? (
        <p className="mx-5 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {rupees(unrecorded)} of costs are marked paid with no payment on
          record. Log how each was paid so the books balance.
        </p>
      ) : null}

      {requests.length ? (
        <div className="px-5 pt-4">
          <p className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-[var(--i-muted)]">
            Waiting for a decision
          </p>
          <ul className="divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)]">
            {requests.map((payment) => (
              <li
                key={payment.id}
                className="flex flex-wrap items-center gap-3 px-3 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">
                    {nameOf(payment.person_email)} · {rupees(payment.amount)}
                  </span>
                  <PaymentMeta
                    payment={payment}
                    eventNames={eventNames}
                    onTag={setTag}
                  />
                </span>
                {canEdit ? (
                  <span className="flex gap-2">
                    <RejectRequest id={payment.id} />
                    <PaymentDialog
                      {...shared}
                      mode="settle"
                      request={payment}
                      trigger={
                        <button
                          type="button"
                          className={buttonClass("accent", "sm")}
                        >
                          Pay
                        </button>
                      }
                    />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {allTags.length ? (
        <div className="flex flex-wrap items-center gap-1.5 px-5 pt-4">
          <span className="mr-1 text-[12px] text-[var(--i-muted)]">Tags</span>
          {allTags.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTag(tag === item ? null : item)}
              className={cn(
                "rounded-full border px-2 text-[12px] leading-[22px]",
                tag === item
                  ? "border-[var(--i-ink)] bg-[var(--i-ink)] text-[var(--i-panel)]"
                  : "border-[var(--i-line)] text-[var(--i-muted)] hover:text-[var(--i-ink)]",
              )}
            >
              #{item}
            </button>
          ))}
        </div>
      ) : null}

      {tag ? (
        <TagView
          tag={tag}
          ledgers={ledgers}
          names={names}
          eventNames={eventNames}
          onClose={() => setTag(null)}
        />
      ) : ledgers.length ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead>
              <tr className="border-y border-[var(--i-line)] text-left text-[12px] text-[var(--i-muted)]">
                <th className="px-5 py-2 font-medium">Person</th>
                <th className="px-3 py-2 text-right font-medium">They paid</th>
                <th className="px-3 py-2 text-right font-medium">
                  Paid to them
                </th>
                <th className="px-3 py-2 text-right font-medium">
                  Upfront left
                </th>
                <th className="px-3 py-2 text-right font-medium">Still owed</th>
                <th className="px-3 py-2 font-medium">Paid up to</th>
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
                          className={cn(
                            "shrink-0 text-[var(--i-muted)] transition-transform",
                            !expanded && "-rotate-90",
                          )}
                        />
                        {nameOf(ledger.email)}
                      </span>
                      <span className="block pl-[22px] text-[12px] text-[var(--i-muted)]">
                        {ledger.costs.length}{" "}
                        {ledger.costs.length === 1 ? "cost" : "costs"} ·{" "}
                        {ledger.payments.length}{" "}
                        {ledger.payments.length === 1 ? "payment" : "payments"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{rupees(ledger.fronted)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {rupees(ledger.paid + ledger.repaidPayroll)}
                      {ledger.scheduled > 0 ? (
                        <span className="block text-[12px] text-[var(--i-muted)]">
                          +{rupees(ledger.scheduled)} in payroll
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {rupees(ledger.advance)}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-2.5 text-right font-medium tabular-nums",
                        ledger.owed > 0.004 && "text-rose-700 dark:text-rose-300",
                      )}
                    >
                      {rupees(ledger.owed)}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--i-muted)]">
                      {ledger.settledThrough
                        ? `Costs to ${day(ledger.settledThrough)}`
                        : ledger.costs.length
                          ? "Nothing yet"
                          : "—"}
                      {ledger.lastPaid ? (
                        <span className="block text-[12px]">
                          Last paid {day(ledger.lastPaid)}
                        </span>
                      ) : null}
                    </td>
                    <td
                      className="px-5 py-2.5 text-right"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {canEdit && !missing ? (
                        <PaymentDialog
                          {...shared}
                          mode="pay"
                          email={ledger.email}
                          owed={ledger.owed}
                          trigger={
                            <button
                              type="button"
                              className={buttonClass("secondary", "sm")}
                            >
                              Pay
                            </button>
                          }
                        />
                      ) : null}
                    </td>
                  </tr>
                  {expanded ? (
                    <tr>
                      <td colSpan={7} className="px-5 pb-4 pt-1">
                        <PersonDetail
                          ledger={ledger}
                          eventNames={eventNames}
                          names={names}
                          canEdit={canEdit}
                          onTag={setTag}
                        />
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
          No one has paid for an event or been given money for one yet. When a
          cost says who paid it, or you pay someone upfront, it shows here.
        </p>
      )}
    </Card>
  );
}

function ExportMenu({
  exports,
}: {
  exports: { key: string; label: string; href: string }[];
}) {
  return (
    <details className="relative">
      <summary
        className={cn(
          buttonClass("secondary", "sm"),
          "cursor-pointer list-none [&::-webkit-details-marker]:hidden",
        )}
      >
        <DownloadSimple size={14} /> Export ledger
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-[var(--i-line)] bg-[var(--i-panel)] py-1 shadow-[var(--i-shadow-pop)]">
        {exports.map((item) => (
          <a
            key={item.key}
            href={item.href}
            className="block px-3 py-2 text-[13px] hover:bg-[var(--i-hover)]"
          >
            {item.label}
          </a>
        ))}
      </div>
    </details>
  );
}

function PaymentMeta({
  payment,
  eventNames,
  onTag,
}: {
  payment: Repayment;
  eventNames: Record<string, string>;
  onTag?: (tag: string) => void;
}) {
  const status = statusOf(payment);
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--i-muted)]">
      <Chip className={PAYMENT_STATE[status].tone}>
        {status === "scheduled" && payment.payroll_month
          ? `${monthName(payment.payroll_month.slice(0, 7))} payroll`
          : PAYMENT_STATE[status].label}
      </Chip>
      <span>{kindOf(payment) === "advance" ? "Upfront" : "Repayment"}</span>
      {payment.purpose ? (
        <span className="[overflow-wrap:anywhere]">{payment.purpose}</span>
      ) : null}
      {payment.event_id ? (
        <span>{eventNames[payment.event_id] ?? "Event"}</span>
      ) : null}
      {payment.for_month ? (
        <span>for {monthName(payment.for_month)}</span>
      ) : null}
      <TagList tags={payment.tags} onPick={onTag} />
    </span>
  );
}

function PersonDetail({
  ledger,
  eventNames,
  names,
  canEdit,
  onTag,
}: {
  ledger: PersonLedger;
  eventNames: Record<string, string>;
  names: Record<string, string>;
  canEdit: boolean;
  onTag: (tag: string) => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="min-w-0">
        <p className="mb-1.5 mt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--i-muted)]">
          What they paid
        </p>
        <ul className="divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)]">
          {ledger.costs.map((standing) => (
            <CostRow
              key={standing.cost.id}
              standing={standing}
              eventNames={eventNames}
              onTag={onTag}
            />
          ))}
          {ledger.costs.length ? null : (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              No costs yet.
            </li>
          )}
        </ul>
      </div>
      <div className="min-w-0">
        <p className="mb-1.5 mt-2 text-[12px] font-medium uppercase tracking-wide text-[var(--i-muted)]">
          Paid to them
        </p>
        <ul className="divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)]">
          {ledger.payments.map((payment) => (
            <li key={payment.id} className="flex items-start gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-medium tabular-nums">
                  {rupees(payment.amount)}{" "}
                  <span className="font-normal text-[var(--i-muted)]">
                    ·{" "}
                    {payment.paid_on
                      ? day(payment.paid_on)
                      : `logged ${day(payment.created_at)}`}
                  </span>
                </span>
                <PaymentMeta
                  payment={payment}
                  eventNames={eventNames}
                  onTag={onTag}
                />
                {statusOf(payment) === "paid" ? (
                  <span className="block text-[12px] text-[var(--i-muted)] [overflow-wrap:anywhere]">
                    {[methodLabel(payment.method), payment.reference]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
                {payment.notes ? (
                  <span className="block text-[12px] text-[var(--i-muted)] [overflow-wrap:anywhere]">
                    {payment.notes}
                  </span>
                ) : null}
                <span className="block text-[11.5px] text-[var(--i-faint)]">
                  Logged by {names[payment.created_by] ?? payment.created_by}
                </span>
              </span>
              {canEdit ? <DeletePayment id={payment.id} /> : null}
            </li>
          ))}
          {ledger.repaidPayroll > 0 ? (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              {rupees(ledger.repaidPayroll)} repaid through older payroll
              claims.
            </li>
          ) : null}
          {ledger.payments.length || ledger.repaidPayroll > 0 ? null : (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              Nothing paid yet.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function CostRow({
  standing,
  eventNames,
  onTag,
  who,
}: {
  standing: CostStanding;
  eventNames: Record<string, string>;
  onTag?: (tag: string) => void;
  who?: string;
}) {
  const cost = standing.cost;
  return (
    <li className="flex items-start gap-3 px-3 py-2">
      <span className="w-[5.5rem] shrink-0 text-[12px] text-[var(--i-muted)]">
        {day(costDay(cost))}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block [overflow-wrap:anywhere]">
          {cost.description}
        </span>
        <span className="block text-[12px] text-[var(--i-muted)] [overflow-wrap:anywhere]">
          {[
            who,
            cost.event_id ? (eventNames[cost.event_id] ?? "Event") : "General",
            labelOf(EXPENSE_CATEGORIES, cost.category),
            cost.vendor,
            cost.receipt_path || cost.receipt_url
              ? "Voucher on file"
              : "No voucher",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <TagList tags={cost.tags} onPick={onTag} />
      </span>
      <span className="shrink-0 text-right">
        <span className="block tabular-nums">{rupees(standing.amount)}</span>
        <span
          className={cn("block text-[12px]", COST_STATE[standing.state].tone)}
        >
          {standing.state === "part"
            ? `${rupees(standing.amount - standing.outstanding)} paid · ${rupees(standing.outstanding)} owed`
            : COST_STATE[standing.state].label}
        </span>
      </span>
    </li>
  );
}

/** Everything tagged one way, across people: what was spent and what was paid out for it. */
function TagView({
  tag,
  ledgers,
  names,
  eventNames,
  onClose,
}: {
  tag: string;
  ledgers: PersonLedger[];
  names: Record<string, string>;
  eventNames: Record<string, string>;
  onClose: () => void;
}) {
  const costs = ledgers.flatMap((ledger) =>
    ledger.costs
      .filter((standing) => standing.cost.tags?.includes(tag))
      .map((standing) => ({ ledger, standing })),
  );
  const payments = ledgers.flatMap((ledger) =>
    ledger.payments
      .filter((payment) => payment.tags?.includes(tag))
      .map((payment) => ({ ledger, payment })),
  );
  const spent = costs.reduce((total, item) => total + item.standing.amount, 0);
  const paid = payments
    .filter((item) => statusOf(item.payment) === "paid")
    .reduce((total, item) => total + item.payment.amount, 0);
  return (
    <div className="px-5 pb-4 pt-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px]">
          <span className="font-medium">#{tag}</span>
          <span className="text-[var(--i-muted)]">
            {" "}
            · {rupees(spent)} paid by people · {rupees(paid)} paid to them
          </span>
        </p>
        <button
          type="button"
          onClick={onClose}
          className={buttonClass("ghost", "sm")}
        >
          Show everyone
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ul className="min-w-0 divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)]">
          {costs.map(({ ledger, standing }) => (
            <CostRow
              key={standing.cost.id}
              standing={standing}
              eventNames={eventNames}
              who={names[ledger.email] ?? ledger.email}
            />
          ))}
          {costs.length ? null : (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              No costs with this tag.
            </li>
          )}
        </ul>
        <ul className="min-w-0 divide-y divide-[var(--i-line)] rounded-lg border border-[var(--i-line)]">
          {payments.map(({ ledger, payment }) => (
            <li key={payment.id} className="px-3 py-2">
              <span className="block font-medium">
                {names[ledger.email] ?? ledger.email} · {rupees(payment.amount)}
              </span>
              <PaymentMeta payment={payment} eventNames={eventNames} />
            </li>
          ))}
          {payments.length ? null : (
            <li className="px-3 py-2 text-[12.5px] text-[var(--i-muted)]">
              No payments with this tag.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

function DeletePayment({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      aria-label="Delete payment"
      disabled={busy}
      onClick={() => {
        if (
          !window.confirm(
            "Delete this payment? Costs it covered show as owed again, and a payroll entry is removed.",
          )
        )
          return;
        start(async () => {
          const result = await deleteRepayment(id);
          toast(result.ok ? "success" : "error", result.message ?? (result.ok ? "Deleted" : "Couldn't delete"));
          if (result.ok) router.refresh();
        });
      }}
      className="flex size-7 shrink-0 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-rose-600"
    >
      <Trash size={14} />
    </button>
  );
}

function RejectRequest({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      className={buttonClass("ghost", "sm")}
      onClick={() => {
        if (!window.confirm("Turn this request down?")) return;
        start(async () => {
          const result = await rejectPaymentRequest(id);
          toast(result.ok ? "success" : "error", result.message ?? "");
          if (result.ok) router.refresh();
        });
      }}
    >
      Turn down
    </button>
  );
}

/**
 * Pay someone (upfront or back), log a request to pay later, or pay a
 * request. Paid directly (with its reference) or into a payroll month.
 */
function PaymentDialog({
  mode,
  people,
  events,
  email: fixedEmail,
  owed,
  request,
  trigger,
}: {
  mode: "pay" | "request" | "settle";
  people: Option[];
  events: Option[];
  email?: string;
  owed?: number;
  request?: Repayment;
  trigger: ReactNode;
  names?: Record<string, string>;
  eventNames?: Record<string, string>;
  canEdit?: boolean;
  onTag?: (tag: string) => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [saving, start] = useTransition();
  const settling = mode === "settle" && request;
  const [email, setEmail] = useState(fixedEmail ?? request?.person_email ?? "");
  const [kind, setKind] = useState<PaymentKind>(owed ? "repayment" : "advance");
  const [amount, setAmount] = useState(
    request ? String(request.amount) : owed ? String(owed) : "",
  );
  const [purpose, setPurpose] = useState("");
  const [eventId, setEventId] = useState("");
  const [forMonth, setForMonth] = useState("");
  const [tags, setTags] = useState("");
  const [method, setMethod] = useState<RepaymentMethod>("bank");
  const [paidOn, setPaidOn] = useState(todayKey());
  const [payrollMonth, setPayrollMonth] = useState(thisMonth());
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const asking = mode === "request";
  const viaPayroll = !asking && method === "payroll";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const money = Number(amount.replace(/[,₹\s]/g, ""));
    start(async () => {
      const pay = {
        amount: money,
        method,
        paid_on: paidOn,
        payroll_month: payrollMonth,
        reference,
      };
      const result = settling
        ? await payPaymentRequest(request.id, pay)
        : await recordRepayment({
            ...pay,
            email,
            kind,
            request: asking,
            purpose,
            event_id: eventId || null,
            for_month: forMonth || null,
            tags: tags
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
            notes,
          });
      if (!result.ok) {
        setError(result.message ?? "Couldn't save.");
        return;
      }
      toast("success", result.message ?? "Saved");
      setOpen(false);
      setReference("");
      setNotes("");
      setPurpose("");
      setTags("");
      router.refresh();
    });
  };

  const label = "mb-1 block text-[12.5px] font-medium text-[var(--i-muted)]";
  const title = settling
    ? "Pay this request"
    : asking
      ? "Log a request for money"
      : "Pay someone";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(560px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
              <Dialog.Title className="text-[15px] font-medium">
                {title}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Money for community spend, paid to a person.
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
            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
              {settling ? (
                <div className="rounded-lg border border-[var(--i-line)] px-3 py-2 text-[13px]">
                  <span className="font-medium">
                    {people.find(
                      (person) => person.value === request.person_email,
                    )?.label ?? request.person_email}
                  </span>
                  <span className="text-[var(--i-muted)]">
                    {" "}
                    asked for {rupees(request.amount)}
                  </span>
                  {request.purpose ? (
                    <span className="block text-[12.5px] text-[var(--i-muted)]">
                      {request.purpose}
                    </span>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className={label}>
                        {asking ? "Who needs it" : "Paid to"}
                      </span>
                      {fixedEmail ? (
                        <p className="text-[13.5px] leading-9">
                          {people.find((person) => person.value === fixedEmail)
                            ?.label ?? fixedEmail}
                        </p>
                      ) : (
                        <Select
                          value={email}
                          onChange={setEmail}
                          options={people}
                          placeholder="Pick a person"
                          aria-label="Person"
                        />
                      )}
                    </div>
                    <div>
                      <span className={label}>What it is</span>
                      <Select
                        value={kind}
                        onChange={(value) => setKind(value as PaymentKind)}
                        options={[
                          {
                            value: "advance",
                            label: "Upfront (before spending)",
                          },
                          { value: "repayment", label: "Paying back costs" },
                        ]}
                        aria-label="What it is"
                      />
                    </div>
                  </div>
                  {owed && kind === "repayment" ? (
                    <p className="-mt-1 text-[12.5px] text-[var(--i-muted)]">
                      {rupees(owed)} is owed to them now.
                    </p>
                  ) : null}
                </>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className={label}>Amount (₹)</span>
                  <input
                    inputMode="decimal"
                    required
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    className={inputClass()}
                    placeholder="15000"
                  />
                  {settling ? (
                    <span className="mt-1 block text-[11.5px] leading-snug text-[var(--i-faint)]">
                      {(() => {
                        const typed = Number(amount.replace(/[,₹\s]/g, ""));
                        const rest = request.amount - typed;
                        return Number.isFinite(typed) && typed > 0 && rest > 0.004
                          ? `₹${Math.round(rest).toLocaleString("en-IN")} stays open as a request.`
                          : "Pay less than asked to keep the rest open.";
                      })()}
                    </span>
                  ) : null}
                </label>
                {settling ? null : (
                  <label>
                    <span className={label}>
                      For {kind === "advance" ? "(required)" : "(optional)"}
                    </span>
                    <input
                      value={purpose}
                      onChange={(event) => setPurpose(event.target.value)}
                      className={inputClass()}
                      placeholder={
                        kind === "advance"
                          ? "January campus events"
                          : "December costs"
                      }
                      maxLength={160}
                    />
                  </label>
                )}
              </div>

              {settling ? null : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <span className={label}>Event (optional)</span>
                    <Select
                      value={eventId}
                      onChange={setEventId}
                      options={[{ value: "", label: "Any event" }, ...events]}
                      aria-label="Event"
                    />
                  </div>
                  <label>
                    <span className={label}>
                      Month it&apos;s for (optional)
                    </span>
                    <input
                      type="month"
                      value={forMonth}
                      onChange={(event) => setForMonth(event.target.value)}
                      className={inputClass()}
                    />
                  </label>
                </div>
              )}

              {settling ? null : (
                <label className="block">
                  <span className={label}>Tags (optional)</span>
                  <input
                    value={tags}
                    onChange={(event) => setTags(event.target.value)}
                    className={inputClass()}
                    placeholder="december, hackathon, travel"
                  />
                </label>
              )}

              {asking ? null : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <span className={label}>How it&apos;s paid</span>
                      <Select
                        value={method}
                        onChange={(value) =>
                          setMethod(value as RepaymentMethod)
                        }
                        options={REPAYMENT_METHODS.map((item) => ({
                          value: item.value,
                          label: item.label,
                        }))}
                        aria-label="How it's paid"
                      />
                    </div>
                    {viaPayroll ? (
                      <label>
                        <span className={label}>Payslip month</span>
                        <input
                          type="month"
                          required
                          value={payrollMonth}
                          onChange={(event) =>
                            setPayrollMonth(event.target.value)
                          }
                          className={inputClass()}
                        />
                      </label>
                    ) : (
                      <div>
                        <span className={label}>Paid on</span>
                        <DateField
                          value={paidOn}
                          onChange={setPaidOn}
                          max={todayKey()}
                          required
                          aria-label="Paid on"
                        />
                      </div>
                    )}
                  </div>
                  {viaPayroll ? (
                    <p className="text-[12.5px] leading-snug text-[var(--i-muted)]">
                      It goes on their {monthName(payrollMonth || thisMonth())}{" "}
                      payslip as an approved expense and counts as paid when
                      that payslip goes out.
                    </p>
                  ) : (
                    <label className="block">
                      <span className={label}>
                        Reference {method === "cash" ? "(optional)" : ""}
                      </span>
                      <input
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                        className={inputClass()}
                        placeholder="UTR or UPI transaction id"
                        maxLength={120}
                      />
                    </label>
                  )}
                </>
              )}

              {settling ? null : (
                <label className="block">
                  <span className={label}>Note (optional)</span>
                  <input
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    className={inputClass()}
                    maxLength={500}
                  />
                </label>
              )}
              <p className="text-[12px] leading-snug text-[var(--i-muted)]">
                {asking
                  ? "Logged as requested. Pay it later, directly or through a payroll month."
                  : "Paid money covers their oldest unpaid costs first (only that event's, if you pick one). What's left stays with them as upfront money for the costs they add later."}
              </p>
              {error ? (
                <p className="text-[12.5px] text-rose-700 [overflow-wrap:anywhere] dark:text-rose-300">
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
                disabled={saving}
                className={buttonClass("accent")}
              >
                {saving
                  ? "Saving…"
                  : asking
                    ? "Log request"
                    : viaPayroll
                      ? "Add to payroll"
                      : "Save payment"}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
