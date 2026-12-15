import { describe, expect, it } from "vitest";
import {
  claimDescription,
  claimStep,
  costPayrollProblem,
  needsVoucher,
  type ClaimedCost,
  type CostClaim,
} from "@/lib/internal/community/event-claims";

const cost = (over: Partial<ClaimedCost> = {}): ClaimedCost => ({
  id: "c1",
  category: "food",
  description: "Pizza for 80",
  amount: 12000,
  expected_amount: 10000,
  currency: "INR",
  status: "to_pay",
  paid_by: "indrajit@studio1hq.com",
  receipt_path: "bills/x/abc.pdf",
  receipt_name: "pizza.pdf",
  receipt_url: null,
  ...over,
});

const claim = (over: Partial<CostClaim> = {}): CostClaim => ({
  id: "r1",
  status: "submitted",
  email: "indrajit@studio1hq.com",
  description: "Hack Night · Food & drinks: Pizza for 80",
  amount: 12000,
  currency: "INR",
  receipt_path: "bills/x/abc.pdf",
  receipt_name: "pizza.pdf",
  ...over,
});

describe("vouchers", () => {
  it("flags spent or owed costs with no bill, screenshot or link", () => {
    expect(needsVoucher(cost({ receipt_path: null }))).toBe(true);
    expect(needsVoucher(cost({ receipt_path: null, status: "paid" }))).toBe(
      true,
    );
    expect(
      needsVoucher(
        cost({ receipt_path: null, receipt_url: "https://drive.google.com/x" }),
      ),
    ).toBe(false);
    expect(needsVoucher(cost({ receipt_path: null, status: "planned" }))).toBe(
      false,
    );
  });

  it("won't put a teammate's repayment through without one", () => {
    expect(costPayrollProblem(cost({ receipt_path: null }))).toMatch(/voucher/);
    expect(costPayrollProblem(cost())).toBeNull();
    expect(
      costPayrollProblem(cost({ receipt_path: null, paid_by: null })),
    ).toBeNull();
    expect(
      costPayrollProblem(cost({ receipt_path: null, status: "planned" })),
    ).toBeNull();
  });
});

describe("claimStep", () => {
  it("says what it's for", () => {
    expect(claimDescription(cost(), "Hack Night")).toBe(
      "Hack Night · Food & drinks: Pizza for 80",
    );
    expect(claimDescription(cost(), null)).toBe(
      "Community · Food & drinks: Pizza for 80",
    );
  });

  it("files a claim for an owed cost a teammate paid, with the bill as its receipt", () => {
    const step = claimStep(cost(), null, "Hack Night");
    expect(step).toEqual({
      kind: "insert",
      row: {
        email: "indrajit@studio1hq.com",
        description: "Hack Night · Food & drinks: Pizza for 80",
        amount: 12000,
        currency: "INR",
        receipt_path: "bills/x/abc.pdf",
        receipt_name: "pizza.pdf",
        source: "event",
        expense_id: "c1",
        status: "submitted",
      },
    });
  });

  it("uses the estimate until the final cost is in", () => {
    const step = claimStep(cost({ amount: null }), null, "Hack Night");
    expect(step.kind === "insert" && step.row.amount).toBe(10000);
  });

  it("files nothing for planned costs, costs Studio1 paid, or nothing to repay", () => {
    expect(claimStep(cost({ status: "planned" }), null, null)).toEqual({
      kind: "none",
    });
    expect(claimStep(cost({ paid_by: null }), null, null)).toEqual({
      kind: "none",
    });
    expect(
      claimStep(cost({ amount: 0, expected_amount: 0 }), null, null),
    ).toEqual({ kind: "none" });
  });

  it("leaves a claim that already matches", () => {
    expect(claimStep(cost(), claim(), "Hack Night")).toEqual({ kind: "none" });
  });

  it("follows a new amount while waiting", () => {
    expect(claimStep(cost({ amount: 13000 }), claim(), "Hack Night")).toEqual({
      kind: "update",
      patch: {
        email: "indrajit@studio1hq.com",
        amount: 13000,
        currency: "INR",
      },
    });
  });

  it("sends an approved claim back to waiting when who or how much changes", () => {
    const step = claimStep(
      cost({ paid_by: "aryan@studio1hq.com" }),
      claim({ status: "approved" }),
      "Hack Night",
    );
    expect(step).toEqual({
      kind: "update",
      patch: {
        email: "aryan@studio1hq.com",
        amount: 12000,
        currency: "INR",
        status: "submitted",
        month: null,
        decided_by: null,
        decided_at: null,
      },
    });
  });

  it("keeps an approved claim's decision when only the wording or bill changes", () => {
    const step = claimStep(
      cost({ receipt_path: "bills/y/new.png", receipt_name: "new.png" }),
      claim({ status: "approved" }),
      "Hack Night",
    );
    expect(step).toEqual({
      kind: "update",
      patch: { receipt_path: "bills/y/new.png", receipt_name: "new.png" },
    });
  });

  it("drops the open claim once the cost is settled another way", () => {
    expect(
      claimStep(
        cost({ status: "paid" }),
        claim({ status: "approved" }),
        "Hack Night",
      ),
    ).toEqual({ kind: "delete" });
    expect(
      claimStep(cost({ status: "cancelled" }), claim(), "Hack Night"),
    ).toEqual({ kind: "delete" });
    expect(claimStep(cost({ paid_by: null }), claim(), "Hack Night")).toEqual({
      kind: "delete",
    });
  });

  it("keeps a rejected claim on record", () => {
    expect(
      claimStep(
        cost({ status: "paid" }),
        claim({ status: "rejected" }),
        "Hack Night",
      ),
    ).toEqual({ kind: "none" });
  });

  it("only moves a paid claim's receipt", () => {
    expect(
      claimStep(
        cost({ status: "paid", amount: 99 }),
        claim({ status: "paid" }),
        "Other",
      ),
    ).toEqual({ kind: "none" });
    expect(
      claimStep(
        cost({ status: "paid", receipt_path: "bills/z/b.pdf" }),
        claim({ status: "paid" }),
        "Hack Night",
      ),
    ).toEqual({
      kind: "update",
      patch: { receipt_path: "bills/z/b.pdf", receipt_name: "pizza.pdf" },
    });
  });
});

describe("claimStep after direct repayments", () => {
  it("claims only what's still owed", () => {
    const step = claimStep(cost(), null, "Hackathon", 400);
    expect(step.kind).toBe("insert");
    if (step.kind === "insert") expect(step.row.amount).toBe(400);
  });

  it("drops the open claim once a repayment covers the cost", () => {
    expect(claimStep(cost(), claim(), "Hackathon", 0).kind).toBe("delete");
  });
});
