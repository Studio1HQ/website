"use client";

import { useEffect, useState, useTransition } from "react";
import { Plus, X } from "@/components/internal/icons";
import {
  loadSalary as loadSalaryAction,
  saveDetails as saveDetailsAction,
  saveHistory as saveHistoryAction,
  saveSalary as saveSalaryAction,
} from "@/app/internal/(dashboard)/money/payroll/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";
import {
  NO_PAY_DETAILS,
  firstEarningLabel,
  formatMoney,
  monthLabel,
  parseAmount,
  sumLines,
  type PayDetails,
  type PayLine,
} from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";

const loadSalary = guarded(loadSalaryAction);
const saveSalary = guarded(saveSalaryAction);
const saveDetails = guarded(saveDetailsAction);
const saveHistory = guarded(saveHistoryAction);

/** An earlier salary being edited: its last month and its lines. */
type Period = { key: number; until: string; earnings: Row[]; deductions: Row[] };

const DETAIL_FIELDS: { key: Exclude<keyof PayDetails, "left_on">; label: string; placeholder: string; max: number }[] = [
  { key: "department", label: "Department", placeholder: "Engineering", max: 60 },
  { key: "pay_mode", label: "Pay mode", placeholder: "Bank transfer", max: 40 },
  { key: "bank_account", label: "Bank A/c No.", placeholder: "Only the last 4 digits are printed", max: 34 },
  { key: "pan", label: "PAN", placeholder: "ABCDE1234F", max: 10 },
];

type Row = { key: number; label: string; amount: string };
let rowKey = 0;
const toRows = (lines: readonly PayLine[]): Row[] =>
  lines.map((line) => ({ key: ++rowKey, label: line.label, amount: String(line.amount) }));
const toLines = (rows: readonly Row[]): PayLine[] =>
  rows
    .map((row) => ({ label: row.label.trim(), amount: parseAmount(row.amount) }))
    .filter((line): line is PayLine => Boolean(line.label) && line.amount !== null && !Number.isNaN(line.amount));

function Lines({ title, rows, onChange, placeholder }: { title: string; rows: Row[]; onChange: (rows: Row[]) => void; placeholder: string }) {
  const update = (key: number, patch: Partial<Row>) => onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-[12px] text-[var(--i-muted)]">{title}</p>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.key} className="flex items-center gap-1.5">
            <input
              value={row.label}
              onChange={(event) => update(row.key, { label: event.target.value })}
              placeholder={placeholder}
              maxLength={60}
              aria-label={`${title} name`}
              className={cn(inputClass("sm"), "min-w-0 flex-1")}
            />
            <input
              value={row.amount}
              onChange={(event) => update(row.key, { amount: event.target.value })}
              inputMode="decimal"
              placeholder="0"
              aria-label={`${row.label || title} amount`}
              className={cn(inputClass("sm"), "w-28 text-right tabular-nums")}
            />
            <button
              type="button"
              onClick={() => onChange(rows.filter((item) => item.key !== row.key))}
              aria-label={`Remove ${row.label || "line"}`}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-faint)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onChange([...rows, { key: ++rowKey, label: "", amount: "" }])}
        className={cn(buttonClass("ghost", "sm"), "mt-1 -ml-1")}
      >
        <Plus size={13} /> Add line
      </button>
    </div>
  );
}

/**
 * Someone's monthly salary, on their People profile (founders only): the
 * lines every new payslip starts from. Read when the dialog opens, saved on
 * its own; loss of pay and reimbursements stay on each payslip.
 */
export function SalaryEditor({ email }: { email: string }) {
  const toast = useToast();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [earnings, setEarnings] = useState<Row[]>([]);
  const [deductions, setDeductions] = useState<Row[]>([]);
  const [saving, startSaving] = useTransition();
  const [details, setDetails] = useState<PayDetails>(NO_PAY_DETAILS);
  const [intern, setIntern] = useState(false);
  const [savingDetails, startSavingDetails] = useTransition();
  const [periods, setPeriods] = useState<Period[]>([]);
  const [savingHistory, startSavingHistory] = useTransition();

  useEffect(() => {
    let live = true;
    loadSalary(email).then((result) => {
      if (!live) return;
      if (!result.ok) return setState("error");
      setEarnings(
        result.earnings.length ? toRows(result.earnings) : [{ key: ++rowKey, label: firstEarningLabel(result.kind), amount: "" }],
      );
      setDeductions(toRows(result.deductions));
      setDetails(result.details);
      setPeriods(
        result.history.map((period) => ({
          key: ++rowKey,
          until: period.until,
          earnings: toRows(period.earnings),
          deductions: toRows(period.deductions),
        })),
      );
      setIntern(result.kind === "intern");
      setState("ready");
    });
    return () => {
      live = false;
    };
  }, [email]);

  if (state === "loading") return <p className="text-[12.5px] text-[var(--i-muted)]">Loading salary…</p>;
  if (state === "error") return <p className="text-[12.5px] text-rose-700 dark:text-rose-300">Couldn&apos;t load the salary. Reopen to try again.</p>;

  const gross = sumLines(toLines(earnings));
  const net = Math.max(0, gross - sumLines(toLines(deductions)));
  const save = () =>
    startSaving(async () => {
      const result = await saveSalary(email, toLines(earnings), toLines(deductions));
      if (result.ok) toast("success", "Salary saved. New payslips start from it.");
      else toast("error", result.message);
    });
  const changePeriod = (key: number, patch: Partial<Period>) =>
    setPeriods((all) => all.map((period) => (period.key === key ? { ...period, ...patch } : period)));
  // A new earlier salary starts as a copy of the current one, to edit down.
  const addPeriod = () =>
    setPeriods((all) => [
      ...all,
      {
        key: ++rowKey,
        until: "",
        earnings: earnings.map((row) => ({ ...row, key: ++rowKey })),
        deductions: deductions.map((row) => ({ ...row, key: ++rowKey })),
      },
    ]);
  const storeHistory = () => {
    if (periods.some((period) => !period.until)) {
      toast("error", "Pick the last month for each earlier salary.");
      return;
    }
    startSavingHistory(async () => {
      const result = await saveHistory(
        email,
        periods.map((period) => ({ until: period.until, earnings: toLines(period.earnings), deductions: toLines(period.deductions) })),
      );
      if (result.ok) toast("success", "Earlier salaries saved. Payslips for those months start from them.");
      else toast("error", result.message);
    });
  };
  const storeDetails = () =>
    startSavingDetails(async () => {
      const result = await saveDetails(email, details);
      if (result.ok) toast("success", "Payslip details saved.");
      else toast("error", result.message);
    });

  return (
    <div className="space-y-3 rounded-xl border border-[var(--i-line)] p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Lines
          title={intern ? "Stipend" : "Earnings"}
          rows={earnings}
          onChange={setEarnings}
          placeholder={intern ? "Stipend" : "Basic, HRA…"}
        />
        <Lines title="Deductions" rows={deductions} onChange={setDeductions} placeholder="Professional tax, TDS…" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--i-line)] pt-3">
        <p className="text-[12.5px] text-[var(--i-muted)]">
          Monthly gross <span className="font-medium tabular-nums text-[var(--i-ink)]">{formatMoney(gross)}</span> · net{" "}
          <span className="font-medium tabular-nums text-[var(--i-ink)]">{formatMoney(net)}</span>
        </p>
        <button type="button" onClick={save} disabled={saving} className={buttonClass("secondary", "sm")}>
          {saving ? "Saving…" : "Save salary"}
        </button>
      </div>
      <div className="border-t border-[var(--i-line)] pt-3">
        <p className="text-[12px] text-[var(--i-muted)]">Earlier salaries · when the pay was different</p>
        <p className="mb-2 mt-0.5 text-[12px] text-[var(--i-faint)]">
          Add one for each period before a change: &quot;until June 2025 it was this&quot;. A payslip for an older month
          starts from the salary of that time; later months use the salary above.
        </p>
        <div className="space-y-2.5">
          {[...periods]
            .sort((a, b) => (a.until || "9999").localeCompare(b.until || "9999"))
            .map((period) => {
              const periodGross = sumLines(toLines(period.earnings));
              const periodNet = Math.max(0, periodGross - sumLines(toLines(period.deductions)));
              return (
                <div key={period.key} className="space-y-3 rounded-lg bg-[var(--i-sunken)] p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-[12.5px] text-[var(--i-muted)]">
                      Until
                      <input
                        type="month"
                        value={period.until}
                        onChange={(event) => changePeriod(period.key, { until: event.target.value })}
                        aria-label="Last month of this salary"
                        className={cn(inputClass("sm"), "w-auto")}
                      />
                    </label>
                    <span className="text-[12px] text-[var(--i-faint)]">
                      {period.until ? `up to and including ${monthLabel(period.until)} · ` : ""}gross {formatMoney(periodGross)} · net{" "}
                      {formatMoney(periodNet)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPeriods((all) => all.filter((item) => item.key !== period.key))}
                      className={cn(buttonClass("ghost", "sm"), "ml-auto")}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Lines
                      title={intern ? "Stipend" : "Earnings"}
                      rows={period.earnings}
                      onChange={(rows) => changePeriod(period.key, { earnings: rows })}
                      placeholder={intern ? "Stipend" : "Basic, HRA…"}
                    />
                    <Lines
                      title="Deductions"
                      rows={period.deductions}
                      onChange={(rows) => changePeriod(period.key, { deductions: rows })}
                      placeholder="Professional tax, TDS…"
                    />
                  </div>
                </div>
              );
            })}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={addPeriod} className={cn(buttonClass("ghost", "sm"), "-ml-1")}>
            <Plus size={13} /> Add an earlier salary
          </button>
          <button type="button" onClick={storeHistory} disabled={savingHistory} className={buttonClass("secondary", "sm")}>
            {savingHistory ? "Saving…" : "Save earlier salaries"}
          </button>
        </div>
      </div>
      <div className="border-t border-[var(--i-line)] pt-3">
        <p className="mb-2 text-[12px] text-[var(--i-muted)]">On every payslip · set once</p>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {DETAIL_FIELDS.map((field) => (
            <label key={field.key} className="block space-y-1">
              <span className="text-[12px] text-[var(--i-muted)]">{field.label}</span>
              <input
                value={details[field.key]}
                onChange={(event) => setDetails({ ...details, [field.key]: event.target.value })}
                placeholder={field.placeholder}
                maxLength={field.max}
                className={cn(inputClass("sm"), "w-full")}
              />
            </label>
          ))}
          <label className="block space-y-1">
            <span className="text-[12px] text-[var(--i-muted)]">Left on (last working day)</span>
            <input
              type="date"
              value={details.left_on ?? ""}
              onChange={(event) => setDetails({ ...details, left_on: event.target.value || null })}
              className={cn(inputClass("sm"), "w-full")}
            />
          </label>
        </div>
        <div className="mt-2.5 flex justify-end">
          <button type="button" onClick={storeDetails} disabled={savingDetails} className={buttonClass("secondary", "sm")}>
            {savingDetails ? "Saving…" : "Save details"}
          </button>
        </div>
      </div>
    </div>
  );
}
