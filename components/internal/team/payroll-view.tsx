"use client";

import { Fragment, useEffect, useMemo, useState, useTransition } from "react";
import Link from "@/components/internal/link";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CaretLeft,
  CaretRight,
  Check,
  FilePdf,
  PaperPlaneTilt,
  Plus,
  Receipt,
  X,
} from "@/components/internal/icons";
import {
  decideClaim as decideClaimAction,
  emailSlip as emailSlipAction,
  moveClaim as moveClaimAction,
  removeSlip as removeSlipAction,
  saveSlip as saveSlipAction,
  shareSlip as shareSlipAction,
} from "@/app/internal/(dashboard)/money/payroll/actions";
import { formatTotals, summarizeClaims } from "@/lib/internal/team/claims-summary";
import type { PayrollRow } from "@/lib/internal/team/payroll";
import {
  LOP_PREFIX,
  isLopLine,
  lopAmount,
  lopLabel,
  reimbursedTotal,
  reimbursementLine,
  reimbursementLines,
  salaryLines,
} from "@/lib/internal/team/payroll-math";
import {
  REIMBURSEMENT_STATUSES,
  dayLabel,
  daysInMonth,
  defaultPayDate,
  displayName,
  firstEarningLabel,
  formatMoney,
  isTaxLine,
  labelWithPercent,
  monthLabel,
  parseAmount,
  payslipPdfUrl,
  photoUrl,
  receiptUrl,
  shiftMonth,
  sumLines,
  type PayLine,
  type Reimbursement,
  type ReimbursementStatus,
  type TeamPerson,
  type TeamPersonPay,
} from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";
import { Select } from "@/components/internal/select";
import { useToast } from "@/components/internal/toast";
import { Segmented } from "@/components/internal/team/kit";
import {
  Avatar,
  Card,
  CardTitle,
  EmptyState,
  Notice,
  PageHeader,
  buttonClass,
  formatDate,
  inputClass,
  relativeDate,
} from "@/components/internal/ui";
import { guarded } from "@/components/internal/guarded";
import { PayslipRangeDownload } from "@/components/internal/team/payslip-download";
import { PastPayrollDialog } from "@/components/internal/team/past-payroll";

// A save that never reached the server answers { ok: false } here, so the open form stays (guarded).
const decideClaim = guarded(decideClaimAction);
const emailSlip = guarded(emailSlipAction);
const saveSlip = guarded(saveSlipAction);
const removeSlip = guarded(removeSlipAction);
const shareSlip = guarded(shareSlipAction);
const moveClaim = guarded(moveClaimAction);

/**
 * Payslip months a claim can go on: the last 12 up to this one, plus the
 * month it was spent in and the one on screen, newest first.
 */
function claimMonths(current: string, ...also: (string | null | undefined)[]) {
  // The last year, and the next three months for a payment scheduled ahead.
  const months = new Set(Array.from({ length: 15 }, (_, step) => shiftMonth(current, 3 - step)));
  for (const month of also) if (month && month <= current) months.add(month);
  return [...months].sort().reverse();
}

const TONES = {
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/25",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/25",
  sky: "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/25",
  rose: "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/25",
  stone: "bg-[var(--i-sunken)] text-[var(--i-muted)] ring-[var(--i-line)]",
} as const;

function Pill({ tone, children, title }: { tone: keyof typeof TONES; children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

function days(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** A button that asks once more before it acts ("Email 6" → "Click again to email 6"). */
function useConfirm(timeout = 5000) {
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(null), timeout);
    return () => clearTimeout(timer);
  }, [armed, timeout]);
  return { armed, arm: setArmed, reset: () => setArmed(null) };
}

function rowStatus(row: PayrollRow) {
  if (row.slip?.status === "sent") {
    return (
      <Pill tone="emerald" title={`Emailed ${formatDate(row.slip.sent_at)}`}>
        Sent {relativeDate(row.slip.sent_at)}
      </Pill>
    );
  }
  if (row.noSalary) return <Pill tone="stone">No salary set</Pill>;
  if (row.slip) return <Pill tone="amber">Draft</Pill>;
  if (row.check) {
    return (
      <Pill tone="amber" title={row.check}>
        Check first
      </Pill>
    );
  }
  return (
    <Pill tone="sky" title="Worked out from their salary lines; not saved yet">
      Ready
    </Pill>
  );
}

function pdfHref(row: PayrollRow, month: string) {
  return row.slip
    ? payslipPdfUrl(row.slip)
    : `/money/payroll/draft/pdf?email=${encodeURIComponent(row.person.email)}&month=${month}`;
}

/* ------------------------------------------------------------------ page */

export function PayrollView({
  month,
  current,
  rows,
  waiting,
  claims,
  people,
  mailer,
}: {
  month: string;
  current: string;
  rows: PayrollRow[];
  waiting: Reimbursement[];
  /** Every claim, whatever its status, for the breakdown. */
  claims: Reimbursement[];
  /** The whole roster, left people included. */
  people: TeamPersonPay[];
  mailer: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState<PayrollRow | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [resending, setResending] = useState<string | null>(null);
  const confirm = useConfirm();

  // Rows that need a look first (someone who joined part-way through the
  // month) are left out of "email all" until their payslip is saved.
  const toSend = rows.filter((row) => !row.noSalary && !row.check && row.slip?.status !== "sent" && row.figures.net > 0);
  const toCheck = rows.filter((row) => !row.noSalary && row.check).length;
  const sent = rows.filter((row) => row.slip?.status === "sent").length;
  const totalNet = rows.filter((row) => !row.noSalary).reduce((sum, row) => sum + row.figures.net, 0);

  const sendAll = async () => {
    confirm.reset();
    const list = toSend.map((row) => row.person.email);
    let ok = 0;
    const failed: string[] = [];
    setProgress({ done: 0, total: list.length });
    for (const [index, email] of list.entries()) {
      const result = await emailSlip(email, month, false);
      if (result.ok && result.status === "sent") ok += 1;
      else if (!result.ok) failed.push(`${email}: ${result.message}`);
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null);
    if (failed.length === 0) toast("success", `Emailed ${ok} ${ok === 1 ? "payslip" : "payslips"}.`);
    else toast("error", `Emailed ${ok}; ${failed.length} failed. ${failed[0]}`);
  };

  /** Emails one person's payslip on its own: a past month, or one held back. */
  const sendOne = async (row: PayrollRow) => {
    confirm.reset();
    setResending(row.person.email);
    const result = await emailSlip(row.person.email, month, false);
    setResending(null);
    if (result.ok && result.status === "sent") toast("success", `Emailed ${displayName(row.person)}'s payslip.`);
    else toast("error", "message" in result ? result.message : "Couldn't send it.");
  };

  /** Puts one payslip on the person's My day without emailing it. */
  const shareOne = async (row: PayrollRow) => {
    confirm.reset();
    setResending(row.person.email);
    const result = await shareSlip(row.person.email, month);
    setResending(null);
    if (result.ok && result.status === "sent") toast("success", `${displayName(row.person)} can open and download it on My day.`);
    else toast("error", "message" in result ? result.message : "Couldn't share it.");
  };

  /** Shares every payslip ready to go, without emails (past months, say). */
  const shareAll = async () => {
    confirm.reset();
    const list = toSend.map((row) => row.person.email);
    let ok = 0;
    const failed: string[] = [];
    setProgress({ done: 0, total: list.length });
    for (const [index, email] of list.entries()) {
      const result = await shareSlip(email, month);
      if (result.ok && result.status === "sent") ok += 1;
      else if (!result.ok) failed.push(`${email}: ${result.message}`);
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null);
    if (failed.length === 0) toast("success", `Shared ${ok} ${ok === 1 ? "payslip" : "payslips"} on My day.`);
    else toast("error", `Shared ${ok}; ${failed.length} failed. ${failed[0]}`);
  };

  const resend = async (row: PayrollRow) => {
    confirm.reset();
    setResending(row.person.email);
    const result = await emailSlip(row.person.email, month, true);
    setResending(null);
    if (result.ok && result.status === "sent") toast("success", `Emailed ${displayName(row.person)}'s payslip again.`);
    else toast("error", "message" in result ? result.message : "Couldn't send it.");
  };

  const monthLink = (target: string) => `/money/payroll?month=${target}`;
  // Jump straight to an earlier month: the last two years, plus the one
  // open now if it's older than that.
  const monthChoices = Array.from({ length: 24 }, (_, back) => shiftMonth(current, -back));
  if (!monthChoices.includes(month)) monthChoices.push(month);

  return (
    <>
      <PageHeader
        title="Payroll"
        description="Payslips for everyone on the team list, for this month or any earlier one. Check the numbers, then email them all at once. People who have left show in the months they worked."
        actions={
          <div className="flex items-center gap-1">
            <Link href={monthLink(shiftMonth(month, -1))} aria-label="Previous month" className={buttonClass("secondary", "sm")}>
              <CaretLeft size={13} />
            </Link>
            <Select
              value={month}
              onChange={(next) => router.push(monthLink(next))}
              aria-label="Payslip month"
              size="sm"
              className="w-[10.5rem]"
              options={monthChoices.map((value) => ({ value, label: monthLabel(value) }))}
            />
            {month < current ? (
              <Link href={monthLink(shiftMonth(month, 1))} aria-label="Next month" className={buttonClass("secondary", "sm")}>
                <CaretRight size={13} />
              </Link>
            ) : (
              <span aria-hidden className={cn(buttonClass("secondary", "sm"), "pointer-events-none opacity-40")}>
                <CaretRight size={13} />
              </span>
            )}
            {month !== current ? (
              <Link href={monthLink(current)} className={cn(buttonClass("ghost", "sm"), "ml-1")}>
                This month
              </Link>
            ) : null}
          </div>
        }
      />

      {!mailer ? (
        <div className="mb-4">
          <Notice tone="warning">Email isn&apos;t set up here (RESEND_API_KEY), so payslips can be checked and previewed but not sent.</Notice>
        </div>
      ) : null}

      {toCheck ? (
        <div className="mb-4">
          <Notice tone="warning">
            {toCheck} {toCheck === 1 ? "payslip needs" : "payslips need"} a look first (someone who joined part-way
            through {monthLabel(month)}, or has since left). {toCheck === 1 ? "It isn't" : "They aren't"} emailed
            with the rest: open {toCheck === 1 ? "it" : "each one"}, put the pay right, and save.
          </Notice>
        </div>
      ) : null}

      <Card className="mb-5">
        <CardTitle
          action={
            toSend.length ? (
              progress ? (
                <span className="text-[12.5px] text-[var(--i-muted)]">
                  Emailing {progress.done + 1 > progress.total ? progress.total : progress.done + 1} of {progress.total}…
                </span>
              ) : confirm.armed === "share-all" ? (
                <button type="button" onClick={shareAll} className={buttonClass("primary", "sm")}>
                  Click again to share {toSend.length}
                </button>
              ) : confirm.armed === "all" ? (
                <button type="button" onClick={sendAll} className={buttonClass("primary", "sm")}>
                  <PaperPlaneTilt size={13} /> Click again to email {toSend.length}
                </button>
              ) : (
                <span className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => confirm.arm("share-all")}
                  title="On each person's My day to open and download; no emails"
                  className={buttonClass("secondary", "sm")}
                >
                  Share {toSend.length} without email
                </button>
                <button
                  type="button"
                  onClick={() => confirm.arm("all")}
                  disabled={!mailer}
                  title={mailer ? undefined : "Email isn't set up"}
                  className={buttonClass("accent", "sm")}
                >
                  <PaperPlaneTilt size={13} /> Done — email {toSend.length} {toSend.length === 1 ? "payslip" : "payslips"}
                </button>
                </span>
              )
            ) : rows.length && sent ? (
              <span className="inline-flex items-center gap-1 text-[12.5px] text-emerald-700 dark:text-emerald-300">
                <Check size={13} /> All emailed
              </span>
            ) : null
          }
        >
          Payslips
          <span className="ml-2 font-normal text-[var(--i-muted)]">
            {rows.length} {rows.length === 1 ? "person" : "people"} · {formatMoney(totalNet)} net · {sent} of {rows.length} emailed
          </span>
        </CardTitle>

        {rows.length === 0 ? (
          <EmptyState icon={<Receipt size={20} />} title="Nobody on the team list yet">
            The two founders are added on their own, and employees and interns come from People. Reload in a moment
            if this stays empty.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--i-line)] text-[12px] text-[var(--i-muted)]">
                  {/* Phones: the person stays pinned while the figures scroll. */}
                  <th className="px-5 py-2.5 font-normal max-md:sticky max-md:left-0 max-md:z-[1] max-md:bg-[var(--i-panel)] max-md:px-4">Person</th>
                  <th className="px-3 py-2.5 text-right font-normal">Paid days</th>
                  <th className="px-3 py-2.5 text-right font-normal">LOP</th>
                  <th className="px-3 py-2.5 text-right font-normal">Gross</th>
                  <th className="px-3 py-2.5 text-right font-normal">Deductions</th>
                  <th className="px-3 py-2.5 text-right font-normal">Claims</th>
                  <th className="px-3 py-2.5 text-right font-normal">Net</th>
                  <th className="px-3 py-2.5 font-normal">Status</th>
                  <th className="px-5 py-2.5" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const name = displayName(row.person);
                  return (
                    <tr
                      key={row.person.email}
                      onClick={() => setEditing(row)}
                      className="cursor-pointer border-b border-[var(--i-line)] last:border-b-0 hover:bg-[var(--i-hover)]"
                    >
                      <td className="px-5 py-2.5 max-md:sticky max-md:left-0 max-md:z-[1] max-md:max-w-[11rem] max-md:bg-[var(--i-panel)] max-md:px-4 max-md:shadow-[1px_0_0_var(--i-line)]">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditing(row);
                          }}
                          className="flex items-center gap-2.5 text-left"
                        >
                          <Avatar name={name} email={row.person.email} size={28} src={photoUrl(row.person)} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{name}</span>
                            <span className="block truncate text-[12px] text-[var(--i-muted)]">
                              {[row.person.employee_code, row.person.kind === "intern" ? "Intern" : row.person.designation]
                                .filter(Boolean)
                                .join(" · ") || row.person.email}
                              {!row.person.active ? " · Left" : ""}
                            </span>
                          </span>
                        </button>
                      </td>
                      {row.noSalary ? (
                        <td colSpan={6} className="px-3 py-2.5 text-[12.5px] text-[var(--i-muted)]">
                          Add their salary lines to make a payslip.
                        </td>
                      ) : (
                        <>
                          <td className="px-3 py-2.5 text-right tabular-nums">{days(row.figures.paid_days)}</td>
                          <td
                            className={cn(
                              "px-3 py-2.5 text-right tabular-nums",
                              row.figures.lop_days ? "text-[var(--i-accent-text)]" : "text-[var(--i-faint)]",
                            )}
                          >
                            {days(row.figures.lop_days)}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(sumLines(salaryLines(row.figures.earnings)))}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(sumLines(row.figures.deductions))}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {reimbursedTotal(row.figures) ? (
                              formatMoney(reimbursedTotal(row.figures))
                            ) : (
                              <span className="text-[var(--i-faint)]">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-medium tabular-nums">{formatMoney(row.figures.net)}</td>
                        </>
                      )}
                      <td className="px-3 py-2.5">{rowStatus(row)}</td>
                      <td className="px-5 py-2.5" onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {row.slip?.status === "sent" && mailer ? (
                            confirm.armed === row.person.email ? (
                              <button
                                type="button"
                                onClick={() => resend(row)}
                                disabled={resending !== null}
                                className={buttonClass("primary", "sm")}
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => confirm.arm(row.person.email)}
                                disabled={resending !== null}
                                className={buttonClass("ghost", "sm")}
                              >
                                {resending === row.person.email ? "Sending…" : "Resend"}
                              </button>
                            )
                          ) : null}
                          {row.slip?.status !== "sent" && !row.noSalary && !row.check && row.figures.net > 0 ? (
                            confirm.armed === `share:${row.person.email}` ? (
                              <button
                                type="button"
                                onClick={() => shareOne(row)}
                                disabled={resending !== null || progress !== null}
                                className={buttonClass("primary", "sm")}
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => confirm.arm(`share:${row.person.email}`)}
                                disabled={resending !== null || progress !== null}
                                title={`Put it on ${name}'s My day to open and download, without emailing it`}
                                className={buttonClass("ghost", "sm")}
                              >
                                Share
                              </button>
                            )
                          ) : null}
                          {row.slip?.status !== "sent" && !row.noSalary && !row.check && row.figures.net > 0 && mailer ? (
                            confirm.armed === `send:${row.person.email}` ? (
                              <button
                                type="button"
                                onClick={() => sendOne(row)}
                                disabled={resending !== null || progress !== null}
                                className={buttonClass("primary", "sm")}
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => confirm.arm(`send:${row.person.email}`)}
                                disabled={resending !== null || progress !== null}
                                title={`Email ${name}'s ${monthLabel(month)} payslip`}
                                className={buttonClass("ghost", "sm")}
                              >
                                {resending === row.person.email ? "Sending…" : "Email"}
                              </button>
                            )
                          ) : null}
                          {!row.noSalary ? (
                            <a
                              href={pdfHref(row, month)}
                              target="_blank"
                              rel="noopener"
                              title="Open the PDF"
                              aria-label={`Open ${name}'s payslip PDF`}
                              className={buttonClass("ghost", "sm")}
                            >
                              <FilePdf size={15} />
                            </a>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mb-5">
        <CardTitle action={<PastPayrollDialog people={people} current={current} />}>
          Old payroll
          <span className="ml-2 font-normal text-[var(--i-muted)]">
            Payslips for a past month, everyone at once: pay, TDS and tax
          </span>
        </CardTitle>
      </Card>

      <Card className="mb-5">
        <CardTitle
          action={
            <PayslipRangeDownload
              months={monthChoices}
              email="all"
              people={[...people]
                .sort((a, b) => (a.employee_code ?? "~").localeCompare(b.employee_code ?? "~") || displayName(a).localeCompare(displayName(b)))
                .map((person) => ({
                  email: person.email,
                  label: [person.employee_code, displayName(person)].filter(Boolean).join(" · "),
                }))}
            />
          }
        >
          Download payslips
          <span className="ml-2 font-normal text-[var(--i-muted)]">
            Saved payslips for a range of months, as one PDF: everyone&apos;s, or one person by employee ID
          </span>
        </CardTitle>
      </Card>

      <ClaimsCard month={month} current={current} waiting={waiting} claims={claims} rows={rows} people={people} />

      {editing ? (
        <PayslipEditor
          key={`${editing.person.email}-${month}`}
          row={editing}
          month={month}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

/* ---------------------------------------------------------------- editor */

type EditLine = { key: number; label: string; amount: string };

let lineKey = 0;
const toEdit = (lines: readonly PayLine[]): EditLine[] =>
  lines.map((line) => ({ key: ++lineKey, label: line.label, amount: String(line.amount) }));

function toLines(lines: readonly EditLine[]): PayLine[] {
  return lines
    .map((line) => ({ label: line.label.trim(), amount: parseAmount(line.amount) }))
    .filter((line): line is PayLine => Boolean(line.label) && line.amount !== null && !Number.isNaN(line.amount));
}

/** Adds, updates or removes the loss-of-pay line to match the days. */
function syncLop(earnings: readonly EditLine[], deductions: readonly EditLine[], month: string, lopDays: number) {
  const amount = lopAmount(sumLines(toLines(earnings)), month, lopDays);
  const others = deductions.filter((line) => !isLopLine({ label: line.label, amount: 0 }));
  const existing = deductions.find((line) => isLopLine({ label: line.label, amount: 0 }));
  return amount > 0
    ? [...others, { key: existing?.key ?? ++lineKey, label: lopLabel(lopDays), amount: String(amount) }]
    : others;
}

function LinesEditor({
  title,
  lines,
  onChange,
  placeholder,
  hint,
  addLabel = "Add line",
}: {
  title: string;
  lines: EditLine[];
  onChange: (lines: EditLine[]) => void;
  placeholder: string;
  /** Under the title: what goes here. */
  hint?: string;
  addLabel?: string;
}) {
  const update = (key: number, patch: Partial<EditLine>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)]">{title}</p>
      {hint ? <p className="mt-0.5 text-[12px] text-[var(--i-muted)]">{hint}</p> : null}
      <div className="mb-2" />
      <div className="space-y-1.5">
        {lines.map((line) => {
          const bad = line.amount.trim() !== "" && Number.isNaN(parseAmount(line.amount) ?? 0);
          return (
            <div key={line.key} className="flex items-center gap-1.5">
              <input
                value={line.label}
                onChange={(event) => update(line.key, { label: event.target.value })}
                placeholder={placeholder}
                aria-label={`${title} name`}
                maxLength={60}
                className={cn(inputClass("sm"), "min-w-0 flex-1")}
              />
              <input
                value={line.amount}
                onChange={(event) => update(line.key, { amount: event.target.value })}
                inputMode="decimal"
                placeholder="0"
                aria-label={`${line.label || title} amount`}
                aria-invalid={bad || undefined}
                className={cn(inputClass("sm"), "w-28 text-right tabular-nums", bad && "border-rose-300 dark:border-rose-500/50")}
              />
              <button
                type="button"
                onClick={() => onChange(lines.filter((item) => item.key !== line.key))}
                aria-label={`Remove ${line.label || "line"}`}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-faint)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onChange([...lines, { key: ++lineKey, label: "", amount: "" }])}
        className={cn(buttonClass("ghost", "sm"), "mt-1.5 -ml-1")}
      >
        <Plus size={13} /> {addLabel}
      </button>
    </div>
  );
}

function PayslipEditor({
  row,
  month,
  onClose,
  onSaved,
}: {
  row: PayrollRow;
  month: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [saving, startSaving] = useTransition();
  const name = displayName(row.person);
  const salary = salaryLines(row.figures.earnings);
  const [earnings, setEarnings] = useState<EditLine[]>(() =>
    salary.length ? toEdit(salary) : [{ key: ++lineKey, label: firstEarningLabel(row.person.kind), amount: "" }],
  );
  const intern = row.person.kind === "intern";
  // Days they were on the team this month (joined or left part-way: fewer).
  const employed = (row.figures.paid_days ?? daysInMonth(month)) + row.figures.lop_days;
  const [payDate, setPayDate] = useState(row.slip?.pay_date ?? defaultPayDate(month));
  // One-off reimbursements typed in here: paid with this month, never salary.
  const [extras, setExtras] = useState<EditLine[]>(() =>
    toEdit(reimbursementLines(row.figures.earnings).map((line) => ({ label: line.note, amount: line.amount }))),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, startDeleting] = useTransition();
  const [deductions, setDeductions] = useState<EditLine[]>(() => toEdit(row.figures.deductions));
  const [lop, setLop] = useState(String(row.figures.lop_days));
  const [saveDefaults, setSaveDefaults] = useState(row.person.earnings.length === 0);

  const lopDays = Number(lop);
  const lopValid = lop.trim() !== "" && Number.isFinite(lopDays) && lopDays >= 0 && lopDays <= daysInMonth(month);
  const gross = sumLines(toLines(earnings));
  const deducted = sumLines(toLines(deductions));
  // A reimbursement typed with an amount but no note still counts, as "Expense".
  const extraLines = extras
    .map((line) => ({ note: line.label, amount: parseAmount(line.amount) }))
    .filter((line): line is { note: string; amount: number } => line.amount !== null && !Number.isNaN(line.amount) && line.amount > 0)
    .map((line) => reimbursementLine(line.note, line.amount));
  const repaid = Math.round((row.figures.reimbursement + sumLines(extraLines)) * 100) / 100;
  const net = Math.max(0, Math.round((gross - deducted + repaid) * 100) / 100);
  const allEarnings = [...toLines(earnings), ...extraLines];
  // The preview shows what's typed now, not the last saved version.
  const previewHref = `/money/payroll/draft/pdf?email=${encodeURIComponent(row.person.email)}&month=${month}&edit=${encodeURIComponent(
    JSON.stringify({
      earnings: allEarnings,
      deductions: toLines(deductions),
      lopDays: lopValid ? lopDays : row.figures.lop_days,
      payDate: payDate || null,
    }),
  )}`;
  const otherCurrency = row.claims.filter((claim) => claim.status === "approved" && claim.currency !== "INR");

  const changeLop = (value: string) => {
    setLop(value);
    const daysValue = Number(value);
    if (value.trim() !== "" && Number.isFinite(daysValue) && daysValue >= 0 && daysValue <= daysInMonth(month)) {
      setDeductions((current) => syncLop(earnings, current, month, daysValue));
    }
  };
  const changeEarnings = (lines: EditLine[]) => {
    setEarnings(lines);
    if (lopValid && deductions.some((line) => line.label.startsWith(LOP_PREFIX))) {
      setDeductions((current) => syncLop(lines, current, month, lopDays));
    }
  };

  const save = () => {
    if (!lopValid) {
      toast("error", `Loss-of-pay days should be between 0 and ${daysInMonth(month)}.`);
      return;
    }
    startSaving(async () => {
      const result = await saveSlip({
        email: row.person.email,
        month,
        earnings: allEarnings,
        deductions: toLines(deductions),
        lopDays,
        saveDefaults,
        payDate: payDate || null,
      });
      if (result.ok) {
        toast("success", `Saved ${name}'s payslip.`);
        onSaved();
      } else {
        toast("error", result.message);
      }
    });
  };

  const remove = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    startDeleting(async () => {
      const result = await removeSlip(row.person.email, month);
      if (result.ok) {
        toast("success", `Deleted ${name}'s ${monthLabel(month)} payslip.`);
        onSaved();
      } else {
        setConfirmDelete(false);
        toast("error", result.message);
      }
    });
  };

  return (
    <Dialog.Root open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(760px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={name} email={row.person.email} size={32} src={photoUrl(row.person)} />
              <div className="min-w-0">
                <Dialog.Title className="truncate text-[15px] font-medium">{name}</Dialog.Title>
                <Dialog.Description className="truncate text-[12.5px] text-[var(--i-muted)]">
                  {intern ? "Internship stipend" : "Payslip"} for {monthLabel(month)}
                  {row.person.employee_code ? ` · ${row.person.employee_code}` : " · No employee ID yet"}
                </Dialog.Description>
              </div>
            </div>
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

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            {row.slip?.status === "sent" ? (
              <Notice tone="warning">
                Emailed {formatDate(row.slip.sent_at)}. Saving changes marks it unsent, so you can email the new version.
              </Notice>
            ) : null}
            {row.check ? <Notice tone="warning">{row.check}</Notice> : null}

            <div className="grid gap-5 sm:grid-cols-2">
              <LinesEditor
                title={intern ? "Stipend" : "Earnings"}
                lines={earnings}
                onChange={changeEarnings}
                placeholder={intern ? "Stipend" : "Basic, HRA…"}
              />
              <LinesEditor
                title="Deductions"
                lines={deductions}
                onChange={setDeductions}
                placeholder="Professional tax, TDS…"
                hint={
                  toLines(deductions).some(isTaxLine) && gross > 0
                    ? `On the payslip: ${toLines(deductions)
                        .filter(isTaxLine)
                        .map((line) => labelWithPercent(line, gross))
                        .join(", ")} of gross`
                    : undefined
                }
              />
            </div>

            <div className="rounded-xl border border-[var(--i-line)] p-4">
              <LinesEditor
                title="Reimbursements · this month only"
                hint="Bills paid back with this salary, with a note on what each was for. Never carried to later months."
                lines={extras}
                onChange={setExtras}
                placeholder="What it was for, e.g. Client travel"
                addLabel="Add reimbursement"
              />
            </div>

            <div className="grid gap-4 rounded-xl border border-[var(--i-line)] p-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[var(--i-muted)]">Loss-of-pay days</span>
                <input
                  value={lop}
                  onChange={(event) => changeLop(event.target.value)}
                  inputMode="decimal"
                  aria-invalid={!lopValid || undefined}
                  className={cn(inputClass("sm"), "w-28 tabular-nums")}
                />
                <span className="block text-[12px] text-[var(--i-faint)]">
                  Paid days: {lopValid ? days(Math.max(0, employed - lopDays)) : "—"} of {employed}
                  {employed < daysInMonth(month) ? " days employed" : ""}.
                  {row.attendanceLop !== lopDays ? (
                    <>
                      {" "}Attendance shows {days(row.attendanceLop)} unpaid.{" "}
                      <button
                        type="button"
                        onClick={() => changeLop(String(row.attendanceLop))}
                        className="text-[var(--i-accent-text)] underline underline-offset-2"
                      >
                        Use that
                      </button>
                    </>
                  ) : null}
                </span>
              </label>
              <label className="block space-y-1.5">
                <span className="text-[12px] text-[var(--i-muted)]">Pay date</span>
                <input
                  type="date"
                  value={payDate}
                  onChange={(event) => setPayDate(event.target.value)}
                  className={cn(inputClass("sm"), "w-auto tabular-nums")}
                />
                <span className="block text-[12px] text-[var(--i-faint)]">
                  {payDate === defaultPayDate(month) ? (
                    "The 1st of the next month, unless you change it."
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPayDate(defaultPayDate(month))}
                      className="text-[var(--i-accent-text)] underline underline-offset-2"
                    >
                      Back to the 1st of the next month
                    </button>
                  )}
                </span>
              </label>
              <div className="space-y-1.5 sm:col-span-2">
                <p className="text-[12px] text-[var(--i-muted)]">Approved expense claims</p>
                <p className="text-[13px] font-medium tabular-nums">{formatMoney(row.figures.reimbursement)}</p>
                {row.claims.length ? (
                  <ul className="space-y-0.5 text-[12px] text-[var(--i-muted)]">
                    {row.claims.map((claim) => (
                      <li key={claim.id} className="truncate">
                        {claim.description || "Expense"} · {formatMoney(claim.amount, claim.currency)}
                        {claim.status === "paid" ? " · paid" : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[12px] text-[var(--i-faint)]">Approved claims for {monthLabel(month)} are added automatically.</p>
                )}
                {otherCurrency.length ? (
                  <p className="text-[12px] text-amber-700 dark:text-amber-300">
                    {otherCurrency.length} claim{otherCurrency.length === 1 ? " isn't" : "s aren't"} in rupees, so{" "}
                    {otherCurrency.length === 1 ? "it isn't" : "they aren't"} added. Convert and add an earning line if it&apos;s paid now.
                  </p>
                ) : null}
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl bg-[var(--i-sunken)] p-4 text-[13px] sm:grid-cols-4">
              <div>
                <dt className="text-[12px] text-[var(--i-muted)]">Gross</dt>
                <dd className="tabular-nums">{formatMoney(gross)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--i-muted)]">Deductions</dt>
                <dd className="tabular-nums">{formatMoney(deducted)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--i-muted)]">Reimbursements</dt>
                <dd className="tabular-nums">{formatMoney(repaid)}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--i-muted)]">Net pay</dt>
                <dd className="text-[16px] font-medium tabular-nums text-[var(--i-accent-text)]">{formatMoney(net)}</dd>
              </div>
            </dl>

            <label className="flex cursor-pointer items-start gap-2.5 text-[13px]">
              <input
                type="checkbox"
                checked={saveDefaults}
                onChange={(event) => setSaveDefaults(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--i-accent)]"
              />
              <span>
                Also use these salary lines for next months
                <span className="block text-[12px] text-[var(--i-muted)]">
                  Only earnings and deductions are kept. Reimbursements, claims and loss of pay are left out; they&apos;re
                  worked out each month.
                </span>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--i-line)] px-5 py-3">
            <a
              href={previewHref}
              target="_blank"
              rel="noopener"
              className={buttonClass("ghost")}
              title="Shows the payslip as it is in this form, saved or not"
            >
              <FilePdf size={15} /> Preview PDF
            </a>
            {row.slip ? (
              <button
                type="button"
                onClick={remove}
                onBlur={() => setConfirmDelete(false)}
                disabled={deleting || saving}
                className={cn(buttonClass("ghost"), "text-rose-700 hover:text-rose-800 dark:text-rose-300")}
                title={row.slip.status === "sent" ? "Deletes the saved payslip; claims it paid can be paid again" : "Deletes the saved payslip"}
              >
                {deleting ? "Deleting…" : confirmDelete ? "Click again to delete" : "Delete payslip"}
              </button>
            ) : null}
            <span className="mr-auto" />
            <Dialog.Close asChild>
              <button type="button" className={buttonClass("ghost")}>
                Cancel
              </button>
            </Dialog.Close>
            <button type="button" onClick={save} disabled={saving} className={buttonClass("primary")}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ---------------------------------------------------------------- claims */

function ClaimRow({
  claim,
  person,
  month,
  current,
}: {
  claim: Reimbursement;
  person: TeamPerson | undefined;
  month: string;
  current: string;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(claim.amount === null ? "" : String(claim.amount));
  // It goes on the payslip for the month it was spent in, unless that's still to come.
  const spentMonth = claim.spent_on ? claim.spent_on.slice(0, 7) : null;
  const [payMonth, setPayMonth] = useState(spentMonth && spentMonth <= current ? spentMonth : month);
  const [note, setNote] = useState("");
  const name = person ? displayName(person) : claim.email;
  const receipt = receiptUrl(claim);
  const months = claimMonths(current, month, spentMonth);

  const decide = (decision: "approved" | "rejected") =>
    startTransition(async () => {
      const result = await decideClaim(claim.id, decision, payMonth, amount, note);
      if (result.ok) {
        toast("success", decision === "approved" ? `Approved for the ${monthLabel(payMonth)} payslip.` : "Claim rejected.");
      } else {
        toast("error", result.message);
      }
    });

  return (
    <li className="space-y-2.5 border-b border-[var(--i-line)] px-5 py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
        <div className="flex min-w-[14rem] flex-1 items-center gap-3">
          <Avatar name={name} email={claim.email} size={32} src={photoUrl(person)} />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">
              {name}
              <span className="font-normal text-[var(--i-muted)]"> · {claim.description || "No description"}</span>
            </p>
            <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-[var(--i-muted)]">
              <span>{claim.spent_on ? `Spent ${dayLabel(claim.spent_on)}` : `Added ${relativeDate(claim.created_at)}`}</span>
              <Pill tone={claim.source === "event" ? "sky" : "stone"}>
                {claim.source === "email" ? "Email" : claim.source === "event" ? "Event cost" : "Dashboard"}
              </Pill>
              {receipt ? (
                <a href={receipt} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-[var(--i-ink)]">
                  Receipt
                </a>
              ) : (
                <span className="text-amber-700 dark:text-amber-300">No voucher</span>
              )}
              {claim.currency !== "INR" ? <span className="text-amber-700 dark:text-amber-300">{claim.currency}</span> : null}
            </p>
            {claim.note ? <p className="text-[12px] text-[var(--i-muted)]">{claim.note}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            placeholder="Amount"
            aria-label={`Amount for ${name}'s claim`}
            className={cn(inputClass("xs"), "w-24 text-right tabular-nums")}
          />
          <Select
            value={payMonth}
            onChange={setPayMonth}
            aria-label="Payslip month"
            size="xs"
            className="w-auto"
            options={months.map((value) => ({ value, label: monthLabel(value, true) }))}
          />
          <button type="button" onClick={() => decide("approved")} disabled={pending} className={buttonClass("accent", "sm")}>
            <Check size={13} /> Approve
          </button>
          <button type="button" onClick={() => decide("rejected")} disabled={pending} className={buttonClass("ghost", "sm")}>
            Reject
          </button>
        </div>
      </div>
      <input
        value={note}
        onChange={(event) => setNote(event.target.value)}
        maxLength={300}
        placeholder={`Note for ${name.split(" ")[0]}: why it's approved or rejected (optional)`}
        aria-label={`Note on ${name}'s claim`}
        className={cn(inputClass("xs"), "w-full")}
      />
    </li>
  );
}

const CLAIM_PILLS: Record<ReimbursementStatus, keyof typeof TONES> = {
  submitted: "amber",
  approved: "sky",
  rejected: "rose",
  paid: "emerald",
};

/** One claim on the breakdown: what, when, how much, where it stands, and the note. */
function ClaimLine({
  claim,
  who,
  names,
}: {
  claim: Reimbursement;
  /** The claimer's name, on lists that mix people. */
  who?: string;
  names: Map<string, TeamPerson>;
}) {
  const receipt = receiptUrl(claim);
  const decider = claim.decided_by ? names.get(claim.decided_by) : undefined;
  const decided =
    claim.status !== "submitted" && claim.decided_by
      ? `${claim.status === "rejected" ? "Rejected" : "Approved"} by ${decider ? displayName(decider) : claim.decided_by}${
          claim.decided_at ? `, ${formatDate(claim.decided_at)}` : ""
        }`
      : null;
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2 text-[13px]">
      <div className="min-w-[12rem] flex-1">
        <p className="break-words">
          {who ? <span className="font-medium">{who} · </span> : null}
          {claim.description || "Expense"}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-[var(--i-muted)]">
          <span>{claim.spent_on ? dayLabel(claim.spent_on) : `Added ${formatDate(claim.created_at)}`}</span>
          {receipt ? (
            <a href={receipt} target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-[var(--i-ink)]">
              Receipt
            </a>
          ) : (
            <span className="text-[var(--i-faint)]">No receipt</span>
          )}
          {claim.month && claim.status !== "rejected" ? <span>{monthLabel(claim.month, true)} payslip</span> : null}
          {decided ? <span>{decided}</span> : null}
        </p>
        {claim.note ? (
          <p className="mt-0.5 break-words text-[12px] text-[var(--i-ink-2)]">
            <span className="text-[var(--i-faint)]">Note: </span>
            {claim.note}
          </p>
        ) : null}
      </div>
      <span className="tabular-nums">{formatMoney(claim.amount, claim.currency)}</span>
      <Pill tone={CLAIM_PILLS[claim.status]}>{REIMBURSEMENT_STATUSES[claim.status]}</Pill>
    </li>
  );
}

function ClaimStat({ label, value, sub, wide }: { label: string; value: string; sub: string; wide?: boolean }) {
  return (
    <div className={cn("min-w-0 bg-[var(--i-panel)] px-5 py-3", wide && "col-span-2 lg:col-span-1")}>
      <p className="text-[12px] text-[var(--i-muted)]">{label}</p>
      <p className="mt-0.5 break-words text-[15px] font-medium tabular-nums">{value}</p>
      <p className="text-[12px] text-[var(--i-faint)]">{sub}</p>
    </div>
  );
}

type ClaimTab = "waiting" | "people" | "all";

/** An approved claim on the month's payslips, with a picker to move it to another month. */
function ApprovedClaim({ claim, name, current }: { claim: Reimbursement; name: string; current: string }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const paid = claim.status === "paid";
  const move = (target: string) =>
    startTransition(async () => {
      const result = await moveClaim(claim.id, target);
      if (result.ok) toast("success", `Moved to the ${monthLabel(target)} payslip.`);
      else toast("error", result.message);
    });
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium">{name}</span>
        <span className="text-[var(--i-muted)]"> · {claim.description || "Expense"}</span>
        {claim.spent_on ? <span className="text-[var(--i-faint)]"> · spent {dayLabel(claim.spent_on)}</span> : null}
      </span>
      <span className="tabular-nums">{formatMoney(claim.amount, claim.currency)}</span>
      {paid || !claim.month ? null : (
        <Select
          value={claim.month}
          onChange={(target) => (target !== claim.month ? move(target) : undefined)}
          disabled={pending}
          aria-label={`Payslip month for ${name}'s claim`}
          size="xs"
          className="w-auto"
          options={claimMonths(current, claim.month, claim.spent_on?.slice(0, 7)).map((value) => ({
            value,
            label: `${monthLabel(value, true)} payslip`,
          }))}
        />
      )}
      <Pill tone={paid ? "emerald" : "amber"}>{paid ? "Paid" : "Approved"}</Pill>
    </li>
  );
}

function ClaimsCard({
  month,
  current,
  waiting,
  claims,
  rows,
  people,
}: {
  month: string;
  current: string;
  waiting: Reimbursement[];
  claims: Reimbursement[];
  rows: PayrollRow[];
  people: TeamPerson[];
}) {
  const byEmail = useMemo(() => new Map(people.map((person) => [person.email, person])), [people]);
  const approved = rows.flatMap((row) => row.claims);
  const [tab, setTab] = useState<ClaimTab>(waiting.length || !claims.length ? "waiting" : "people");
  const [period, setPeriod] = useState<"month" | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const summary = useMemo(() => summarizeClaims(claims, period === "month" ? month : null), [claims, period, month]);
  const { total } = summary;
  const nameOf = (email: string) => {
    const person = byEmail.get(email);
    return person ? displayName(person) : email;
  };
  const plural = (count: number) => `${count} claim${count === 1 ? "" : "s"}`;
  const none = (
    <p className="px-5 py-4 text-[13px] text-[var(--i-muted)]">
      {period === "month" ? `No claims for ${monthLabel(month)}.` : "No claims yet. Employees add them on My day."}
    </p>
  );

  return (
    <Card>
      <CardTitle
        action={
          claims.length ? (
            <Select
              value={period}
              onChange={(value) => setPeriod(value === "month" ? "month" : "all")}
              aria-label="Claims from"
              size="xs"
              className="w-auto"
              options={[
                { value: "all", label: "All time" },
                { value: "month", label: monthLabel(month) },
              ]}
            />
          ) : null
        }
      >
        Expense claims
        {waiting.length ? (
          <span className="ml-2 rounded-full bg-[var(--i-accent-soft)] px-1.5 text-[11px] font-medium leading-[18px] tabular-nums text-[var(--i-accent-text)]">
            {waiting.length} waiting
          </span>
        ) : null}
      </CardTitle>

      {claims.length ? (
        <>
          <div className="grid grid-cols-2 gap-px border-b border-[var(--i-line)] bg-[var(--i-line)] lg:grid-cols-5">
            <ClaimStat
              wide
              label="Claimed"
              value={formatTotals(total.claimed)}
              sub={`${plural(total.count)} · ${summary.people.length} ${summary.people.length === 1 ? "person" : "people"}`}
            />
            <ClaimStat label="Waiting" value={formatTotals(total.submitted)} sub={plural(total.counts.submitted)} />
            <ClaimStat label="Approved, to pay" value={formatTotals(total.approved)} sub={plural(total.counts.approved)} />
            <ClaimStat label="Paid" value={formatTotals(total.paid)} sub={plural(total.counts.paid)} />
            <ClaimStat label="Rejected" value={formatTotals(total.rejected)} sub={plural(total.counts.rejected)} />
          </div>
          <div className="border-b border-[var(--i-line)] px-5 py-3">
            <Segmented<ClaimTab>
              label="Claims view"
              value={tab}
              onChange={setTab}
              options={[
                { value: "waiting", label: waiting.length ? `To decide (${waiting.length})` : "To decide" },
                { value: "people", label: "By person" },
                { value: "all", label: "All claims" },
              ]}
            />
          </div>
        </>
      ) : null}

      {tab === "waiting" ? (
        <>
          {waiting.length ? (
            <ul>
              {waiting.map((claim) => (
                <ClaimRow key={claim.id} claim={claim} person={byEmail.get(claim.email)} month={month} current={current} />
              ))}
            </ul>
          ) : (
            <p className="px-5 py-4 text-[13px] text-[var(--i-muted)]">
              No claims waiting. Employees add them on My day.
            </p>
          )}
          {approved.length ? (
            <div className="border-t border-[var(--i-line)] px-5 py-3">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)]">
                On the {monthLabel(month)} payslips
              </p>
              <ul className="space-y-1.5">
                {approved.map((claim) => (
                  <ApprovedClaim key={claim.id} claim={claim} name={nameOf(claim.email)} current={current} />
                ))}
              </ul>
              {approved.some((claim) => claim.status === "approved") ? (
                <p className="mt-2 text-[12px] text-[var(--i-faint)]">
                  On the wrong month? Pick the payslip month it should be paid with.
                </p>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      {tab === "people" ? (
        summary.people.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-[13px]">
              <thead>
                <tr className="border-b border-[var(--i-line)] text-left text-[12px] text-[var(--i-muted)]">
                  <th className="px-5 py-2.5 font-normal">Person</th>
                  <th className="px-3 py-2.5 text-right font-normal">Claimed</th>
                  <th className="px-3 py-2.5 text-right font-normal">Waiting</th>
                  <th className="px-3 py-2.5 text-right font-normal">Approved</th>
                  <th className="px-3 py-2.5 text-right font-normal">Paid</th>
                  <th className="px-5 py-2.5 text-right font-normal">Rejected</th>
                </tr>
              </thead>
              <tbody>
                {summary.people.map((entry) => {
                  const person = byEmail.get(entry.email);
                  const name = nameOf(entry.email);
                  const shown = open === entry.email;
                  return (
                    <Fragment key={entry.email}>
                      <tr className="border-b border-[var(--i-line)]">
                        <td className="px-5 py-2.5">
                          <button
                            type="button"
                            onClick={() => setOpen(shown ? null : entry.email)}
                            aria-expanded={shown}
                            className="flex items-center gap-2.5 text-left hover:text-[var(--i-accent-text)]"
                          >
                            <CaretRight size={12} className={cn("shrink-0 transition-transform", shown && "rotate-90")} />
                            <Avatar name={name} email={entry.email} size={24} src={photoUrl(person)} />
                            <span>
                              <span className="font-medium">{name}</span>
                              <span className="text-[var(--i-muted)]"> · {plural(entry.totals.count)}</span>
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium tabular-nums">{formatTotals(entry.totals.claimed)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(entry.totals.submitted)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(entry.totals.approved)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(entry.totals.paid)}</td>
                        <td className="px-5 py-2.5 text-right tabular-nums">{formatTotals(entry.totals.rejected)}</td>
                      </tr>
                      {shown ? (
                        <tr className="border-b border-[var(--i-line)] bg-[var(--i-sunken)]">
                          <td colSpan={6} className="px-5 py-1">
                            <ul className="divide-y divide-[var(--i-line)]">
                              {entry.claims.map((claim) => (
                                <ClaimLine key={claim.id} claim={claim} names={byEmail} />
                              ))}
                            </ul>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
              {summary.people.length > 1 ? (
                <tfoot>
                  <tr className="text-[var(--i-muted)]">
                    <td className="px-5 py-2.5">Total</td>
                    <td className="px-3 py-2.5 text-right font-medium tabular-nums text-[var(--i-ink)]">{formatTotals(total.claimed)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(total.submitted)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(total.approved)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{formatTotals(total.paid)}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums">{formatTotals(total.rejected)}</td>
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        ) : (
          none
        )
      ) : null}

      {tab === "all" ? (
        summary.people.length ? (
          <ul className="divide-y divide-[var(--i-line)] px-5 py-1">
            {summary.people
              .flatMap((entry) => entry.claims)
              .sort((a, b) => b.created_at.localeCompare(a.created_at))
              .map((claim) => (
                <ClaimLine key={claim.id} claim={claim} who={nameOf(claim.email)} names={byEmail} />
              ))}
          </ul>
        ) : (
          none
        )
      ) : null}
    </Card>
  );
}
