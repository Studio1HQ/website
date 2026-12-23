import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { redirect } from "next/navigation";
import { requireCommunity } from "@/lib/internal/session";
import {
  incomplete,
  loadEvents,
  loadExpenses,
  loadGuestCounts,
  loadHackathonCounts,
  loadSponsors,
  loadSponsorships,
  ownerChoices,
  refOptions,
} from "@/lib/internal/community/data";
import {
  EXPENSE_CATEGORIES,
  formatEventDate,
  formatTotals,
  inCurrency,
  sumMoney,
  todayKey,
  type Expense,
  type Sponsorship,
} from "@/lib/internal/community/schema";
import { bestAmount, budgetBreakdown } from "@/lib/internal/community/budget";
import { needsVoucher } from "@/lib/internal/community/event-claims";
import { loadCostClaims, type CostClaimState } from "@/lib/internal/community/event-claims-sync";
import { listPeople } from "@/lib/internal/team/people";
import {
  loadClaimAmounts,
  loadMonthBudgets,
  loadRepayments,
} from "@/lib/internal/community/repayments-sync";
import {
  costDay,
  exportRanges,
  ledgers as personLedgers,
  statusOf,
} from "@/lib/internal/community/repayments";
import { OwedToPeople } from "@/components/internal/community/repayments";
import {
  MonthBudgets,
  type MonthRow,
} from "@/components/internal/community/month-budgets";
import { displayName, monthLabel } from "@/lib/internal/team/shared";
import {
  costPerHead,
  costTotals,
  eventStarts,
  moneyByEvent,
  moneyYear,
  one,
  subtractMoney,
  turnouts,
} from "@/lib/internal/community/stats";
import { seesMoney } from "@/lib/internal/community/visibility";
import { Card, CardTitle, PageHeader } from "@/components/internal/ui";
import {
  ExpenseList,
  SponsorshipList,
} from "@/components/internal/community/lists";
import {
  DueDate,
  LinkTabs,
  LoadNotice,
  Meter,
  MigrationNotice,
  Muted,
  RowLink,
  Stat,
  Table,
  rowClass,
} from "@/components/internal/community/ui";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Budget" };

export default async function BudgetPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireCommunity(), searchParams]);
  // The whole page is money: managers and admins only. Before any read.
  if (!seesMoney(staff.community)) redirect("/community");
  const canEdit = staff.community === "manager";
  const [
    events,
    expenses,
    sponsorships,
    sponsors,
    guestCounts,
    hackathonCounts,
    refs,
    owners,
    people,
    costClaims,
    repayments,
    claimAmounts,
    monthBudgets,
  ] = await Promise.all([
    loadEvents(staff.community),
    loadExpenses(staff.community),
    loadSponsorships(staff.community),
    loadSponsors(staff.community),
    loadGuestCounts(),
    loadHackathonCounts(),
    refOptions(["event", "sponsor"]),
    canEdit ? ownerChoices() : Promise.resolve([]),
    listPeople(),
    loadCostClaims(),
    loadRepayments(),
    loadClaimAmounts(),
    loadMonthBudgets(),
  ]);
  // Who paid a cost from their own pocket, by name.
  const payerNames = Object.fromEntries(
    (people.ok ? people.people : []).map((person) => [person.email, displayName(person)]),
  );
  const today = todayKey();

  const header = (
    <PageHeader
      eyebrow="Community"
      title="Budget"
      description="What each event was expected to cost against its final cost, what's still to pay, and sponsorship money coming in."
    />
  );
  if (!events.ok || !expenses.ok || !sponsorships.ok) {
    const failed = [events, expenses, sponsorships].find(
      (result) => !result.ok,
    );
    return (
      <>
        {header}
        <MigrationNotice
          message={failed && !failed.ok ? failed.message : undefined}
        />
      </>
    );
  }

  const starts = eventStarts(events.rows);
  const yearOf = (line: Expense | Sponsorship) => moneyYear(line, starts);
  const years = [
    ...new Set([
      today.slice(0, 4),
      ...expenses.rows.map(yearOf),
      ...sponsorships.rows.map(yearOf),
    ]),
  ]
    .sort()
    .reverse();
  const year = years.includes(one(params.year) ?? "")
    ? one(params.year)!
    : one(params.year) === "all"
      ? "all"
      : today.slice(0, 4);
  const inYear = <T extends Expense | Sponsorship>(line: T) =>
    year === "all" || yearOf(line) === year;
  const costs = expenses.rows.filter(inYear);
  const deals = sponsorships.rows.filter(inYear);
  const periodEvents = events.rows.filter(
    (event) =>
      event.status !== "cancelled" &&
      (year === "all" || (event.starts_on ?? today).slice(0, 4) === year),
  );

  const byEvent = moneyByEvent(costs, deals);
  const turnout = turnouts(
    periodEvents,
    guestCounts.ok ? guestCounts.rows : [],
    hackathonCounts.ok ? hackathonCounts.rows : [],
    today,
  );
  // Limits of events already held, apart from those still to come: adding
  // an upcoming event's limit to what's been spent so far misleads.
  const held = (event: (typeof periodEvents)[number]) => (event.starts_on ?? today) <= today;
  const budgetHeld = sumMoney(
    periodEvents.filter(held).map((event) => ({ amount: event.budget, currency: event.currency })),
  );
  const budgetAhead = sumMoney(
    periodEvents.filter((event) => !held(event)).map((event) => ({ amount: event.budget, currency: event.currency })),
  );
  const spent = costTotals(costs, ["to_pay", "paid"]);
  const planned = costTotals(costs, ["planned"]);
  const toPay = costs
    .filter((line) => line.status === "to_pay")
    .sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"));
  const income = sumMoney(deals.filter((line) => line.status !== "cancelled"));
  const received = sumMoney(deals.filter((line) => line.status === "paid"));
  const toCollect = deals
    .filter((line) => line.status === "pledged" || line.status === "invoiced")
    .sort((a, b) => (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"));
  const net = subtractMoney(income, spent);
  // Every spend needs its voucher: the bill, invoice or a screenshot.
  const noVoucher = costs
    .filter(needsVoucher)
    .sort((a, b) => (b.paid_on ?? b.due_on ?? "").localeCompare(a.paid_on ?? a.due_on ?? ""));
  const sponsorNames = Object.fromEntries(
    (sponsors.ok ? sponsors.rows : []).map((sponsor) => [
      sponsor.id,
      sponsor.name,
    ]),
  );
  const eventNames = Object.fromEntries(
    events.rows.map((event) => [event.id, event.name]),
  );

  // Spend per category, in rupees for the bars.
  const categories = EXPENSE_CATEGORIES.map((category) => ({
    ...category,
    total: sumMoney(
      costs
        .filter((line) => line.category === category.value)
        .map((line) => ({ amount: bestAmount(line), currency: line.currency })),
    ),
  }))
    .filter((category) => Object.keys(category.total).length)
    .sort((a, b) => inCurrency(b.total) - inCurrency(a.total));
  const topCategory = Math.max(
    1,
    ...categories.map((category) => inCurrency(category.total)),
  );

  const costsByEvent = new Map<string, Expense[]>();
  for (const line of costs) {
    if (!line.event_id) continue;
    costsByEvent.set(line.event_id, [
      ...(costsByEvent.get(line.event_id) ?? []),
      line,
    ]);
  }
  const eventRows = periodEvents
    .map((event) => ({
      event,
      money: byEvent.get(event.id),
      plan: budgetBreakdown(costsByEvent.get(event.id) ?? [], event.currency),
      numbers: turnout.get(event.id)!,
    }))
    .filter(({ event, money }) => event.budget !== null || money)
    .sort((a, b) =>
      (b.event.starts_on ?? "9999").localeCompare(a.event.starts_on ?? "9999"),
    );
  const general = byEvent.get("general");
  // Who's owed what is a running balance, so it's across all years.
  const owedLedgers = personLedgers(
    expenses.rows,
    repayments.ok ? repayments.repayments : [],
    repayments.ok ? repayments.lines : [],
    claimAmounts,
  );
  // The community budget month by month, for the year picked (this year
  // when looking at all time). In rupees: the budget is set in rupees.
  const budgetYear = year === "all" ? today.slice(0, 4) : year;
  const monthRows: MonthRow[] = Array.from({ length: 12 }, (_, index) => {
    const month = `${budgetYear}-${String(index + 1).padStart(2, "0")}`;
    const inMonth = (day: string | null | undefined) =>
      (day ?? "").slice(0, 7) === month;
    const rupeesOf = (amount: number | null | undefined, currency: string) =>
      currency === "INR" ? (amount ?? 0) : 0;
    return {
      month,
      budget: monthBudgets.budgets[month] ?? null,
      events: events.rows
        .filter(
          (event) => event.status !== "cancelled" && inMonth(event.starts_on),
        )
        .reduce(
          (sum, event) => sum + rupeesOf(event.budget, event.currency),
          0,
        ),
      spent: expenses.rows
        .filter(
          (line) =>
            (line.status === "to_pay" || line.status === "paid") &&
            inMonth(costDay(line)),
        )
        .reduce(
          (sum, line) => sum + rupeesOf(bestAmount(line), line.currency),
          0,
        ),
      paidOut: (repayments.ok ? repayments.repayments : [])
        .filter(
          (payment) => statusOf(payment) === "paid" && inMonth(payment.paid_on),
        )
        .reduce(
          (sum, payment) =>
            sum + rupeesOf(payment.amount, payment.currency ?? "INR"),
          0,
        ),
    };
  });
  const activePeople = (people.ok ? people.people : [])
    .filter((person) => person.active !== false)
    .map((person) => ({ value: person.email, label: displayName(person) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <>
      {header}
      <LoadNotice
        show={incomplete(
          events,
          expenses,
          sponsorships,
          sponsors,
          guestCounts,
          hackathonCounts,
        )}
      />
      <LinkTabs
        active={year}
        items={[
          ...years.map((item) => ({
            key: item,
            label: item === today.slice(0, 4) ? `This year (${item})` : item,
            href: `/community/budget?year=${item}`,
          })),
          {
            key: "all",
            label: "All time",
            href: "/community/budget?year=all",
          },
        ]}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Spent"
          value={formatTotals(spent)}
          note={[
            `${formatTotals(budgetHeld)} budget for events held`,
            Object.keys(budgetAhead).length ? `${formatTotals(budgetAhead)} for upcoming` : "",
            Object.keys(planned).length ? `${formatTotals(planned)} more planned` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Stat
          label="To pay"
          value={formatTotals(sumMoney(toPay))}
          note={`${toPay.length} ${toPay.length === 1 ? "bill" : "bills"} owed`}
          accent={toPay.length > 0}
        />
        <Stat
          label="Sponsorship"
          value={formatTotals(income)}
          note={`${formatTotals(received)} received`}
        />
        <Stat
          label="Net"
          value={formatTotals(net)}
          note={
            inCurrency(net) >= 0
              ? "Sponsorship covers the spend"
              : "Spend beyond sponsorship"
          }
        />
      </div>

      <OwedToPeople
        ledgers={owedLedgers}
        names={payerNames}
        eventNames={eventNames}
        events={events.rows
          .filter((event) => event.status !== "cancelled")
          .sort((a, b) => (b.starts_on ?? "").localeCompare(a.starts_on ?? ""))
          .map((event) => ({ value: event.id, label: event.name }))}
        people={activePeople}
        canEdit={canEdit}
        missing={!repayments.ok && repayments.missing}
        exports={exportRanges(today).map((range) => ({
          key: range.key,
          label: range.label,
          href: `/community/budget/ledger?range=${range.key}`,
        }))}
      />

      <MonthBudgets
        year={budgetYear}
        rows={monthRows}
        canEdit={canEdit}
        missing={!monthBudgets.ok && monthBudgets.missing}
      />

      <Card className="mb-5">
        <CardTitle>Events</CardTitle>
        {eventRows.length || general ? (
          <Table
            head={
              <>
                <th>Event</th>
                <th>Expected</th>
                <th>Final</th>
                <th className="w-40">Of the limit</th>
                <th>Sponsorship</th>
                <th>Net</th>
                <th>Per attendee</th>
              </>
            }
          >
            {eventRows.map(({ event, money, plan, numbers }) => {
              const used = plan.total.forecast;
              const perHead = money
                ? costPerHead(money.spent, numbers.attended, event.currency)
                : null;
              const eventNet = subtractMoney(
                money?.income ?? {},
                money?.spent ?? {},
              );
              return (
                <tr key={event.id} className={rowClass}>
                  <td className="max-w-[18rem]">
                    <RowLink
                      href={`/community/events/${event.id}`}
                      sub={formatEventDate(
                        event.starts_on,
                        event.ends_on,
                        today,
                      )}
                    >
                      {event.name}
                    </RowLink>
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {plan.fixed.lines.length || plan.variable.lines.length ? (
                      <>
                        {formatTotals({ [event.currency]: plan.total.expected })}
                        <span className="block text-[12px] text-[var(--i-muted)]">
                          {formatTotals({ [event.currency]: plan.fixed.expected })}{" "}
                          fixed ·{" "}
                          {formatTotals({ [event.currency]: plan.variable.expected })}{" "}
                          variable
                        </span>
                      </>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {plan.fixed.lines.length || plan.variable.lines.length ? (
                      <>
                        <span
                          className={cn(
                            plan.difference > 0.004 &&
                              "text-rose-600 dark:text-rose-300",
                          )}
                        >
                          {formatTotals({ [event.currency]: plan.total.forecast })}
                        </span>
                        <span className="block text-[12px] text-[var(--i-muted)]">
                          {plan.total.waiting
                            ? `${plan.total.waiting} still estimated`
                            : "All costs final"}
                        </span>
                      </>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td>
                    {event.budget ? (
                      <span className="flex items-center gap-2">
                        <span className="w-20">
                          <Meter value={used} max={event.budget} />
                        </span>
                        <span
                          className={cn(
                            "text-[12px] tabular-nums",
                            used > event.budget
                              ? "text-rose-600 dark:text-rose-300"
                              : "text-[var(--i-muted)]",
                          )}
                        >
                          {Math.round((used / event.budget) * 100)}%
                        </span>
                      </span>
                    ) : (
                      <Muted>No limit</Muted>
                    )}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {formatTotals(money?.income ?? {}, "—")}
                  </td>
                  <td
                    className={cn(
                      "whitespace-nowrap tabular-nums",
                      inCurrency(eventNet, event.currency) < 0 &&
                        "text-[var(--i-muted)]",
                    )}
                  >
                    {formatTotals(eventNet)}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {perHead ? (
                      formatTotals({ [event.currency]: perHead })
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                </tr>
              );
            })}
            {general ? (
              <tr className={rowClass}>
                <td>
                  <span className="font-medium">General</span>
                  <span className="block text-[12px] text-[var(--i-muted)]">
                    Not for one event
                  </span>
                </td>
                <td>
                  <Muted>—</Muted>
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {formatTotals(general.spent)}
                </td>
                <td>
                  <Muted>
                    {Object.keys(general.planned).length
                      ? `${formatTotals(general.planned)} planned`
                      : "—"}
                  </Muted>
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {formatTotals(general.income, "—")}
                </td>
                <td className="whitespace-nowrap tabular-nums">
                  {formatTotals(subtractMoney(general.income, general.spent))}
                </td>
                <td>
                  <Muted>—</Muted>
                </td>
              </tr>
            ) : null}
          </Table>
        ) : (
          <p className="px-5 py-6 text-[13px] text-[var(--i-muted)]">
            No budgets or costs {year === "all" ? "yet" : `in ${year}`}. Add
            an event&apos;s costs on its page to track them here.
          </p>
        )}
      </Card>

      {noVoucher.length ? (
        <Card className="mb-5">
          <CardTitle>
            Missing vouchers
            <span className="ml-2 rounded-full bg-amber-100 px-1.5 text-[11px] font-medium leading-[18px] tabular-nums text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              {noVoucher.length}
            </span>
          </CardTitle>
          <p className="px-5 pt-1 text-[12.5px] text-[var(--i-muted)]">
            Spent or owed with no bill, invoice or screenshot. Every spend needs one: open the cost and add it.
          </p>
          <ul className="divide-y divide-[var(--i-line)]">
            {noVoucher.map((line) => (
              <li key={line.id}>
                <Link
                  href={line.event_id ? `/community/events/${line.event_id}` : "/community/budget"}
                  className="flex items-center gap-3 px-5 py-2.5 text-[13px] hover:bg-[var(--i-hover)]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{line.description}</span>
                    <span className="block truncate text-[12px] text-[var(--i-muted)]">
                      {[
                        line.event_id ? eventNames[line.event_id] : "General",
                        line.paid_by ? `paid by ${payerNames[line.paid_by] ?? line.paid_by}` : line.vendor,
                        line.status === "paid" ? "Paid" : "To pay",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {formatTotals({ [line.currency]: bestAmount(line) ?? 0 })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <CardTitle>To pay</CardTitle>
          {toPay.length ? (
            <ul className="divide-y divide-[var(--i-line)]">
              {toPay.slice(0, 8).map((line) => (
                <li
                  key={line.id}
                  className="flex items-center gap-3 px-5 py-2.5 text-[13px]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{line.description}</span>
                    <span className="block truncate text-[12px] text-[var(--i-muted)]">
                      {[
                        line.paid_by
                          ? `Owed to ${payerNames[line.paid_by] ?? line.paid_by} · ${payrollState(costClaims.get(line.id))}`
                          : line.vendor,
                        line.event_id ? eventNames[line.event_id] : "General",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block tabular-nums">
                      {formatTotals({ [line.currency]: bestAmount(line) ?? 0 })}
                    </span>
                    <DueDate day={line.due_on} today={today} quiet />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-[13px] text-[var(--i-muted)]">
              Nothing owed.
            </p>
          )}
        </Card>
        <Card>
          <CardTitle>To collect</CardTitle>
          {toCollect.length ? (
            <ul className="divide-y divide-[var(--i-line)]">
              {toCollect.slice(0, 8).map((line) => (
                <li key={line.id}>
                  <Link
                    href={`/community/sponsors/${line.sponsor_id}`}
                    className="flex items-center gap-3 px-5 py-2.5 text-[13px] hover:bg-[var(--i-hover)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">
                        {sponsorNames[line.sponsor_id] ?? "Sponsor"}
                      </span>
                      <span className="block truncate text-[12px] text-[var(--i-muted)]">
                        {[
                          line.status === "invoiced"
                            ? `Invoiced${line.invoice_ref ? ` ${line.invoice_ref}` : ""}`
                            : "Committed",
                          line.event_id ? eventNames[line.event_id] : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block tabular-nums">
                        {line.amount !== null
                          ? formatTotals({ [line.currency]: line.amount })
                          : "In kind"}
                      </span>
                      <DueDate day={line.due_on} today={today} quiet />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-[13px] text-[var(--i-muted)]">
              Nothing waiting to come in.
            </p>
          )}
        </Card>
        <Card>
          <CardTitle>Spend by category</CardTitle>
          {categories.length ? (
            <ul className="space-y-2.5 px-5 py-4">
              {categories.map((category) => (
                <li key={category.value} className="text-[13px]">
                  <span className="flex justify-between gap-3">
                    <span>{category.label}</span>
                    <span className="tabular-nums text-[var(--i-muted)]">
                      {formatTotals(category.total)}
                    </span>
                  </span>
                  <span className="mt-1 block">
                    <Meter
                      value={inCurrency(category.total)}
                      max={topCategory}
                      label={`${category.label}: ${formatTotals(category.total)}`}
                    />
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-6 text-[13px] text-[var(--i-muted)]">
              No expenses yet.
            </p>
          )}
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <ExpenseList
          expenses={costs}
          eventNames={eventNames}
          canEdit={canEdit}
          refs={refs}
          owners={owners}
          payerNames={payerNames}
          title={`All expenses (${costs.length})`}
        />
        <SponsorshipList
          sponsorships={deals}
          sponsorNames={sponsorNames}
          eventNames={eventNames}
          canEdit={canEdit}
          refs={refs}
          title={`All sponsorships (${deals.length})`}
        />
      </div>
    </>
  );
}

/** Where a teammate's repayment stands in payroll. */
function payrollState(claim: CostClaimState | undefined) {
  if (!claim) return "pay it under Payments to people";
  if (claim.status === "approved" && claim.month)
    return `in the ${monthLabel(claim.month)} payslip`;
  if (claim.status === "paid") return "repaid";
  if (claim.status === "rejected") return "claim rejected";
  return "waiting for approval in Payroll";
}
