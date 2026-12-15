import { bestAmount } from "@/lib/internal/community/budget";
import {
  EXPENSE_CATEGORIES,
  labelOf,
  type Expense,
} from "@/lib/internal/community/schema";

/**
 * Event costs a teammate paid out of their own pocket, and the expense
 * claim that repays them through payroll. Pure, and safe for client
 * components; event-claims-sync.ts does the reading and writing.
 *
 * While a cost is owed ("To pay") and says who paid it, that teammate has
 * one claim for it (team_reimbursements, source "event"), kept in step
 * with the cost: its amount, what it was for, and the bill as the receipt.
 * Founders approve the claim onto a payslip month like any other; the
 * payslip going out marks the cost paid. Part of a cost repaid directly
 * (repayments.ts) leaves the claim for the rest only.
 */

export const EVENT_PAYROLL_MIGRATION_HINT =
  "Repaying a teammate through payroll needs supabase/migrations/20261213120000_event_cost_payroll.sql run in Supabase first.";

/** The cost's columns the claim follows. */
export type ClaimedCost = Pick<
  Expense,
  | "id"
  | "category"
  | "description"
  | "amount"
  | "expected_amount"
  | "currency"
  | "status"
> & {
  paid_by?: string | null;
  receipt_path?: string | null;
  receipt_name?: string | null;
  receipt_url?: string | null;
};

/** The claim's columns that follow the cost. */
export type CostClaim = {
  id: string;
  status: string;
  email: string;
  description: string;
  amount: number | null;
  currency: string;
  receipt_path: string | null;
  receipt_name: string | null;
};

/** True when a cost has its voucher: an uploaded bill or screenshot, or an older Drive link. */
export function hasVoucher(
  cost: Pick<ClaimedCost, "receipt_path" | "receipt_url">,
) {
  return Boolean(cost.receipt_path || cost.receipt_url);
}

/** Spent or owed: the costs that need a voucher. */
export function needsVoucher(
  cost: Pick<ClaimedCost, "status" | "receipt_path" | "receipt_url">,
) {
  return (
    (cost.status === "to_pay" || cost.status === "paid") && !hasVoucher(cost)
  );
}

/** Why a cost can't be saved as it is, or null. A teammate is only repaid against a voucher. */
export function costPayrollProblem(cost: {
  status?: unknown;
  paid_by?: unknown;
  receipt_path?: unknown;
  receipt_url?: unknown;
}) {
  if (
    cost.paid_by &&
    cost.status === "to_pay" &&
    !(cost.receipt_path || cost.receipt_url)
  )
    return "Add the bill or a screenshot of the payment first: a teammate is only repaid against a voucher.";
  return null;
}

/** What the claim says it's for: "Hackathon · Food: Pizza for 80". */
export function claimDescription(
  cost: Pick<ClaimedCost, "category" | "description">,
  eventName: string | null,
) {
  const what = `${labelOf(EXPENSE_CATEGORIES, cost.category)}: ${cost.description.trim()}`;
  return `${eventName?.trim() || "Community"} · ${what}`
    .replace(/\s+/g, " ")
    .slice(0, 200);
}

export type ClaimStep =
  | { kind: "none" }
  | { kind: "insert"; row: Record<string, unknown> }
  | { kind: "update"; patch: Record<string, unknown> }
  | { kind: "delete" };

/**
 * What the cost's claim needs, given the cost as saved and its claim (if
 * any). A claim that's been paid only follows the bill; one an admin
 * already decided goes back to waiting when who or how much changes.
 */
export function claimStep(
  cost: ClaimedCost,
  claim: CostClaim | null,
  eventName: string | null,
  /** What's still owed after direct repayments (repayments.ts); the whole cost when left out. */
  owed?: number | null,
): ClaimStep {
  const amount = owed === undefined || owed === null ? bestAmount(cost) : owed;
  const wanted =
    Boolean(cost.paid_by) &&
    cost.status === "to_pay" &&
    amount !== null &&
    amount > 0;
  const fields = {
    email: cost.paid_by ?? "",
    description: claimDescription(cost, eventName),
    amount,
    currency: cost.currency || "INR",
    receipt_path: cost.receipt_path ?? null,
    receipt_name: cost.receipt_path ? (cost.receipt_name ?? null) : null,
  };

  if (!claim) {
    return wanted
      ? {
          kind: "insert",
          row: {
            ...fields,
            source: "event",
            expense_id: cost.id,
            status: "submitted",
          },
        }
      : { kind: "none" };
  }

  const receipt =
    claim.receipt_path !== fields.receipt_path ||
    claim.receipt_name !== fields.receipt_name
      ? { receipt_path: fields.receipt_path, receipt_name: fields.receipt_name }
      : {};
  if (claim.status === "paid") {
    return Object.keys(receipt).length
      ? { kind: "update", patch: receipt }
      : { kind: "none" };
  }
  if (!wanted) {
    // Settled another way (paid outside payroll, cancelled, Studio1 paid
    // it after all): the open claim goes. A rejected one stays on record.
    return claim.status === "rejected" ? { kind: "none" } : { kind: "delete" };
  }

  const changed =
    claim.email !== fields.email ||
    claim.amount !== fields.amount ||
    claim.currency !== fields.currency;
  const patch: Record<string, unknown> = { ...receipt };
  if (claim.description !== fields.description)
    patch.description = fields.description;
  if (changed) {
    Object.assign(patch, {
      email: fields.email,
      amount: fields.amount,
      currency: fields.currency,
    });
    // Someone else, or another amount: a decision on the old one doesn't hold.
    if (claim.status !== "submitted")
      Object.assign(patch, {
        status: "submitted",
        month: null,
        decided_by: null,
        decided_at: null,
      });
  }
  return Object.keys(patch).length
    ? { kind: "update", patch }
    : { kind: "none" };
}
