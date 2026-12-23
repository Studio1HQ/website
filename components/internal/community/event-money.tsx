import Link from "@/components/internal/link";
import { Card, CardTitle, buttonClass } from "@/components/internal/ui";
import { DownloadSimple } from "@/components/internal/icons";
import { Meter } from "@/components/internal/community/ui";
import { bestAmount } from "@/lib/internal/community/budget";
import {
  ledgers,
  monthName,
  statusOf,
  type ClaimPaid,
  type Repayment,
  type RepaymentLine,
} from "@/lib/internal/community/repayments";
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type Sponsorship,
} from "@/lib/internal/community/schema";
import { cn } from "@/lib/utils";

/**
 * One event's money at a glance: its limit against what's spent, who
 * paid (Studio1 or a teammate from their own pocket), what's still owed
 * and to whom, upfront money given for it, sponsorship and the net, and
 * where the money went by category. Managers and admins only.
 */
export function EventMoney({
  eventId,
  currency,
  limit,
  costs,
  deals,
  payments,
  lines,
  claims,
  names,
  missing,
}: {
  eventId: string;
  currency: string;
  limit: number | null;
  costs: Expense[];
  deals: Sponsorship[];
  payments: Repayment[];
  lines: RepaymentLine[];
  claims: ReadonlyMap<string, ClaimPaid>;
  names: Record<string, string>;
  missing: boolean;
}) {
  const money = (value: number) =>
    `${currency === "INR" ? "₹" : `${currency} `}${Math.round(value).toLocaleString("en-IN")}`;
  const mine = costs.filter(
    (line) => line.currency === currency && line.status !== "cancelled",
  );
  const sum = (list: Expense[]) =>
    list.reduce((total, line) => total + (bestAmount(line) ?? 0), 0);
  const spentLines = mine.filter(
    (line) => line.status === "paid" || line.status === "to_pay",
  );
  const spent = sum(spentLines);
  const planned = sum(mine.filter((line) => line.status === "planned"));
  const forecast = spent + planned;
  const paidByStudio = sum(
    spentLines.filter((line) => !line.paid_by && line.status === "paid"),
  );
  const vendorsDue = sum(
    spentLines.filter((line) => !line.paid_by && line.status === "to_pay"),
  );
  const fronted = sum(spentLines.filter((line) => line.paid_by));

  // Teammates who paid for this event: what they paid, what's been given
  // back, and what's still owed, on this event's costs only.
  const eventPayments = payments.filter(
    (payment) => payment.event_id === eventId,
  );
  const people = ledgers(
    currency === "INR" ? spentLines : [],
    currency === "INR" ? eventPayments : [],
    lines,
    claims,
  );
  const owed = people.reduce((total, person) => total + person.owed, 0);
  const unrecorded = people.reduce(
    (total, person) => total + person.unrecorded,
    0,
  );
  const upfront = eventPayments.filter(
    (payment) => payment.kind === "advance" && statusOf(payment) === "paid",
  );

  const dealsIn = deals.filter(
    (deal) => deal.currency === currency && deal.status !== "cancelled",
  );
  const pledged = dealsIn.reduce(
    (total, deal) => total + (deal.amount ?? 0),
    0,
  );
  const received = dealsIn
    .filter((deal) => deal.status === "paid")
    .reduce((total, deal) => total + (deal.amount ?? 0), 0);
  const net = pledged - spent;

  const categories = EXPENSE_CATEGORIES.map((category) => ({
    ...category,
    total: sum(mine.filter((line) => line.category === category.value)),
  }))
    .filter((category) => category.total > 0)
    .sort((a, b) => b.total - a.total);
  const top = Math.max(1, ...categories.map((category) => category.total));

  if (!mine.length && !dealsIn.length && limit === null) return null;
  const left = limit === null ? null : limit - forecast;

  return (
    <Card className="min-w-0">
      <CardTitle
        action={
          <span className="flex items-center gap-3">
            <Link
              href="/community/budget"
              className="text-[12.5px] text-[var(--i-muted)] underline-offset-2 hover:text-[var(--i-ink)] hover:underline max-sm:hidden"
            >
              All budgets
            </Link>
            <a
              href={`/community/budget/ledger?event=${eventId}`}
              download
              title="Every cost and payment for this event, with totals by category and tag"
              className={buttonClass("secondary", "sm")}
            >
              <DownloadSimple size={13} /> Export
            </a>
          </span>
        }
      >
        Money overview
      </CardTitle>

      <div className="grid grid-cols-2 gap-x-6 gap-y-4 px-5 pb-4 pt-1 sm:grid-cols-4">
        <Figure
          label="Limit"
          value={limit === null ? "Not set" : money(limit)}
          muted={limit === null}
        />
        <Figure
          label="Spent"
          value={money(spent)}
          note={
            planned ? `${money(planned)} more planned` : "Nothing else planned"
          }
        />
        <Figure
          label={
            left !== null && left < 0 ? "Over the limit" : "Left of the limit"
          }
          value={left === null ? "—" : money(Math.abs(left))}
          tone={left !== null && left < 0 ? "bad" : undefined}
          note={left === null ? "Set a limit with Edit" : "After planned costs"}
        />
        <Figure
          label="Net"
          value={`${net < 0 ? "−" : ""}${money(Math.abs(net))}`}
          tone={net < 0 ? "bad" : "good"}
          note={
            pledged
              ? `${money(received)} of ${money(pledged)} sponsorship in`
              : "No sponsorship"
          }
        />
      </div>
      {limit ? (
        <div className="px-5 pb-4">
          <Meter value={forecast} max={limit} />
        </div>
      ) : null}

      <div className="grid gap-px border-t border-[var(--i-line)] bg-[var(--i-line)] sm:grid-cols-2">
        <section className="min-w-0 bg-[var(--i-panel)] px-5 py-4">
          <h3 className="mb-2.5 text-[12px] font-medium text-[var(--i-muted)]">
            Who paid
          </h3>
          <dl className="space-y-1.5 text-[13px]">
            <Row label="Studio1, settled" value={money(paidByStudio)} />
            <Row
              label="Studio1, still to pay vendors"
              value={money(vendorsDue)}
              tone={vendorsDue ? "warn" : undefined}
            />
            <Row label="Teammates, from their pocket" value={money(fronted)} />
            <Row
              label="Still owed to teammates"
              value={money(owed)}
              tone={owed ? "warn" : undefined}
              strong
            />
          </dl>
          {unrecorded ? (
            <p className="mt-2.5 text-[12px] leading-snug text-amber-700 dark:text-amber-300">
              {money(unrecorded)} is marked paid with no payment recorded
              against it. Log it on the Budget page so the ledger matches.
            </p>
          ) : null}
        </section>
        <section className="min-w-0 bg-[var(--i-panel)] px-5 py-4">
          <h3 className="mb-2.5 text-[12px] font-medium text-[var(--i-muted)]">
            Where it went
          </h3>
          {categories.length ? (
            <ul className="space-y-2">
              {categories.map((category) => (
                <li key={category.value} className="text-[12.5px]">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate">{category.label}</span>
                    <span className="shrink-0 tabular-nums text-[var(--i-muted)]">
                      {money(category.total)}
                    </span>
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[var(--i-hover)]">
                    <span
                      className="block h-full rounded-full bg-[var(--i-accent)]"
                      style={{
                        width: `${Math.max(3, (category.total / top) * 100)}%`,
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-[var(--i-faint)]">No costs yet.</p>
          )}
        </section>
      </div>

      {people.length || upfront.length ? (
        <div className="border-t border-[var(--i-line)]">
          <h3 className="px-5 pb-1 pt-4 text-[12px] font-medium text-[var(--i-muted)]">
            Teammates on this event
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="text-left text-[11.5px] text-[var(--i-muted)]">
                  <th className="px-5 py-1.5 font-medium">Person</th>
                  <th className="px-3 py-1.5 text-right font-medium">
                    They paid
                  </th>
                  <th className="px-3 py-1.5 text-right font-medium">
                    Given back
                  </th>
                  <th className="px-3 py-1.5 text-right font-medium">
                    Upfront for this event
                  </th>
                  <th className="px-5 py-1.5 text-right font-medium">
                    Still owed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--i-line)]">
                {people.map((person) => {
                  const back = person.costs.reduce(
                    (total, item) => total + item.direct + item.payroll,
                    0,
                  );
                  const given = upfront
                    .filter((payment) => payment.person_email === person.email)
                    .reduce((total, payment) => total + payment.amount, 0);
                  return (
                    <tr key={person.email}>
                      <td className="max-w-[14rem] truncate px-5 py-2">
                        {names[person.email] ?? person.email}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {money(person.fronted)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {back ? money(back) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {given ? money(given) : "—"}
                        {person.advance ? (
                          <span className="block text-[11.5px] text-[var(--i-muted)]">
                            {money(person.advance)} unused
                          </span>
                        ) : null}
                      </td>
                      <td
                        className={cn(
                          "px-5 py-2 text-right font-medium tabular-nums",
                          person.owed > 0.004
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-emerald-700 dark:text-emerald-300",
                        )}
                      >
                        {person.owed > 0.004 ? money(person.owed) : "Settled"}
                        {person.scheduled ? (
                          <span className="block text-[11.5px] font-normal text-[var(--i-muted)]">
                            {money(person.scheduled)} in payroll
                            {person.payments.find(
                              (payment) => statusOf(payment) === "scheduled",
                            )?.payroll_month
                              ? ` (${monthName(person.payments.find((payment) => statusOf(payment) === "scheduled")!.payroll_month!.slice(0, 7))})`
                              : ""}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-5 pb-4 pt-2 text-[12px] text-[var(--i-faint)]">
            Pay people, log upfront money and export the ledger on the{" "}
            <Link
              href="/community/budget"
              className="underline underline-offset-2 hover:text-[var(--i-ink)]"
            >
              Budget page
            </Link>
            .
          </p>
        </div>
      ) : missing ? (
        <p className="border-t border-[var(--i-line)] px-5 py-3 text-[12px] text-[var(--i-faint)]">
          Payments to people show here once the payments migration is run.
        </p>
      ) : null}
    </Card>
  );
}

function Figure({
  label,
  value,
  note,
  tone,
  muted,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "good" | "bad";
  muted?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[12px] text-[var(--i-muted)]">{label}</p>
      <p
        className={cn(
          "mt-1 text-[18px] font-medium tabular-nums tracking-tight [overflow-wrap:anywhere]",
          tone === "bad" && "text-rose-700 dark:text-rose-300",
          tone === "good" && "text-emerald-700 dark:text-emerald-300",
          muted && "text-[var(--i-faint)]",
        )}
      >
        {value}
      </p>
      {note ? (
        <p className="mt-0.5 text-[11.5px] leading-snug text-[var(--i-faint)]">
          {note}
        </p>
      ) : null}
    </div>
  );
}

function Row({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: "warn";
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="min-w-0 text-[var(--i-ink-2)]">{label}</dt>
      <dd
        className={cn(
          "shrink-0 tabular-nums",
          strong && "font-medium",
          tone === "warn" && "text-amber-700 dark:text-amber-300",
        )}
      >
        {value}
      </dd>
    </div>
  );
}
