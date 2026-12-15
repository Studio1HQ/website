import { describe, expect, it } from "vitest";
import {
  allocate,
  ledgers,
  settledOf,
  type FrontedCost,
  type Repayment,
} from "@/lib/internal/community/repayments";

const cost = (id: string, amount: number, extra: Partial<FrontedCost> = {}): FrontedCost => ({
  id,
  event_id: "e1",
  category: "food",
  description: id,
  vendor: "",
  amount,
  expected_amount: null,
  currency: "INR",
  status: "to_pay",
  due_on: null,
  paid_on: `2026-12-0${id.slice(-1)}`,
  receipt_url: null,
  created_at: "2026-12-01T00:00:00Z",
  paid_by: "indrajit@studio1hq.com",
  ...extra,
});

const repayment = (id: string, amount: number, extra: Partial<Repayment> = {}): Repayment => ({
  id,
  person_email: "indrajit@studio1hq.com",
  amount,
  currency: "INR",
  paid_on: "2026-12-10",
  method: "bank",
  reference: "UTR1",
  notes: "",
  created_by: "amitesh@studio1hq.com",
  created_at: "2026-12-10T00:00:00Z",
  ...extra,
});

describe("allocate", () => {
  it("covers the oldest costs first and splits the last one", () => {
    const split = allocate(10000, [
      { id: "c2", day: "2026-12-02", outstanding: 8000 },
      { id: "c1", day: "2026-12-01", outstanding: 5000 },
      { id: "c3", day: "2026-12-03", outstanding: 7000 },
    ]);
    expect(split.lines).toEqual([
      { expense_id: "c1", amount: 5000 },
      { expense_id: "c2", amount: 5000 },
    ]);
    expect(split.leftover).toBe(0);
  });

  it("keeps what's beyond the owed amount as an advance", () => {
    const split = allocate(1000.5, [{ id: "c1", day: "2026-12-01", outstanding: 800.25 }]);
    expect(split.lines).toEqual([{ expense_id: "c1", amount: 800.25 }]);
    expect(split.leftover).toBe(200.25);
  });

  it("skips costs already covered", () => {
    expect(allocate(100, [{ id: "c1", day: "x", outstanding: 0 }]).lines).toEqual([]);
  });
});

describe("settledOf", () => {
  it("adds direct lines and a paid payroll claim, not an open one", () => {
    const lines = [{ repayment_id: "r", expense_id: "c1", amount: 300 }];
    expect(settledOf("c1", lines, { status: "paid", amount: 200 }).total).toBe(500);
    expect(settledOf("c1", lines, { status: "approved", amount: 200 }).total).toBe(300);
  });
});

describe("ledgers", () => {
  it("shows 10k of 20k repaid, with the rest still owed", () => {
    const [ledger] = ledgers(
      [cost("c1", 12000), cost("c2", 8000)],
      [repayment("r1", 10000)],
      [{ repayment_id: "r1", expense_id: "c1", amount: 10000 }],
      new Map(),
    );
    expect(ledger.fronted).toBe(20000);
    expect(ledger.repaidDirect).toBe(10000);
    expect(ledger.owed).toBe(10000);
    expect(ledger.advance).toBe(0);
    expect(ledger.costs.map((item) => item.state)).toEqual(["part", "owed"]);
    expect(ledger.lastRepaid).toBe("2026-12-10");
  });

  it("flags costs marked paid with no repayment on record", () => {
    const [ledger] = ledgers([cost("c1", 500, { status: "paid" })], [], [], new Map());
    expect(ledger.unrecorded).toBe(500);
    expect(ledger.owed).toBe(0);
    expect(ledger.costs[0].state).toBe("unrecorded");
  });

  it("counts a paid payroll claim as repaid", () => {
    const [ledger] = ledgers(
      [cost("c1", 500, { status: "paid" })],
      [],
      [],
      new Map([["c1", { status: "paid", amount: 500 }]]),
    );
    expect(ledger.repaidPayroll).toBe(500);
    expect(ledger.unrecorded).toBe(0);
    expect(ledger.costs[0].state).toBe("repaid");
  });

  it("leaves out planned, cancelled and Studio1-paid costs", () => {
    expect(
      ledgers(
        [cost("c1", 1, { status: "planned" }), cost("c2", 1, { status: "cancelled" }), cost("c3", 1, { paid_by: null })],
        [],
        [],
        new Map(),
      ),
    ).toEqual([]);
  });
});
