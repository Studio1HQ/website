"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { Card, CardTitle } from "@/components/internal/ui";
import { setMonthBudget as setMonthBudgetAction } from "@/app/internal/(dashboard)/community/actions";
import { monthName } from "@/lib/internal/community/repayments";
import { cn } from "@/lib/utils";

const setMonthBudget = guarded(setMonthBudgetAction);

export type MonthRow = {
  month: string;
  budget: number | null;
  /** Limits of events starting that month. */
  events: number;
  /** Costs spent or owed that month. */
  spent: number;
  /** Money paid to people that month (upfront or back). */
  paidOut: number;
};

const rupees = (value: number) =>
  `₹${Math.round(value).toLocaleString("en-IN")}`;

/**
 * The community budget month by month: what was set aside, what events were
 * given of it, what was spent and paid out, and what's left. A year's
 * budget is its months.
 */
export function MonthBudgets({
  year,
  rows,
  canEdit,
  missing,
}: {
  year: string;
  rows: MonthRow[];
  canEdit: boolean;
  missing: boolean;
}) {
  const total = (pick: (row: MonthRow) => number) =>
    rows.reduce((sum, row) => sum + pick(row), 0);
  const budget = total((row) => row.budget ?? 0);
  const spent = total((row) => row.spent);
  return (
    <Card className="mb-5 min-w-0">
      <CardTitle>Budget by month · {year}</CardTitle>
      <p className="px-5 text-[12.5px] leading-snug text-[var(--i-muted)]">
        Set each month&apos;s community budget. Events are given part of it
        through their limits; spent is every cost that month; paid out is money
        given to people.{" "}
        {budget ? `${rupees(spent)} of ${rupees(budget)} used this year.` : ""}
      </p>
      {missing ? (
        <p className="mx-5 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 [overflow-wrap:anywhere] dark:bg-amber-500/10 dark:text-amber-200">
          Monthly budgets need
          supabase/migrations/20261216140000_upfront_payments_budgets_tags.sql
          run in Supabase.
        </p>
      ) : null}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="border-y border-[var(--i-line)] text-left text-[12px] text-[var(--i-muted)]">
              <th className="px-5 py-2 font-medium">Month</th>
              <th className="px-3 py-2 text-right font-medium">Budget</th>
              <th className="px-3 py-2 text-right font-medium">
                Given to events
              </th>
              <th className="px-3 py-2 text-right font-medium">Spent</th>
              <th className="px-3 py-2 text-right font-medium">
                Paid to people
              </th>
              <th className="px-5 py-2 text-right font-medium">Left</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--i-line)]">
            {rows.map((row) => {
              const left = row.budget === null ? null : row.budget - row.spent;
              return (
                <tr key={row.month}>
                  <td className="px-5 py-2">{monthName(row.month)}</td>
                  <td className="px-3 py-1.5 text-right">
                    <BudgetInput
                      month={row.month}
                      value={row.budget}
                      disabled={!canEdit || missing}
                    />
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2 text-right tabular-nums",
                      row.budget !== null &&
                        row.events > row.budget &&
                        "text-rose-700 dark:text-rose-300",
                    )}
                  >
                    {row.events ? rupees(row.events) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.spent ? rupees(row.spent) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.paidOut ? rupees(row.paidOut) : "—"}
                  </td>
                  <td
                    className={cn(
                      "px-5 py-2 text-right font-medium tabular-nums",
                      left !== null &&
                        left < 0 &&
                        "text-rose-700 dark:text-rose-300",
                    )}
                  >
                    {left === null ? (
                      <span className="font-normal text-[var(--i-faint)]">
                        —
                      </span>
                    ) : (
                      rupees(left)
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[var(--i-line-strong)] font-medium">
              <td className="px-5 py-2.5">Year</td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {budget ? rupees(budget) : "—"}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {rupees(total((row) => row.events))}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {rupees(spent)}
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">
                {rupees(total((row) => row.paidOut))}
              </td>
              <td
                className={cn(
                  "px-5 py-2.5 text-right tabular-nums",
                  budget &&
                    budget - spent < 0 &&
                    "text-rose-700 dark:text-rose-300",
                )}
              >
                {budget ? rupees(budget - spent) : "—"}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}

function BudgetInput({
  month,
  value,
  disabled,
}: {
  month: string;
  value: number | null;
  disabled: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [text, setText] = useState(value === null ? "" : String(value));
  const [saving, start] = useTransition();
  const save = () => {
    const clean = text.replace(/[,₹\s]/g, "");
    if (clean === (value === null ? "" : String(value))) return;
    start(async () => {
      const result = await setMonthBudget(
        month,
        clean === "" ? null : Number(clean),
      );
      if (!result.ok) {
        toast("error", result.message ?? "Couldn't save.");
        setText(value === null ? "" : String(value));
        return;
      }
      router.refresh();
    });
  };
  if (disabled)
    return (
      <span className="tabular-nums">
        {value === null ? "—" : rupees(value)}
      </span>
    );
  return (
    <input
      inputMode="decimal"
      aria-label={`Budget for ${monthName(month)}`}
      value={text}
      disabled={saving}
      placeholder="Set"
      onChange={(event) => setText(event.target.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === "Enter") (event.target as HTMLInputElement).blur();
      }}
      className="h-8 w-28 rounded-lg border border-transparent bg-transparent px-2 text-right tabular-nums hover:border-[var(--i-line)] focus:border-[var(--i-line-strong)] focus:outline-none"
    />
  );
}
