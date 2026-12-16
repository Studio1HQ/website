import { bestAmount } from "@/lib/internal/community/budget";
import type { Expense } from "@/lib/internal/community/schema";

/**
 * Money paid to people for community spend: upfront (an advance before an
 * event) or back (for costs they paid themselves), and what's still owed
 * either way, to the rupee. Pure, and safe for client components;
 * repayments-sync.ts does the reading and writing.
 *
 * A payment is requested, scheduled into a payroll month, paid, or
 * rejected. Paid money is spread over the person's costs, oldest first (an
 * event's costs only, when it's tagged with one): a cost it covers is
 * repaid. What isn't used yet is their advance; costs they add later use
 * it up.
 */

export const REPAYMENTS_MIGRATION_HINT =
  "Payments to people need supabase/migrations/20261216120000_event_cost_repayments.sql and 20261216140000_upfront_payments_budgets_tags.sql run in Supabase first.";

export const REPAYMENT_METHODS = [
  { value: "bank", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
  { value: "payroll", label: "Through payroll" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "other", label: "Other" },
] as const;

export type RepaymentMethod = (typeof REPAYMENT_METHODS)[number]["value"];

export function isRepaymentMethod(value: unknown): value is RepaymentMethod {
  return REPAYMENT_METHODS.some((method) => method.value === value);
}

export function methodLabel(value: string) {
  return REPAYMENT_METHODS.find((method) => method.value === value)?.label ?? value;
}

export const PAYMENT_KINDS = [
  { value: "advance", label: "Upfront (advance)" },
  { value: "repayment", label: "Repayment of costs" },
] as const;

export type PaymentKind = (typeof PAYMENT_KINDS)[number]["value"];
export type PaymentStatus = "requested" | "scheduled" | "paid" | "rejected";

export type Repayment = {
  id: string;
  person_email: string;
  amount: number;
  currency: string;
  /** When it was paid; null while requested or scheduled. */
  paid_on: string | null;
  method: string;
  reference: string;
  notes: string;
  created_by: string;
  created_at: string;
  /** Absent before 20261216140000_upfront_payments_budgets_tags.sql: then every payment is a paid repayment. */
  kind?: string;
  status?: string;
  event_id?: string | null;
  /** "2026-12": the month the money is for. */
  for_month?: string | null;
  purpose?: string;
  tags?: string[];
  /** The payslip month ("2026-12-01") a scheduled payment goes out with. */
  payroll_month?: string | null;
  requested_by?: string;
  decided_by?: string;
};

export const statusOf = (payment: Pick<Repayment, "status">): PaymentStatus =>
  (payment.status as PaymentStatus | undefined) ?? "paid";
export const kindOf = (payment: Pick<Repayment, "kind">): PaymentKind =>
  payment.kind === "advance" ? "advance" : "repayment";

export type RepaymentLine = {
  repayment_id: string;
  expense_id: string;
  amount: number;
};

/** A cost's payroll claim, as far as the ledger cares. */
export type ClaimPaid = { amount: number | null; status: string };

export type FrontedCost = Pick<
  Expense,
  | "id"
  | "event_id"
  | "category"
  | "description"
  | "vendor"
  | "amount"
  | "expected_amount"
  | "currency"
  | "status"
  | "due_on"
  | "paid_on"
  | "receipt_url"
  | "created_at"
> & {
  paid_by?: string | null;
  receipt_path?: string | null;
  tags?: string[] | null;
};

/** Rounds to paise, so sums of numeric(12,2) never drift. */
export function paise(value: number) {
  return Math.round(value * 100) / 100;
}

/** The day a cost counts from, for oldest-first: when it was paid, due, or added. */
export function costDay(cost: Pick<FrontedCost, "paid_on" | "due_on" | "created_at">) {
  return cost.paid_on ?? cost.due_on ?? (cost.created_at ?? "").slice(0, 10);
}

/** What a person paid on Studio1's behalf: their costs that were spent (not planned or cancelled). */
export function isFronted(cost: Pick<FrontedCost, "paid_by" | "status">) {
  return Boolean(cost.paid_by) && (cost.status === "to_pay" || cost.status === "paid");
}

/** How much of one cost is settled: its repayment lines plus its payroll claim once paid. */
export function settledOf(
  costId: string,
  lines: readonly RepaymentLine[],
  claim: ClaimPaid | undefined,
) {
  const direct = lines
    .filter((line) => line.expense_id === costId)
    .reduce((sum, line) => sum + line.amount, 0);
  const payroll = claim?.status === "paid" ? (claim.amount ?? 0) : 0;
  return { direct: paise(direct), payroll: paise(payroll), total: paise(direct + payroll) };
}

/**
 * Spreads money over the costs still owed, oldest first. Returns the lines
 * to write and what's left over (still an advance). `owed` is each cost's
 * outstanding amount.
 */
export function allocate(
  amount: number,
  owed: readonly { id: string; day: string; outstanding: number }[],
): { lines: { expense_id: string; amount: number }[]; leftover: number } {
  let left = paise(amount);
  const lines: { expense_id: string; amount: number }[] = [];
  const queue = [...owed]
    .filter((cost) => cost.outstanding > 0.004)
    .sort((a, b) => a.day.localeCompare(b.day) || a.id.localeCompare(b.id));
  for (const cost of queue) {
    if (left <= 0.004) break;
    const part = paise(Math.min(left, cost.outstanding));
    lines.push({ expense_id: cost.id, amount: part });
    left = paise(left - part);
  }
  return { lines, leftover: left > 0.004 ? left : 0 };
}

/** Where one cost a person paid stands. */
export type CostStanding = {
  cost: FrontedCost;
  amount: number;
  direct: number;
  payroll: number;
  outstanding: number;
  /** "owed", "part" (partly repaid), "repaid", or "unrecorded" (marked paid with no payment on record). */
  state: "owed" | "part" | "repaid" | "unrecorded";
};

export type PersonLedger = {
  email: string;
  /** What they paid on Studio1's behalf. */
  fronted: number;
  /** Paid to them (directly or by payslip), upfront money included. */
  paid: number;
  /** Repaid through older per-cost payroll claims. */
  repaidPayroll: number;
  /** Still owed on costs marked "To pay". */
  owed: number;
  /** Paid to them that their costs haven't used yet: upfront money still in hand. */
  advance: number;
  /** In a payroll month, going out with that payslip. */
  scheduled: number;
  /** Asked for, not decided yet. */
  requested: number;
  /** Costs marked paid with no payment recorded against them: the gap an auditor will ask about. */
  unrecorded: number;
  /** Every cost up to this day is repaid; null when none is. */
  settledThrough: string | null;
  costs: CostStanding[];
  payments: Repayment[];
  lastPaid: string | null;
};

function emptyLedger(email: string): PersonLedger {
  return {
    email,
    fronted: 0,
    paid: 0,
    repaidPayroll: 0,
    owed: 0,
    advance: 0,
    scheduled: 0,
    requested: 0,
    unrecorded: 0,
    settledThrough: null,
    costs: [],
    payments: [],
    lastPaid: null,
  };
}

/** Everyone who paid costs or was paid, with their costs and payments, most owed first. INR only. */
export function ledgers(
  costs: readonly FrontedCost[],
  payments: readonly Repayment[],
  lines: readonly RepaymentLine[],
  claims: ReadonlyMap<string, ClaimPaid>,
): PersonLedger[] {
  const people = new Map<string, PersonLedger>();
  const of = (email: string) => {
    if (!people.has(email)) people.set(email, emptyLedger(email));
    return people.get(email)!;
  };

  for (const cost of costs) {
    if (!isFronted(cost)) continue;
    const ledger = of(cost.paid_by!);
    const amount = paise(bestAmount(cost) ?? 0);
    const settled = settledOf(cost.id, lines, claims.get(cost.id));
    const outstanding = paise(Math.max(0, amount - settled.total));
    const state: CostStanding["state"] =
      outstanding <= 0.004
        ? "repaid"
        : cost.status === "paid"
          ? "unrecorded"
          : settled.total > 0.004
            ? "part"
            : "owed";
    ledger.fronted = paise(ledger.fronted + amount);
    ledger.repaidPayroll = paise(ledger.repaidPayroll + settled.payroll);
    if (state === "unrecorded") ledger.unrecorded = paise(ledger.unrecorded + outstanding);
    else ledger.owed = paise(ledger.owed + outstanding);
    ledger.costs.push({ cost, amount, direct: settled.direct, payroll: settled.payroll, outstanding, state });
  }

  const used = new Map<string, number>();
  for (const line of lines)
    used.set(
      line.repayment_id,
      paise((used.get(line.repayment_id) ?? 0) + line.amount),
    );
  for (const payment of payments) {
    const ledger = of(payment.person_email);
    ledger.payments.push(payment);
    const status = statusOf(payment);
    if (status === "requested")
      ledger.requested = paise(ledger.requested + payment.amount);
    else if (status === "scheduled")
      ledger.scheduled = paise(ledger.scheduled + payment.amount);
    else if (status === "paid") {
      ledger.paid = paise(ledger.paid + payment.amount);
      ledger.advance = paise(
        ledger.advance + payment.amount - (used.get(payment.id) ?? 0),
      );
      if (
        payment.paid_on &&
        (!ledger.lastPaid || payment.paid_on > ledger.lastPaid)
      )
        ledger.lastPaid = payment.paid_on;
    }
  }

  for (const ledger of people.values()) {
    ledger.costs.sort((a, b) => costDay(a.cost).localeCompare(costDay(b.cost)));
    for (const standing of ledger.costs) {
      if (standing.state !== "repaid") break;
      ledger.settledThrough = costDay(standing.cost);
    }
    ledger.payments.sort(
      (a, b) =>
        (b.paid_on ?? b.created_at.slice(0, 10)).localeCompare(
          a.paid_on ?? a.created_at.slice(0, 10),
        ) || b.created_at.localeCompare(a.created_at),
    );
    if (ledger.advance < 0.005) ledger.advance = 0;
  }
  return [...people.values()].sort(
    (a, b) =>
      b.owed + b.requested - (a.owed + a.requested) || b.fronted - a.fronted,
  );
}

/** "2026-12" → "Dec 2026". */
export function monthName(month: string) {
  const [year, number] = month.split("-");
  const names = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${names[Number(number) - 1] ?? number} ${year}`;
}

/** The first day of the financial year (1 April) that `day` falls in. */
export function financialYearStart(day: string) {
  const year = Number(day.slice(0, 4));
  return Number(day.slice(5, 7)) >= 4 ? `${year}-04-01` : `${year - 1}-04-01`;
}

/** The first of the month `months` back from `day`'s month (6 → this month and the five before). */
export function monthsBack(day: string, months: number) {
  const date = new Date(`${day.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() - (months - 1));
  return date.toISOString().slice(0, 10);
}

/** Export ranges for the ledger CSV, as [from, to] days. */
export function exportRanges(today: string) {
  const fy = financialYearStart(today);
  const fyYear = Number(fy.slice(0, 4));
  const lastFy = `${fyYear - 1}-04-01`;
  return [
    {
      key: "6m",
      label: "Last 6 months",
      from: monthsBack(today, 6),
      to: today,
    },
    {
      key: "9m",
      label: "Last 9 months",
      from: monthsBack(today, 9),
      to: today,
    },
    {
      key: "fy",
      label: `Financial year ${fyYear}-${String(fyYear + 1).slice(2)}`,
      from: fy,
      to: `${fyYear + 1}-03-31`,
    },
    {
      key: "lastfy",
      label: `Financial year ${fyYear - 1}-${String(fyYear).slice(2)}`,
      from: lastFy,
      to: `${fyYear}-03-31`,
    },
    { key: "all", label: "Everything", from: "1900-01-01", to: "2999-12-31" },
  ];
}
