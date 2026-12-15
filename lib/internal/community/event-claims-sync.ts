import {
  deleteRows,
  insertRow,
  selectRows,
  updateRows,
} from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/team/shared";
import { bestAmount } from "@/lib/internal/community/budget";
import {
  claimStep,
  type ClaimedCost,
  type CostClaim,
} from "@/lib/internal/community/event-claims";

/**
 * Keeps an event cost's payroll claim in step with the cost
 * (event-claims.ts has the rules), and marks costs paid when the payslip
 * that repaid them goes out. No session checks here: the community actions
 * and payroll check who's asking. Server only.
 */

const CLAIMS = "team_reimbursements";
const COSTS = "community_expenses";

/** Brings the cost's claim in line with the cost as saved. Never fails the cost's own save. */
export async function syncCostClaim(costId: string): Promise<void> {
  const cost = await selectRows<ClaimedCost & { event_id: string | null }>(
    COSTS,
    new URLSearchParams({ select: "*", id: `eq.${costId}`, limit: "1" }),
  );
  if (!cost.ok || !cost.rows[0]) return;
  const line = cost.rows[0];
  // Before the migration: no one to repay, and no claims pointing at costs.
  if (line.paid_by === undefined) return;

  const claims = await selectRows<CostClaim>(
    CLAIMS,
    new URLSearchParams({
      select:
        "id,status,email,description,amount,currency,receipt_path,receipt_name",
      expense_id: `eq.${costId}`,
      limit: "1",
    }),
  );
  if (!claims.ok) {
    if (!isMissingTable(claims.message))
      console.error(
        `[community] reading the claim for cost ${costId} failed: ${claims.message}`,
      );
    return;
  }
  const claim = claims.rows[0]
    ? {
        ...claims.rows[0],
        amount:
          claims.rows[0].amount === null ? null : Number(claims.rows[0].amount),
      }
    : null;

  let eventName: string | null = null;
  if (line.event_id) {
    const event = await selectRows<{ name: string }>(
      "community_events",
      new URLSearchParams({
        select: "name",
        id: `eq.${line.event_id}`,
        limit: "1",
      }),
    );
    eventName = event.ok ? (event.rows[0]?.name ?? null) : null;
  }

  // Parts repaid directly come off what payroll repays.
  const owed = await directlyOwed(line);
  const step = claimStep(line, claim, eventName, owed);
  const result =
    step.kind === "insert"
      ? await insertRow(CLAIMS, { id: crypto.randomUUID(), ...step.row })
      : step.kind === "update" && claim
        ? await updateRows(
            CLAIMS,
            new URLSearchParams({
              id: `eq.${claim.id}`,
              status: `eq.${claim.status}`,
            }),
            step.patch,
          )
        : step.kind === "delete" && claim
          ? await deleteRows(
              CLAIMS,
              new URLSearchParams({
                id: `eq.${claim.id}`,
                status: "in.(submitted,approved)",
              }),
            )
          : null;
  if (result && !result.ok)
    console.error(
      `[community] updating the claim for cost ${costId} failed: ${result.message}`,
    );
}

/**
 * Before a cost is deleted: its open claim goes with it. True when a paid
 * claim still shows its bill, so the file has to stay.
 */
export async function releaseCostClaim(
  costId: string,
): Promise<{ keepBill: boolean }> {
  const removed = await deleteRows(
    CLAIMS,
    new URLSearchParams({
      expense_id: `eq.${costId}`,
      status: "in.(submitted,approved,rejected)",
    }),
  );
  if (!removed.ok && !isMissingTable(removed.message))
    console.error(
      `[community] removing the claim for cost ${costId} failed: ${removed.message}`,
    );
  const paid = await selectRows(
    CLAIMS,
    new URLSearchParams({
      select: "id",
      expense_id: `eq.${costId}`,
      status: "eq.paid",
      limit: "1",
    }),
  );
  return { keepBill: paid.ok && paid.rows.length > 0 };
}

/**
 * The costs behind claims a payslip just paid are paid too (on `day`); a
 * deleted payslip puts them back to owed.
 */
export async function settleCosts(
  costIds: (string | null | undefined)[],
  paid: boolean,
  day: string,
): Promise<void> {
  const ids = [
    ...new Set(
      costIds.filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      ),
    ),
  ];
  if (!ids.length) return;
  const result = await updateRows(
    COSTS,
    new URLSearchParams({
      id: `in.(${ids.join(",")})`,
      status: paid ? "eq.to_pay" : "eq.paid",
    }),
    paid
      ? { status: "paid", paid_on: day, updated_at: new Date().toISOString() }
      : {
          status: "to_pay",
          paid_on: null,
          updated_at: new Date().toISOString(),
        },
  );
  if (!result.ok)
    console.error(
      `[community] marking event costs ${paid ? "paid" : "owed"} failed: ${result.message}`,
    );
}

export type CostClaimState = { status: string; month: string | null };

/** Each event cost's payroll claim: where it stands, by cost id. Empty before the migration. */
export async function loadCostClaims(): Promise<Map<string, CostClaimState>> {
  const result = await selectRows<{
    expense_id: string;
    status: string;
    month: string | null;
  }>(
    CLAIMS,
    new URLSearchParams({
      select: "expense_id,status,month",
      expense_id: "not.is.null",
      limit: "2000",
    }),
  );
  if (!result.ok) {
    if (!isMissingTable(result.message))
      console.error(
        `[community] reading event cost claims failed: ${result.message}`,
      );
    return new Map();
  }
  return new Map(
    result.rows.map((row) => [
      row.expense_id,
      { status: row.status, month: row.month ? row.month.slice(0, 7) : null },
    ]),
  );
}

/** The cost less what was repaid directly (repayment lines); null before that migration or when none were. */
async function directlyOwed(cost: ClaimedCost): Promise<number | null> {
  const lines = await selectRows<{ amount: unknown }>(
    "community_repayment_lines",
    new URLSearchParams({ select: "amount", expense_id: `eq.${cost.id}` }),
  );
  if (!lines.ok || !lines.rows.length) return null;
  const direct = lines.rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  return Math.max(0, Math.round(((bestAmount(cost) ?? 0) - direct) * 100) / 100);
}
