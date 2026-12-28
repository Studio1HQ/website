import {
  deleteRows,
  insertRow,
  insertRows,
  selectRows,
  updateRows,
  upsertRows,
} from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/team/shared";
import { bestAmount } from "@/lib/internal/community/budget";
import { syncCostClaim } from "@/lib/internal/community/event-claims-sync";
import {
  REPAYMENTS_MIGRATION_HINT,
  allocate,
  costDay,
  kindOf,
  monthName,
  paise,
  settledOf,
  statusOf,
  type ClaimPaid,
  type FrontedCost,
  type PaymentKind,
  type Repayment,
  type RepaymentLine,
  type RepaymentMethod,
} from "@/lib/internal/community/repayments";

/**
 * Reads and writes payments to people for community spend (repayments.ts
 * has the rules). No session checks here: the community actions and
 * payroll check who's asking. Server only.
 */

const PAYMENTS = "community_repayments";
const LINES = "community_repayment_lines";
const COSTS = "community_expenses";
const CLAIMS = "team_reimbursements";

type Failure = { ok: false; message: string };

const num = (value: unknown) =>
  value === null || value === undefined ? 0 : Number(value);
const asLine = (row: RepaymentLine) => ({ ...row, amount: num(row.amount) });

function failed(message: string, doing: string): Failure {
  if (isMissingTable(message))
    return { ok: false, message: REPAYMENTS_MIGRATION_HINT };
  console.error(`[community] ${doing} failed: ${message}`);
  return { ok: false, message: "Couldn't save. Try again in a minute." };
}

/** Money asked for that nobody has paid or turned down, oldest first; empty when it can't be read. */
export async function openMoneyRequests(): Promise<
  { id: string; amount: number; kind: string; purpose: string; requested_by: string }[]
> {
  const result = await selectRows<{
    id: string;
    amount: unknown;
    kind: string;
    purpose: string | null;
    requested_by: string | null;
  }>(
    PAYMENTS,
    new URLSearchParams({
      select: "id,amount,kind,purpose,requested_by",
      status: "eq.requested",
      order: "created_at.asc",
      limit: "200",
    }),
  );
  if (!result.ok) {
    if (!isMissingTable(result.message))
      console.error(`[community] reading money requests failed: ${result.message}`);
    return [];
  }
  return result.rows.map((row) => ({
    ...row,
    amount: num(row.amount),
    purpose: row.purpose ?? "",
    requested_by: row.requested_by ?? "",
  }));
}

/** Every payment and its lines. `missing` when the migrations haven't run. */
export async function loadRepayments(): Promise<
  | { ok: true; repayments: Repayment[]; lines: RepaymentLine[] }
  | { ok: false; missing: boolean; message: string }
> {
  const [payments, lines] = await Promise.all([
    selectRows<Repayment>(
      PAYMENTS,
      new URLSearchParams({
        select: "*",
        order: "created_at.desc",
        limit: "5000",
      }),
    ),
    selectRows<RepaymentLine>(
      LINES,
      new URLSearchParams({ select: "repayment_id,expense_id,amount", limit: "20000" }),
    ),
  ]);
  if (!payments.ok || !lines.ok) {
    const message = !payments.ok
      ? payments.message
      : !lines.ok
        ? lines.message
        : "";
    const missing = isMissingTable(message);
    if (!missing)
      console.error(`[community] reading payments failed: ${message}`);
    return { ok: false, missing, message };
  }
  return {
    ok: true,
    repayments: payments.rows.map((row) => ({
      ...row,
      amount: num(row.amount),
    })),
    lines: lines.rows.map(asLine),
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

/**
 * Marks a cost paid once what's settled covers it, or owed again when it no
 * longer does. Only for costs someone paid that have payments against them
 * (or had, when `reopen`): ones repaid through an older payroll claim alone
 * keep the status payroll gave them.
 */
export async function settleFromRepayments(
  costId: string,
  day: string | null,
  reopen = false,
): Promise<void> {
  const found = await selectRows<FrontedCost>(
    COSTS,
    new URLSearchParams({ select: "*", id: `eq.${costId}`, limit: "1" }),
  );
  const cost = found.ok ? found.rows[0] : undefined;
  if (
    !cost ||
    !cost.paid_by ||
    (cost.status !== "to_pay" && cost.status !== "paid")
  )
    return;
  const [lines, claim] = await Promise.all([
    selectRows<RepaymentLine>(
      LINES,
      new URLSearchParams({
        select: "repayment_id,expense_id,amount",
        expense_id: `eq.${costId}`,
      }),
    ),
    selectRows<{ status: string; amount: unknown }>(
      CLAIMS,
      new URLSearchParams({
        select: "status,amount",
        expense_id: `eq.${costId}`,
        limit: "1",
      }),
    ),
  ]);
  if (!lines.ok) return;
  const claimRow = claim.ok ? claim.rows[0] : undefined;
  const settled = settledOf(
    costId,
    lines.rows.map(asLine),
    claimRow
      ? {
          status: claimRow.status,
          amount: claimRow.amount === null ? null : num(claimRow.amount),
        }
      : undefined,
  );
  if (settled.direct <= 0 && !reopen) return;
  const covered = paise((bestAmount(cost) ?? 0) - settled.total) <= 0.004;
  const want = covered ? "paid" : "to_pay";
  if (want === cost.status) return;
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
    console.error(
      `[community] settling cost ${costId} failed: ${result.message}`,
    );
}

/**
 * Spreads every paid payment's unused money over the person's costs still
 * owed, oldest payment and oldest cost first (an event-tagged payment only
 * over that event's costs). Run after money is paid and after a cost they
 * paid is saved, so upfront money is used up by the costs they add later.
 */
export async function applyPayments(email: string): Promise<void> {
  const [payments, costs, claims] = await Promise.all([
    selectRows<Repayment>(
      PAYMENTS,
      new URLSearchParams({
        select: "*",
        person_email: `eq.${email}`,
        status: "eq.paid",
        order: "paid_on.asc,created_at.asc",
      }),
    ),
    selectRows<FrontedCost>(
      COSTS,
      new URLSearchParams({
        select: "*",
        paid_by: `eq.${email}`,
        status: "eq.to_pay",
        limit: "2000",
      }),
    ),
    loadClaimAmounts(),
  ]);
  if (!payments.ok || !costs.ok || !payments.rows.length || !costs.rows.length)
    return;
  const ids = payments.rows.map((payment) => payment.id);
  const costIds = costs.rows.map((cost) => cost.id);
  const existing = await selectRows<RepaymentLine>(
    LINES,
    new URLSearchParams({
      select: "repayment_id,expense_id,amount",
      or: `(repayment_id.in.(${ids.join(",")}),expense_id.in.(${costIds.join(",")}))`,
      limit: "20000",
    }),
  );
  if (!existing.ok) return;
  const lines = existing.rows.map(asLine);
  const touched = new Map<string, string | null>();

  for (const payment of payments.rows) {
    const used = lines
      .filter((line) => line.repayment_id === payment.id)
      .reduce((sum, line) => sum + line.amount, 0);
    const left = paise(num(payment.amount) - used);
    if (left <= 0.004) continue;
    const owed = costs.rows
      .filter((cost) => !payment.event_id || cost.event_id === payment.event_id)
      .map((cost) => ({
        id: cost.id,
        day: costDay(cost),
        outstanding: paise(
          Math.max(
            0,
            (bestAmount(cost) ?? 0) -
              settledOf(cost.id, lines, claims.get(cost.id)).total,
          ),
        ),
      }));
    const split = allocate(left, owed);
    if (!split.lines.length) continue;
    const written = await insertRows(
      LINES,
      split.lines.map((line) => ({
        id: crypto.randomUUID(),
        repayment_id: payment.id,
        ...line,
      })),
    );
    if (!written.ok) {
      console.error(
        `[community] spreading payment ${payment.id} failed: ${written.message}`,
      );
      return;
    }
    for (const line of split.lines) {
      lines.push({ repayment_id: payment.id, ...line });
      touched.set(line.expense_id, payment.paid_on);
    }
  }
  for (const [costId, day] of touched) {
    await settleFromRepayments(costId, day);
    await syncCostClaim(costId);
  }
}

export type PaymentInput = {
  email: string;
  amount: number;
  kind: PaymentKind;
  /** "requested" logs an ask; otherwise it's paid now, or scheduled when the method is payroll. */
  request: boolean;
  paidOn: string | null;
  method: RepaymentMethod;
  payrollMonth: string | null;
  reference: string;
  notes: string;
  eventId: string | null;
  forMonth: string | null;
  purpose: string;
  tags: string[];
  by: string;
};

/** The approved claim that puts a payment on a payslip month. */
async function scheduleOnPayroll(
  paymentId: string,
  input: {
    email: string;
    amount: number;
    payrollMonth: string;
    purpose: string;
    kind: PaymentKind;
    by: string;
  },
) {
  return insertRow(CLAIMS, {
    id: crypto.randomUUID(),
    email: input.email,
    amount: paise(input.amount),
    currency: "INR",
    description:
      `Community ${input.kind === "advance" ? "advance" : "costs repaid"}${input.purpose ? ` · ${input.purpose}` : ""}`.slice(
        0,
        200,
      ),
    source: "event",
    status: "approved",
    month: `${input.payrollMonth}-01`,
    decided_by: input.by,
    decided_at: new Date().toISOString(),
    repayment_id: paymentId,
  });
}

/** Logs a payment: requested, scheduled into payroll, or paid now (then spread over their costs). */
export async function recordPayment(
  input: PaymentInput,
): Promise<{ ok: true; message: string } | Failure> {
  const viaPayroll = !input.request && input.method === "payroll";
  const status = input.request
    ? "requested"
    : viaPayroll
      ? "scheduled"
      : "paid";
  const id = crypto.randomUUID();
  const saved = await insertRow(PAYMENTS, {
    id,
    person_email: input.email,
    amount: paise(input.amount),
    currency: "INR",
    kind: input.kind,
    status,
    paid_on: status === "paid" ? input.paidOn : null,
    method: input.method,
    payroll_month: viaPayroll ? `${input.payrollMonth}-01` : null,
    reference: input.reference,
    notes: input.notes,
    event_id: input.eventId,
    for_month: input.forMonth,
    purpose: input.purpose,
    tags: input.tags,
    requested_by: input.request ? input.by : "",
    decided_by: input.request ? "" : input.by,
    decided_at: input.request ? null : new Date().toISOString(),
    created_by: input.by,
  });
  if (!saved.ok) {
    if (saved.message.includes("23503"))
      return { ok: false, message: "Pick someone from the People list." };
    return failed(saved.message, "saving a payment");
  }
  if (viaPayroll) {
    const claim = await scheduleOnPayroll(id, {
      ...input,
      payrollMonth: input.payrollMonth!,
    });
    if (!claim.ok) {
      await deleteRows(PAYMENTS, new URLSearchParams({ id: `eq.${id}` }));
      return failed(claim.message, "adding a payment to payroll");
    }
    return {
      ok: true,
      message: `Added to the ${monthName(input.payrollMonth!)} payroll`,
    };
  }
  if (status === "paid") await applyPayments(input.email);
  return {
    ok: true,
    message: input.request ? "Request logged" : "Payment saved",
  };
}

/** Pays a requested payment now, or schedules it into a payroll month. */
export async function payRequest(
  id: string,
  pay: {
    method: RepaymentMethod;
    paidOn: string | null;
    payrollMonth: string | null;
    reference: string;
    amount: number;
    by: string;
  },
): Promise<{ ok: true; message: string } | Failure> {
  const found = await selectRows<Repayment>(
    PAYMENTS,
    new URLSearchParams({ select: "*", id: `eq.${id}`, limit: "1" }),
  );
  if (!found.ok) return failed(found.message, "reading a request");
  const request = found.rows[0];
  if (!request || statusOf(request) !== "requested")
    return { ok: false, message: "That request was already decided. Reload." };
  const viaPayroll = pay.method === "payroll";
  const updated = await updateRows(
    PAYMENTS,
    new URLSearchParams({ id: `eq.${id}`, status: "eq.requested" }),
    {
      amount: paise(pay.amount),
      status: viaPayroll ? "scheduled" : "paid",
      method: pay.method,
      paid_on: viaPayroll ? null : pay.paidOn,
      payroll_month: viaPayroll ? `${pay.payrollMonth}-01` : null,
      reference: pay.reference,
      decided_by: pay.by,
      decided_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  );
  if (!updated.ok) return failed(updated.message, "paying a request");
  // Paying less than was asked (₹50,000 of a ₹1 lakh request) keeps the rest
  // open as its own request, so it's never lost.
  const rest = paise(request.amount - pay.amount);
  let restNote = "";
  if (rest > 0.004) {
    const kept = await insertRow(PAYMENTS, {
      id: crypto.randomUUID(),
      person_email: request.person_email,
      amount: rest,
      currency: request.currency || "INR",
      kind: kindOf(request),
      status: "requested",
      paid_on: null,
      method: request.method,
      payroll_month: null,
      reference: "",
      notes: [
        `Rest of a ${paise(request.amount).toLocaleString("en-IN")} request: ${paise(pay.amount).toLocaleString("en-IN")} was paid on ${pay.paidOn ?? "payroll"}.`,
        request.notes,
      ]
        .filter(Boolean)
        .join("\n"),
      event_id: request.event_id ?? null,
      for_month: request.for_month ?? null,
      purpose: request.purpose ?? "",
      tags: request.tags ?? [],
      requested_by: request.requested_by ?? "",
      decided_by: "",
      decided_at: null,
      created_by: request.created_by,
    });
    if (!kept.ok) return failed(kept.message, "keeping the rest of a request open");
    restNote = ` · ₹${rest.toLocaleString("en-IN")} still requested`;
  }
  if (viaPayroll) {
    const claim = await scheduleOnPayroll(id, {
      email: request.person_email,
      amount: pay.amount,
      payrollMonth: pay.payrollMonth!,
      purpose: request.purpose ?? "",
      kind: request.kind === "advance" ? "advance" : "repayment",
      by: pay.by,
    });
    if (!claim.ok) {
      await updateRows(PAYMENTS, new URLSearchParams({ id: `eq.${id}` }), {
        status: "requested",
        payroll_month: null,
        decided_by: "",
        decided_at: null,
      });
      return failed(claim.message, "adding a request to payroll");
    }
    return {
      ok: true,
      message: `Added to the ${monthName(pay.payrollMonth!)} payroll${restNote}`,
    };
  }
  await applyPayments(request.person_email);
  return { ok: true, message: `Marked paid${restNote}` };
}

/** Turns down a request. */
export async function rejectRequest(
  id: string,
  by: string,
): Promise<{ ok: true } | Failure> {
  const result = await updateRows(
    PAYMENTS,
    new URLSearchParams({ id: `eq.${id}`, status: "eq.requested" }),
    {
      status: "rejected",
      decided_by: by,
      decided_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  );
  if (!result.ok) return failed(result.message, "rejecting a request");
  return result.count
    ? { ok: true }
    : { ok: false, message: "That request was already decided. Reload." };
}

/** Deletes a payment logged by mistake. One already paid out on a sent payslip can't go: delete that payslip first. */
export async function removeRepayment(
  id: string,
): Promise<{ ok: true } | Failure> {
  const found = await selectRows<Repayment>(
    PAYMENTS,
    new URLSearchParams({ select: "*", id: `eq.${id}`, limit: "1" }),
  );
  if (!found.ok) return failed(found.message, "reading a payment");
  const payment = found.rows[0];
  if (!payment)
    return { ok: false, message: "That payment isn't there any more." };
  if (payment.method === "payroll" && statusOf(payment) === "paid")
    return {
      ok: false,
      message:
        "It went out on a payslip. Delete that payslip in Payroll first.",
    };
  const lines = await selectRows<RepaymentLine>(
    LINES,
    new URLSearchParams({ select: "expense_id", repayment_id: `eq.${id}` }),
  );
  const removed = await deleteRows(
    PAYMENTS,
    new URLSearchParams({ id: `eq.${id}` }),
  );
  if (!removed.ok) return failed(removed.message, "deleting a payment");
  // Its lines and payroll claim went with it (on delete cascade): reopen the costs it covered.
  for (const costId of new Set(
    lines.ok ? lines.rows.map((line) => line.expense_id) : [],
  )) {
    await settleFromRepayments(costId, null, true);
    await syncCostClaim(costId);
  }
  await applyPayments(payment.person_email);
  return { ok: true };
}

/**
 * Payroll's side: claims on a payslip that just went out pay the payments
 * they carry (on `day`); a deleted payslip puts them back to scheduled.
 */
export async function settlePayrollPayments(
  claimIds: string[],
  paid: boolean,
  day: string,
): Promise<void> {
  if (!claimIds.length) return;
  const claims = await selectRows<{ repayment_id: string | null }>(
    CLAIMS,
    new URLSearchParams({
      select: "repayment_id",
      id: `in.(${claimIds.join(",")})`,
      repayment_id: "not.is.null",
    }),
  );
  if (!claims.ok) return;
  const ids = claims.rows
    .map((row) => row.repayment_id)
    .filter((value): value is string => Boolean(value));
  if (!ids.length) return;
  const payments = await selectRows<Repayment>(
    PAYMENTS,
    new URLSearchParams({ select: "*", id: `in.(${ids.join(",")})` }),
  );
  if (!payments.ok) return;
  for (const payment of payments.rows) {
    if (paid && statusOf(payment) === "scheduled") {
      await updateRows(
        PAYMENTS,
        new URLSearchParams({ id: `eq.${payment.id}`, status: "eq.scheduled" }),
        {
          status: "paid",
          paid_on: day,
          updated_at: new Date().toISOString(),
        },
      );
      await applyPayments(payment.person_email);
    } else if (!paid && statusOf(payment) === "paid") {
      await updateRows(
        PAYMENTS,
        new URLSearchParams({ id: `eq.${payment.id}`, status: "eq.paid" }),
        {
          status: "scheduled",
          paid_on: null,
          updated_at: new Date().toISOString(),
        },
      );
      // Money taken back off: delete its lines and reopen what they covered.
      const lines = await selectRows<RepaymentLine>(
        LINES,
        new URLSearchParams({
          select: "expense_id",
          repayment_id: `eq.${payment.id}`,
        }),
      );
      if (lines.ok && lines.rows.length) {
        await deleteRows(
          LINES,
          new URLSearchParams({ repayment_id: `eq.${payment.id}` }),
        );
        for (const costId of new Set(
          lines.rows.map((line) => line.expense_id),
        )) {
          await settleFromRepayments(costId, null, true);
          await syncCostClaim(costId);
        }
      }
    }
  }
}

/** True when payments were recorded against this cost, so it can't simply be deleted. */
export async function costHasRepayments(costId: string): Promise<boolean> {
  const found = await selectRows(
    LINES,
    new URLSearchParams({ select: "id", expense_id: `eq.${costId}`, limit: "1" }),
  );
  return found.ok && found.rows.length > 0;
}

/** After a cost is saved: upfront money they hold covers it, and paid or owed follows what's settled. */
export async function afterCostSaved(costId: string): Promise<void> {
  const found = await selectRows<{ paid_by?: string | null }>(
    COSTS,
    new URLSearchParams({ select: "*", id: `eq.${costId}`, limit: "1" }),
  );
  const payer = found.ok ? found.rows[0]?.paid_by : null;
  if (await costHasRepayments(costId))
    await settleFromRepayments(costId, null, true);
  if (payer) await applyPayments(payer);
}

/** Monthly budgets: month → amount. Empty before the migration. */
export async function loadMonthBudgets(): Promise<{
  ok: boolean;
  missing: boolean;
  budgets: Record<string, number>;
}> {
  const result = await selectRows<{ month: string; amount: unknown }>(
    "community_budgets",
    new URLSearchParams({ select: "month,amount", limit: "600" }),
  );
  if (!result.ok)
    return { ok: false, missing: isMissingTable(result.message), budgets: {} };
  return {
    ok: true,
    missing: false,
    budgets: Object.fromEntries(
      result.rows.map((row) => [row.month, num(row.amount)]),
    ),
  };
}

/** Sets (or, with null, clears) a month's community budget. */
export async function saveMonthBudget(
  month: string,
  amount: number | null,
  by: string,
): Promise<{ ok: true } | Failure> {
  const result =
    amount === null
      ? await deleteRows(
          "community_budgets",
          new URLSearchParams({ month: `eq.${month}` }),
          "month",
        )
      : await upsertRows(
          "community_budgets",
          [
            {
              month,
              amount: paise(amount),
              currency: "INR",
              updated_by: by,
              updated_at: new Date().toISOString(),
            },
          ],
          { onConflict: "month" },
        );
  if (!result.ok) {
    if (isMissingTable(result.message))
      return { ok: false, message: REPAYMENTS_MIGRATION_HINT };
    return failed(result.message, "saving a month's budget");
  }
  return { ok: true };
}
