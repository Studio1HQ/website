"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notify } from "@/lib/internal/notifications/data";
import { requireOwner, staffName } from "@/lib/internal/session";
import { emailAddress } from "@/lib/internal/token";
import {
  deletePayslip,
  getSlipFor,
  monthIsOpen,
  savePastPayslip,
  savePayslip,
  sendPayslip,
  type PastSlipResult,
  type SendResult,
} from "@/lib/internal/team/payroll";
import { cleanDecisionNote, decideReimbursement, getReimbursement, moveReimbursement } from "@/lib/internal/team/reimbursements";
import { cleanPayDetails, getPersonPay, savePayDefaults, savePayDetails, saveSalaryHistory } from "@/lib/internal/team/people";
import { isLopLine, isReimbursementLine } from "@/lib/internal/team/payroll-math";
import {
  cleanLines,
  cleanSalaryHistory,
  isDateKey,
  isMonthKey,
  isUuid,
  monthLabel,
  parseAmount,
  type PayDetails,
  type PayLine,
  type PersonKind,
  type SalaryPeriod,
  type TeamResult,
} from "@/lib/internal/team/shared";

/*
 * Payroll actions, founders only. Server actions are public endpoints, so each
 * one checks the session and every input again.
 */

const NOT_YET = "Payslips can be made for this month or earlier ones, not later.";

/** Saves the payslip editor: lines, loss-of-pay days, and maybe the salary defaults. */
export async function saveSlip(input: {
  email: unknown;
  month: unknown;
  earnings: unknown;
  deductions: unknown;
  lopDays: unknown;
  saveDefaults: unknown;
  payDate?: unknown;
}): Promise<TeamResult> {
  const admin = await requireOwner();
  const email = emailAddress(input?.email);
  const month = input?.month;
  if (!email || !isMonthKey(month)) return { ok: false, message: "That payslip isn't valid." };
  if (!monthIsOpen(month)) return { ok: false, message: NOT_YET };
  const lopDays = typeof input.lopDays === "number" ? input.lopDays : Number(input.lopDays);
  if (!Number.isFinite(lopDays)) return { ok: false, message: "Loss-of-pay days should be a number." };
  if (input.payDate && !isDateKey(input.payDate)) return { ok: false, message: "The pay date isn't a valid date." };
  const result = await savePayslip(
    email,
    month,
    {
      earnings: cleanLines(input.earnings),
      deductions: cleanLines(input.deductions),
      lopDays,
      saveDefaults: input.saveDefaults === true,
      payDate: isDateKey(input.payDate) ? input.payDate : null,
    },
    admin.email,
  );
  if (result.ok) revalidatePath("/internal/money/payroll");
  return result;
}

/**
 * Deletes a payslip saved or sent by mistake. The page's numbers fall back to
 * a fresh draft from their salary lines; claims it paid can be paid again.
 */
export async function removeSlip(email: unknown, month: unknown): Promise<TeamResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target || !isMonthKey(month)) return { ok: false, message: "That payslip isn't valid." };
  const result = await deletePayslip(target, month, admin.email);
  if (result.ok) revalidatePath("/internal", "layout");
  return result;
}

/**
 * Makes a payslip visible on the person's My day, to open or download,
 * without emailing it. Marked the same as an emailed one.
 */
export async function shareSlip(email: unknown, month: unknown): Promise<SendResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target || !isMonthKey(month)) return { ok: false, message: "That payslip isn't valid." };
  if (!monthIsOpen(month)) return { ok: false, message: NOT_YET };
  const result = await sendPayslip(target, month, admin.email, { email: false });
  revalidatePath("/internal", "layout");
  return result;
}

/** Emails one payslip; the page calls this once per person so it can show progress. */
export async function emailSlip(email: unknown, month: unknown, resend: unknown): Promise<SendResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target || !isMonthKey(month)) return { ok: false, message: "That payslip isn't valid." };
  if (!monthIsOpen(month)) return { ok: false, message: NOT_YET };
  const result = await sendPayslip(target, month, admin.email, { resend: resend === true });
  revalidatePath("/internal", "layout");
  return result;
}

/**
 * Approves an expense claim onto a payslip month (amount can be corrected),
 * or rejects it. The note is for the person: they see it on My day.
 */
export async function decideClaim(
  id: unknown,
  decision: unknown,
  month: unknown,
  amount: unknown,
  note?: unknown,
): Promise<TeamResult> {
  const admin = await requireOwner();
  if (!isUuid(id)) return { ok: false, message: "That claim isn't valid." };
  if (decision !== "approved" && decision !== "rejected") return { ok: false, message: "That change isn't valid." };
  const claim = await getReimbursement(id);
  if (!claim) return { ok: false, message: "That claim isn't there any more." };
  if (claim.status === "paid") return { ok: false, message: "It's already been paid with a payslip." };
  if (decision === "approved") {
    if (!isMonthKey(month)) return { ok: false, message: "Pick the payslip month it's paid with." };
    // A payslip that's already gone out keeps its numbers, so a claim put on
    // it now would never be paid. It goes on a later one instead.
    const slip = await getSlipFor(claim.email, month);
    if (slip?.status === "sent") {
      return {
        ok: false,
        message: `The ${monthLabel(month)} payslip has already been emailed. Pick a later month, or edit that payslip first.`,
      };
    }
  }
  const result = await decideReimbursement(
    id,
    decision === "approved" && isMonthKey(month) ? { status: "approved", month, amount, note } : { status: "rejected", note },
    admin.email,
  );
  if (result.ok) {
    const approved = decision === "approved" && isMonthKey(month);
    const by = staffName(admin);
    const said = cleanDecisionNote(note);
    // No amount on the bell: My day has it.
    after(() =>
      notify([claim.email], admin.email, {
        kind: "claim",
        title: approved ? `${by} approved your expense claim` : `${by} didn't approve your expense claim`,
        body: [approved ? `Paid with your ${monthLabel(month)} payslip` : "", said].filter(Boolean).join(" · "),
        href: "/me",
      }),
    );
    revalidatePath("/internal", "layout");
  }
  return result;
}

/**
 * Moves an approved claim to another payslip month, while it isn't paid.
 * Neither month's payslip may have gone out: a sent one keeps its numbers.
 */
export async function moveClaim(id: unknown, month: unknown): Promise<TeamResult> {
  const admin = await requireOwner();
  if (!isUuid(id)) return { ok: false, message: "That claim isn't valid." };
  if (!isMonthKey(month)) return { ok: false, message: "Pick the payslip month it's paid with." };
  if (!monthIsOpen(month)) return { ok: false, message: NOT_YET };
  const claim = await getReimbursement(id);
  if (!claim) return { ok: false, message: "That claim isn't there any more." };
  if (claim.status !== "approved") return { ok: false, message: "Only approved claims that aren't paid yet can be moved." };
  if (claim.month === month) return { ok: true };
  const slip = await getSlipFor(claim.email, month);
  if (slip?.status === "sent") {
    return {
      ok: false,
      message: `The ${monthLabel(month)} payslip has already gone out. Pick another month, or edit that payslip first.`,
    };
  }
  const result = await moveReimbursement(id, month, admin.email);
  if (result.ok) revalidatePath("/internal", "layout");
  return result;
}

/**
 * One person's payslip for an earlier month from their pay, TDS and tax, for
 * moving old payroll in. The page calls it once per person; a month that
 * already has a payslip is skipped, never overwritten. With `share`, it's
 * also put on their My day (no email).
 */
export async function savePastSlip(input: {
  email: unknown;
  month: unknown;
  pay: unknown;
  tds: unknown;
  tax: unknown;
  payDate?: unknown;
  share?: unknown;
}): Promise<PastSlipResult> {
  const admin = await requireOwner();
  const email = emailAddress(input?.email);
  const month = input?.month;
  if (!email || !isMonthKey(month)) return { ok: false, message: "That payslip isn't valid." };
  if (!monthIsOpen(month)) return { ok: false, message: NOT_YET };
  const amount = (value: unknown) => {
    if (value === "" || value === null || value === undefined) return 0;
    const parsed = typeof value === "number" ? value : parseAmount(value);
    return parsed === null || Number.isNaN(parsed) ? NaN : parsed;
  };
  if (input.payDate && !isDateKey(input.payDate)) return { ok: false, message: "The pay date isn't a valid date." };
  const result = await savePastPayslip(
    email,
    month,
    {
      pay: amount(input.pay),
      tds: amount(input.tds),
      tax: amount(input.tax),
      payDate: isDateKey(input.payDate) ? input.payDate : null,
    },
    admin.email,
  );
  if (result.ok && result.status === "saved" && input.share === true) {
    const shared = await sendPayslip(email, month, admin.email, { email: false });
    if (!shared.ok) return { ok: false, message: `Saved, but not shared: ${shared.message}` };
  }
  if (result.ok) revalidatePath("/internal/money/payroll");
  return result;
}

/**
 * Someone's monthly salary lines, for their People profile. Founders only,
 * and read on demand, so salaries never ride along with the People page.
 */
export async function loadSalary(
  email: unknown,
): Promise<
  | { ok: true; earnings: PayLine[]; deductions: PayLine[]; details: PayDetails; kind: PersonKind; history: SalaryPeriod[] }
  | { ok: false; message: string }
> {
  await requireOwner();
  const target = emailAddress(email);
  const person = target ? await getPersonPay(target) : null;
  if (!person) return { ok: false, message: "That person isn't on the team list." };
  return {
    ok: true,
    earnings: person.earnings,
    deductions: person.deductions,
    details: person.details,
    kind: person.kind,
    history: person.history,
  };
}

/**
 * Sets what someone was paid in earlier periods ("until June 2025: ..."), so
 * payslips for old months start from the salary they had then. Founders only.
 */
export async function saveHistory(email: unknown, history: unknown): Promise<TeamResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target) return { ok: false, message: "That person isn't valid." };
  if (!Array.isArray(history)) return { ok: false, message: "Those salaries aren't valid." };
  const clean = cleanSalaryHistory(history).map((period) => ({
    ...period,
    earnings: period.earnings.filter((line) => !isReimbursementLine(line)),
    deductions: period.deductions.filter((line) => !isLopLine(line)),
  }));
  // A row dropped by the cleaning (no month, or no earning) shouldn't vanish quietly.
  if (clean.length !== history.length || clean.some((period) => period.earnings.length === 0)) {
    return { ok: false, message: "Each earlier salary needs its last month and at least one earning. Two can't end in the same month." };
  }
  const result = await saveSalaryHistory(target, clean, admin.email);
  if (result.ok) revalidatePath("/internal/money/payroll");
  return result;
}

/** Sets someone's payroll details: department, pay mode, bank account, PAN, leaving date. Founders only. */
export async function saveDetails(email: unknown, details: unknown): Promise<TeamResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target) return { ok: false, message: "That person isn't valid." };
  const clean = cleanPayDetails(details && typeof details === "object" ? (details as Record<string, unknown>) : {});
  if (!clean.ok) return clean;
  const result = await savePayDetails(target, clean.details, admin.email);
  if (result.ok) revalidatePath("/internal/money/payroll");
  return result;
}

/**
 * Sets someone's salary lines: every new payslip starts from them. Salary
 * only: loss of pay and reimbursements are worked out on each payslip.
 */
export async function saveSalary(email: unknown, earnings: unknown, deductions: unknown): Promise<TeamResult> {
  const admin = await requireOwner();
  const target = emailAddress(email);
  if (!target) return { ok: false, message: "That person isn't valid." };
  const lines = {
    earnings: cleanLines(earnings).filter((line) => !isReimbursementLine(line)),
    deductions: cleanLines(deductions).filter((line) => !isLopLine(line)),
  };
  if (lines.earnings.length === 0) return { ok: false, message: "Add at least one earning, like Basic." };
  const result = await savePayDefaults(target, lines, admin.email);
  if (result.ok) revalidatePath("/internal/money/payroll");
  return result;
}
