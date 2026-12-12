"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@/components/internal/icons";
import { savePastSlip as savePastSlipAction } from "@/app/internal/(dashboard)/money/payroll/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import {
  Avatar,
  Notice,
  buttonClass,
  inputClass,
} from "@/components/internal/ui";
import { salaryLines } from "@/lib/internal/team/payroll-math";
import {
  daysInMonth,
  defaultPayDate,
  displayName,
  formatMoney,
  isTaxLine,
  monthLabel,
  parseAmount,
  photoUrl,
  salaryFor,
  sumLines,
  type TeamPersonPay,
} from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";

const savePastSlip = guarded(savePastSlipAction);

/** `date` is this person's own paid date; empty means the one set for everyone. */
type Entry = {
  pick: boolean;
  pay: string;
  tds: string;
  tax: string;
  date: string;
};

/** On the team in that month: joined by its last day, and not gone before its first. */
function onTeamIn(person: TeamPersonPay, month: string) {
  if (person.joined_on && person.joined_on > `${month}-${daysInMonth(month)}`)
    return false;
  if (person.details.left_on && person.details.left_on.slice(0, 7) < month)
    return false;
  return true;
}

/** What their salary lines say, as a starting point: gross, TDS, other tax. */
function fromSalary(person: TeamPersonPay, month: string): Entry {
  const salary = salaryFor(person, month);
  const gross = sumLines(salaryLines(salary.earnings));
  const tds = sumLines(
    salary.deductions.filter((line) => /\btds\b/i.test(line.label)),
  );
  const tax = sumLines(
    salary.deductions.filter(
      (line) => isTaxLine(line) && !/\btds\b/i.test(line.label),
    ),
  );
  const text = (value: number) => (value > 0 ? String(value) : "");
  return {
    pick: false,
    pay: text(gross),
    tds: text(tds),
    tax: text(tax),
    date: "",
  };
}

const amount = (value: string) => {
  if (!value.trim()) return 0;
  const parsed = parseAmount(value);
  return parsed === null || Number.isNaN(parsed) ? NaN : parsed;
};

/**
 * Old payroll in one go: pick a month, tick everyone who was paid, type
 * each one's pay, TDS and tax, and every payslip is made at once. The paid
 * date is set once for everyone and can differ for any one person. Months
 * that already have someone's payslip are skipped, never overwritten.
 */
export function PastPayrollDialog({
  people,
  current,
}: {
  people: TeamPersonPay[];
  current: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(current);
  const [payDate, setPayDate] = useState(defaultPayDate(current));
  const [share, setShare] = useState(true);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [problems, setProblems] = useState<string[]>([]);

  const listed = useMemo(
    () =>
      [...people].sort(
        (a, b) =>
          Number(b.active) - Number(a.active) ||
          displayName(a).localeCompare(displayName(b)),
      ),
    [people],
  );
  const entry = (person: TeamPersonPay) =>
    entries[person.email] ?? fromSalary(person, month);
  const update = (email: string, patch: Partial<Entry>) =>
    setEntries((all) => {
      const person = people.find((item) => item.email === email);
      const base =
        all[email] ??
        (person
          ? fromSalary(person, month)
          : { pick: false, pay: "", tds: "", tax: "", date: "" });
      return { ...all, [email]: { ...base, ...patch } };
    });

  const picked = listed.filter((person) => entry(person).pick);
  const allPicked = listed.length > 0 && picked.length === listed.length;
  const pickAll = (on: boolean, onlyThatMonth = false) =>
    setEntries((all) => {
      const next = { ...all };
      for (const person of listed) {
        const pick = on && (!onlyThatMonth || onTeamIn(person, month));
        next[person.email] = {
          ...(all[person.email] ?? fromSalary(person, month)),
          pick,
        };
      }
      return next;
    });
  const total = picked.reduce((sum, person) => {
    const e = entry(person);
    const net = amount(e.pay) - amount(e.tds) - amount(e.tax);
    return Number.isFinite(net) ? sum + Math.max(0, net) : sum;
  }, 0);

  const changeMonth = (value: string) => {
    if (!/^\d{4}-\d{2}$/.test(value) || value > current) return;
    // The pay date follows the month while it's still the default.
    if (payDate === defaultPayDate(month)) setPayDate(defaultPayDate(value));
    setMonth(value);
  };

  const run = async () => {
    const bad = picked.find((person) => {
      const e = entry(person);
      return (
        !(amount(e.pay) > 0) ||
        Number.isNaN(amount(e.tds)) ||
        Number.isNaN(amount(e.tax))
      );
    });
    if (bad) {
      toast(
        "error",
        `Check ${displayName(bad)}'s amounts: pay is needed, TDS and tax are optional.`,
      );
      return;
    }
    setProblems([]);
    let saved = 0;
    const skipped: string[] = [];
    const failed: string[] = [];
    setProgress({ done: 0, total: picked.length });
    for (const [index, person] of picked.entries()) {
      const e = entry(person);
      const paidOn = e.date || payDate;
      const result = await savePastSlip({
        email: person.email,
        month,
        pay: amount(e.pay),
        tds: amount(e.tds),
        tax: amount(e.tax),
        payDate: paidOn === defaultPayDate(month) ? null : paidOn,
        share,
      });
      if (result.ok && result.status === "saved") saved += 1;
      else if (result.ok)
        skipped.push(`${displayName(person)}: ${result.message}`);
      else failed.push(`${displayName(person)}: ${result.message}`);
      setProgress({ done: index + 1, total: picked.length });
    }
    setProgress(null);
    setProblems([...failed, ...skipped]);
    router.refresh();
    const made = `Made ${saved} ${monthLabel(month)} ${saved === 1 ? "payslip" : "payslips"}${share && saved ? ", shared on My day" : ""}.`;
    if (failed.length)
      toast("error", `${made} ${failed.length} failed; see the list.`);
    else if (skipped.length)
      toast("success", `${made} ${skipped.length} skipped; see the list.`);
    else {
      toast("success", made);
      setEntries({});
    }
  };

  const running = progress !== null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => (!running ? setOpen(next) : undefined)}
    >
      <Dialog.Trigger asChild>
        <button type="button" className={buttonClass("secondary", "sm")}>
          Add old payroll
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(860px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <div className="min-w-0">
              <Dialog.Title className="text-[15px] font-medium">
                Add old payroll
              </Dialog.Title>
              <Dialog.Description className="text-[12.5px] text-[var(--i-muted)]">
                Pick a month and the date it was paid, tick who was paid, and
                type their pay, TDS and tax. Every payslip is made at once;
                anyone who already has one for that month is skipped.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                disabled={running}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex flex-wrap items-end gap-4 border-b border-[var(--i-line)] px-5 py-3">
            <label className="space-y-1">
              <span className="block text-[12px] text-[var(--i-muted)]">
                Month and year
              </span>
              <input
                type="month"
                value={month}
                max={current}
                onChange={(event) => changeMonth(event.target.value)}
                className={cn(inputClass("sm"), "w-auto")}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[12px] text-[var(--i-muted)]">
                Paid on (everyone)
              </span>
              <input
                type="date"
                value={payDate}
                onChange={(event) => setPayDate(event.target.value)}
                className={cn(inputClass("sm"), "w-auto")}
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2 pb-1.5 text-[13px]">
              <input
                type="checkbox"
                checked={share}
                onChange={(event) => setShare(event.target.checked)}
                className="size-4 accent-[var(--i-accent)]"
              />
              Put them on each person&apos;s My day (no email)
            </label>
            <span className="ml-auto flex gap-1 pb-0.5">
              <button
                type="button"
                onClick={() => pickAll(true, true)}
                className={buttonClass("ghost", "sm")}
              >
                Everyone on the team in {monthLabel(month, true)}
              </button>
            </span>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            <table className="w-full min-w-[49rem] text-[13px]">
              <thead className="sticky top-0 z-[1] bg-[var(--i-panel)]">
                <tr className="border-b border-[var(--i-line)] text-left text-[12px] text-[var(--i-muted)]">
                  <th className="w-10 px-5 py-2 font-normal">
                    <input
                      type="checkbox"
                      checked={allPicked}
                      onChange={(event) => pickAll(event.target.checked)}
                      aria-label="Select everyone"
                      className="size-4 align-middle accent-[var(--i-accent)]"
                    />
                  </th>
                  <th className="py-2 font-normal">Person</th>
                  <th className="px-2 py-2 text-right font-normal">
                    Pay (gross)
                  </th>
                  <th className="px-2 py-2 text-right font-normal">TDS</th>
                  <th className="px-2 py-2 text-right font-normal">Tax</th>
                  <th className="px-2 py-2 font-normal">Paid on</th>
                  <th className="px-5 py-2 text-right font-normal">Net</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((person) => {
                  const e = entry(person);
                  const name = displayName(person);
                  const net = amount(e.pay) - amount(e.tds) - amount(e.tax);
                  const away = !onTeamIn(person, month);
                  return (
                    <tr
                      key={person.email}
                      className={cn(
                        "border-b border-[var(--i-line)]",
                        !e.pick && "text-[var(--i-muted)]",
                      )}
                    >
                      <td className="px-5 py-1.5">
                        <input
                          type="checkbox"
                          checked={e.pick}
                          onChange={(event) =>
                            update(person.email, { pick: event.target.checked })
                          }
                          aria-label={`Make ${name}'s payslip`}
                          className="size-4 align-middle accent-[var(--i-accent)]"
                        />
                      </td>
                      <td className="py-1.5">
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Avatar
                            name={name}
                            email={person.email}
                            size={24}
                            src={photoUrl(person)}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-[var(--i-ink)]">
                              {name}
                            </span>
                            <span className="block truncate text-[11.5px] text-[var(--i-faint)]">
                              {[
                                person.employee_code,
                                person.kind === "intern" ? "Intern" : null,
                                person.active ? null : "Left",
                                away
                                  ? `Not on the team in ${monthLabel(month, true)}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ") || person.email}
                            </span>
                          </span>
                        </span>
                      </td>
                      {(["pay", "tds", "tax"] as const).map((field) => (
                        <td key={field} className="px-2 py-1.5 text-right">
                          <input
                            value={e[field]}
                            onChange={(event) =>
                              update(person.email, {
                                [field]: event.target.value,
                                pick: true,
                              })
                            }
                            inputMode="decimal"
                            placeholder="0"
                            aria-label={`${name}'s ${field === "pay" ? "pay" : field.toUpperCase()}`}
                            aria-invalid={
                              Number.isNaN(amount(e[field])) || undefined
                            }
                            className={cn(
                              inputClass("xs"),
                              "w-24 text-right tabular-nums",
                            )}
                          />
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        <input
                          type="date"
                          value={e.date || payDate}
                          onChange={(event) =>
                            update(person.email, {
                              date:
                                event.target.value === payDate
                                  ? ""
                                  : event.target.value,
                              pick: true,
                            })
                          }
                          aria-label={`${name}'s paid date`}
                          className={cn(
                            inputClass("xs"),
                            "w-[8.25rem] tabular-nums",
                          )}
                        />
                      </td>
                      <td className="px-5 py-1.5 text-right tabular-nums">
                        {Number.isFinite(net) && amount(e.pay) > 0
                          ? formatMoney(Math.max(0, net))
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {problems.length ? (
            <div className="max-h-32 overflow-y-auto border-t border-[var(--i-line)] px-5 py-2">
              <Notice tone="warning">
                <ul className="space-y-0.5">
                  {problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </Notice>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--i-line)] px-5 py-3">
            <p className="mr-auto text-[12.5px] text-[var(--i-muted)]">
              {picked.length} selected · net {formatMoney(total)}
            </p>
            <Dialog.Close asChild>
              <button
                type="button"
                disabled={running}
                className={buttonClass("ghost")}
              >
                Close
              </button>
            </Dialog.Close>
            <button
              type="button"
              onClick={run}
              disabled={running || picked.length === 0}
              className={buttonClass("primary")}
            >
              {progress
                ? `Making ${progress.done} of ${progress.total}…`
                : `Make ${picked.length || ""} ${monthLabel(month)} ${picked.length === 1 ? "payslip" : "payslips"}`}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
