import {
  deleteRows,
  insertRow,
  insertRows,
  selectRows,
  updateRows,
} from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/team/shared";
import { bestAmount } from "@/lib/internal/community/budget";
import { syncCostClaim } from "@/lib/internal/community/event-claims-sync";
import {
  REPAYMENTS_MIGRATION_HINT,
  allocate,
  costDay,
  paise,
  settledOf,
  type ClaimPaid,
  type FrontedCost,
  type Repayment,
  type RepaymentLine,
  type RepaymentMethod,
} from "@/lib/internal/community/repayments";

/**
 * Reads and writes repayments to people who paid event costs themselves
 * (repayments.ts has the rules). No session checks here: the community
 * actions check who's asking. Server only.
 */

const REPAYMENTS = "community_repayments";
const LINES = "community_repayment_lines";
const COSTS = "community_expenses";
const CLAIMS = "team_reimbursements";

type Failure = { ok: false; message: string };

const num = (value: unknown) => (value === null || value === undefined ? 0 : Number(value));

/** Every repayment and its lines. `missing` when the migration hasn't run. */
export async function loadRepayments(): Promise<
  | { ok: true; repayments: Repayment[]; lines: RepaymentLine[] }
  | { ok: false; missing: boolean; message: string }
> {
  const [repayments, lines] = await Promise.all([
    selectRows<Repayment>(
      REPAYMENTS,
      new URLSearchParams({ select: "*", order: "paid_on.desc", limit: "5000" }),
    ),
    selectRows<RepaymentLine>(
      LINES,
      new URLSearchParams({ select: "repayment_id,expense_id,amount", limit: "20000" }),
    ),
  ]);
  const failed = !repayments.ok ? repayments : !lines.ok ? lines : null;
  if (failed && !failed.ok) {
    const missing = isMissingTable(failed.message);
    if (!missing) console.error(`[community] reading repayments failed: ${failed.message}`);
    return { ok: false, missing, message: failed.message };
  }
  if (!repayments.ok || !lines.ok) return { ok: false, missing: false, message: "" };
  return {
    ok: true,
    repayments: repayments.rows.map((row) => ({ ...row, amount: num(row.amount) })),
    lines: lines.rows.map((row) => ({ ...row, amount: num(row.amount) })),
  };
}

/** Each event cost's payroll claim: its status and amount, by cost id. */
export async function loadClaimAmounts(): Promise<Map<string, ClaimPaid>> {
  const result = await selectRows<{ expense_id: string; status: string; amount: unknown }>(
    CLAIMS,
    new URLSearchParams({ select: "expense_id,status,amount", expense_id: "not.is.null", limit: "5000" }),
  );
  if (!result.ok) return new Map();
  return new Map(
    result.rows.map((row) => [row.expense_id, { status: row.status, amount: row.amount === null ? null : num(row.amount) }]),
  );
}

async function personCosts(email: string) {
  return selectRows<FrontedCost>(
    COSTS,
    new URLSearchParams({
      select: "*",
      paid_by: `eq.${email}`,
      status: "in.(to_pay,paid)",
      limit: "2000",
    }),
  );
}

/**
 * How much of a cost is settled (repayment lines plus its paid payroll
 * claim), and so what's still owed. Null before the migration.
 */
export async function costSettlement(
  cost: Pick<FrontedCost, "id" | "amount" | "expected_amount" | "status">,
): Promise<{ settled: number; outstanding: number; direct: number } | null> {
  const lines = await selectRows<RepaymentLine>(
    LINES,
    new URLSearchParams({ select: "repayment_id,expense_id,amount", expense_id: `eq.${cost.id}` }),
  );
  if (!lines.ok) return null;
  const claim = await selectRows<{ status: string; amount: unknown }>(
    CLAIMS,
    new URLSearchParams({ select: "status,amount", expense_id: `eq.${cost.id}`, limit: "1" }),
  );
  const claimRow = claim.ok ? claim.rows[0] : undefined;
  const settled = settledOf(
    cost.id,
    lines.rows.map((row) => ({ ...row, amount: num(row.amount) })),
    claimRow ? { status: claimRow.status, amount: claimRow.amount === null ? null : num(claimRow.amount) } : undefined,
  );
  const amount = paise(bestAmount(cost) ?? 0);
  return { settled: settled.total, direct: settled.direct, outstanding: paise(Math.max(0, amount - settled.total)) };
}

/**
 * Marks a cost paid once its repayments cover it, or owed again when they
 * no longer do. Only for costs someone paid that have repayments recorded:
 * costs repaid through payroll alone keep their status as payroll set it.
 */
export async function settleFromRepayments(costId: string, day: string | null): Promise<void> {
  const found = await selectRows<FrontedCost>(
    COSTS,
    new URLSearchParams({ select: "*", id: `eq.${costId}`, limit: "1" }),
  );
  const cost = found.ok ? found.rows[0] : undefined;
  if (!cost || !cost.paid_by || (cost.status !== "to_pay" && cost.status !== "paid")) return;
  const standing = await costSettlement(cost);
  if (!standing) return;
  const covered = standing.outstanding <= 0.004;
  const want = covered ? "paid" : "to_pay";
  if (want !== cost.status && (standing.direct > 0 || day === null)) {
    const result = await updateRows(
      COSTS,
      new URLSearchParams({ id: `eq.${costId}`, status: `eq.${cost.status}` }),
      {
        status: want,
        paid_on: covered ? (day ?? cost.paid_on) : null,
        updated_at: new Date().toISOString(),
      },
    );
    if (!result.ok)
      console.error(`[community] settling cost ${costId} from repayments failed: ${result.message}`);
  }
}

/**
 * Records a repayment to someone and spreads it over their oldest unpaid
 * costs. Costs it covers are marked paid; their payroll claims follow.
 */
export async function recordRepayment(input: {
  email: string;
  amount: number;
  paidOn: string;
  method: RepaymentMethod;
  reference: string;
  notes: string;
  by: string;
}): Promise<{ ok: true; covered: number; leftover: number } | Failure> {
  const costs = await personCosts(input.email);
  if (!costs.ok)
    return { ok: false, message: isMissingTable(costs.message) ? REPAYMENTS_MIGRATION_HINT : "Couldn't read their costs. Try again." };

  const existing = await selectRows<RepaymentLine>(
    LINES,
    new URLSearchParams({ select: "repayment_id,expense_id,amount", limit: "20000" }),
  );
  if (!existing.ok)
    return { ok: false, message: isMissingTable(existing.message) ? REPAYMENTS_MIGRATION_HINT : "Couldn't read repayments. Try again." };
  const claims = await loadClaimAmounts();
  const lines = existing.rows.map((row) => ({ ...row, amount: num(row.amount) }));

  // Only costs still marked "To pay" take a repayment: one marked paid was settled some other way.
  const owed = costs.rows
    .filter((cost) => cost.status === "to_pay")
    .map((cost) => ({
      id: cost.id,
      day: costDay(cost),
      outstanding: paise(Math.max(0, (bestAmount(cost) ?? 0) - settledOf(cost.id, lines, claims.get(cost.id)).total)),
    }));
  const split = allocate(input.amount, owed);

  const id = crypto.randomUUID();
  const saved = await insertRow(REPAYMENTS, {
    id,
    person_email: input.email,
    amount: paise(input.amount),
    currency: "INR",
    paid_on: input.paidOn,
    method: input.method,
    reference: input.reference,
    notes: input.notes,
    created_by: input.by,
  });
  if (!saved.ok) {
    if (isMissingTable(saved.message)) return { ok: false, message: REPAYMENTS_MIGRATION_HINT };
    if (saved.message.includes("23503")) return { ok: false, message: "Pick someone from the People list." };
    console.error(`[community] saving a repayment failed: ${saved.message}`);
    return { ok: false, message: "Couldn't save the repayment. Try again." };
  }
  if (split.lines.length) {
    const written = await insertRows(
      LINES,
      split.lines.map((line) => ({ id: crypto.randomUUID(), repayment_id: id, ...line })),
    );
    if (!written.ok) {
      // All or nothing: a repayment that isn't spread over the costs would misstate what's owed.
      await deleteRows(REPAYMENTS, new URLSearchParams({ id: `eq.${id}` }));
      console.error(`[community] spreading a repayment failed: ${written.message}`);
      return { ok: false, message: "Couldn't save the repayment. Try again." };
    }
  }
  for (const line of split.lines) {
    await settleFromRepayments(line.expense_id, input.paidOn);
    await syncCostClaim(line.expense_id);
  }
  return { ok: true, covered: paise(input.amount - split.leftover), leftover: split.leftover };
}

/** Deletes a repayment; the costs it covered are owed again (as far as nothing else covers them). */
export async function removeRepayment(id: string): Promise<{ ok: true } | Failure> {
  const lines = await selectRows<RepaymentLine>(
    LINES,
    new URLSearchParams({ select: "repayment_id,expense_id,amount", repayment_id: `eq.${id}` }),
  );
  if (!lines.ok)
    return { ok: false, message: isMissingTable(lines.message) ? REPAYMENTS_MIGRATION_HINT : "Couldn't read the repayment. Try again." };
  const removed = await deleteRows(REPAYMENTS, new URLSearchParams({ id: `eq.${id}` }));
  if (!removed.ok) {
    console.error(`[community] deleting repayment ${id} failed: ${removed.message}`);
    return { ok: false, message: "Couldn't delete the repayment. Try again." };
  }
  if (!removed.rows.length) return { ok: false, message: "That repayment isn't there any more." };
  for (const costId of new Set(lines.rows.map((line) => line.expense_id))) {
    await settleFromRepayments(costId, null);
    await syncCostClaim(costId);
  }
  return { ok: true };
}

/** True when repayments were recorded against this cost, so it can't simply be deleted. */
export async function costHasRepayments(costId: string): Promise<boolean> {
  const found = await selectRows(
    LINES,
    new URLSearchParams({ select: "id", expense_id: `eq.${costId}`, limit: "1" }),
  );
  return found.ok && found.rows.length > 0;
}
