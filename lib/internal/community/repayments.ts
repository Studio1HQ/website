import { bestAmount } from "@/lib/internal/community/budget";
import type { Expense } from "@/lib/internal/community/schema";

/**
 * Money owed to people who paid event costs out of their own pocket, and
 * every repayment made to them, to the rupee. Pure, and safe for client
 * components; repayments-sync.ts does the reading and writing.
 *
 * A cost someone paid (paid_by) is settled by repayment lines (a part of a
 * direct repayment: bank, UPI, cash…) and/or its payroll claim once that's
 * paid. What's left is still owed. A repayment is spread over the person's
 * oldest unpaid costs first; what's beyond what they're owed is an advance.
 */

export const REPAYMENTS_MIGRATION_HINT =
  "Recording repayments needs supabase/migrations/20261216120000_event_cost_repayments.sql run in Supabase first.";

export const REPAYMENT_METHODS = [
  { value: "bank", label: "Bank transfer" },
  { value: "upi", label: "UPI" },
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

export type Repayment = {
  id: string;
  person_email: string;
  amount: number;
  currency: string;
  paid_on: string;
  method: string;
  reference: string;
  notes: string;
  created_by: string;
  created_at: string;
};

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
 * Spreads a repayment over the costs still owed, oldest first. Returns the
 * lines to write and what's left over (an advance). `owed` is each cost's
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
  /** "owed", "part" (partly repaid), "repaid", or "unrecorded" (marked paid with no repayment on record). */
  state: "owed" | "part" | "repaid" | "unrecorded";
};

export type PersonLedger = {
  email: string;
  /** What they paid on Studio1's behalf. */
  fronted: number;
  /** Repaid to them directly (every repayment, advances included). */
  repaidDirect: number;
  /** Repaid through payroll claims. */
  repaidPayroll: number;
  /** Still owed on costs marked "To pay". */
  owed: number;
  /** Paid to them beyond what their costs needed. */
  advance: number;
  /** Costs marked paid with no repayment recorded against them: the gap an auditor will ask about. */
  unrecorded: number;
  costs: CostStanding[];
  repayments: Repayment[];
  lastRepaid: string | null;
};

/** Everyone who paid costs or was repaid, with their costs and repayments, most owed first. INR only. */
export function ledgers(
  costs: readonly FrontedCost[],
  repayments: readonly Repayment[],
  lines: readonly RepaymentLine[],
  claims: ReadonlyMap<string, ClaimPaid>,
): PersonLedger[] {
  const people = new Map<string, PersonLedger>();
  const of = (email: string) => {
    let ledger = people.get(email);
    if (!ledger) {
      ledger = {
        email,
        fronted: 0,
        repaidDirect: 0,
        repaidPayroll: 0,
        owed: 0,
        advance: 0,
        unrecorded: 0,
        costs: [],
        repayments: [],
        lastRepaid: null,
      };
      people.set(email, ledger);
    }
    return ledger;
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

  const allocated = new Map<string, number>();
  for (const line of lines)
    allocated.set(line.repayment_id, paise((allocated.get(line.repayment_id) ?? 0) + line.amount));
  for (const repayment of repayments) {
    const ledger = of(repayment.person_email);
    ledger.repaidDirect = paise(ledger.repaidDirect + repayment.amount);
    ledger.advance = paise(ledger.advance + repayment.amount - (allocated.get(repayment.id) ?? 0));
    ledger.repayments.push(repayment);
    if (!ledger.lastRepaid || repayment.paid_on > ledger.lastRepaid) ledger.lastRepaid = repayment.paid_on;
  }

  for (const ledger of people.values()) {
    ledger.costs.sort((a, b) => costDay(a.cost).localeCompare(costDay(b.cost)));
    ledger.repayments.sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.created_at.localeCompare(a.created_at));
    if (ledger.advance < 0.005) ledger.advance = 0;
  }
  return [...people.values()].sort((a, b) => b.owed - a.owed || b.fronted - a.fronted);
}
