import { describe, expect, it } from "vitest";
import { lopAmount, paidDays } from "@/lib/internal/team/payroll-math";
import { cleanPayDetails } from "@/lib/internal/team/people";
import { maskedAccount, payPeriod } from "@/lib/internal/team/payslip-pdf";
import {
  daysInMonth,
  defaultPayDate,
  firstEarningLabel,
  labelWithPercent,
  percentOf,
} from "@/lib/internal/team/shared";

describe("month lengths", () => {
  it("uses the real days in each month, never a fixed 30", () => {
    expect(daysInMonth("2026-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2026-04")).toBe(30);
    expect(daysInMonth("2026-12")).toBe(31);
    expect(paidDays("2026-02", 0)).toBe(28);
    expect(paidDays("2026-12", 1)).toBe(30);
  });

  it("works out loss of pay per day of that month", () => {
    expect(lopAmount(28000, "2026-02", 1)).toBe(1000);
    expect(lopAmount(31000, "2026-12", 1)).toBe(1000);
    expect(lopAmount(30000, "2026-11", 2)).toBe(2000);
  });
});

describe("pay date", () => {
  it("defaults to the 1st of the next month, across a year end", () => {
    expect(defaultPayDate("2026-11")).toBe("2026-12-01");
    expect(defaultPayDate("2026-12")).toBe("2027-01-01");
  });
});

describe("tax percentages", () => {
  it("shows TDS and tax as a share of gross", () => {
    expect(percentOf(1000, 20000)).toBe("5%");
    expect(labelWithPercent({ label: "TDS", amount: 1000 }, 20000)).toBe(
      "TDS (5%)",
    );
    expect(
      labelWithPercent({ label: "Professional tax", amount: 200 }, 30000),
    ).toBe("Professional tax (0.67%)");
  });

  it("leaves other lines, and labels that already have a %, alone", () => {
    expect(
      labelWithPercent({ label: "Loss of pay (1 day)", amount: 1000 }, 20000),
    ).toBe("Loss of pay (1 day)");
    expect(labelWithPercent({ label: "TDS 10%", amount: 2000 }, 20000)).toBe(
      "TDS 10%",
    );
    expect(labelWithPercent({ label: "TDS", amount: 1000 }, 0)).toBe("TDS");
  });
});

describe("payroll details", () => {
  it("cleans PAN and account numbers", () => {
    const clean = cleanPayDetails({
      pan: "abcde 1234f",
      bank_account: "1234 5678-9012",
      department: " Eng ",
      left_on: "2025-03-31",
    });
    expect(clean).toEqual({
      ok: true,
      details: {
        department: "Eng",
        pay_mode: "",
        bank_account: "123456789012",
        pan: "ABCDE1234F",
        left_on: "2025-03-31",
      },
    });
  });

  it("refuses a malformed PAN or date", () => {
    expect(cleanPayDetails({ pan: "12345" }).ok).toBe(false);
    expect(cleanPayDetails({ left_on: "31/03/2025" }).ok).toBe(false);
  });

  it("prints only the last 4 digits of the account", () => {
    expect(maskedAccount("123456789012")).toBe("XXXX9012");
    expect(maskedAccount("")).toBe("");
  });

  it("starts the pay period on the joining day and ends it on the leaving day", () => {
    expect(payPeriod("2026-02")).toBe("1–28 Feb 2026");
    expect(payPeriod("2026-12", "2026-12-10")).toBe("10–31 Dec 2026");
    expect(payPeriod("2026-03", "2025-01-01", "2026-03-15")).toBe(
      "1–15 Mar 2026",
    );
  });

  it("starts an intern's salary with a stipend line", () => {
    expect(firstEarningLabel("intern")).toBe("Stipend");
    expect(firstEarningLabel("employee")).toBe("Basic");
  });
});

describe("employed days", () => {
  it("counts only the days someone was there", async () => {
    const { employedDays, paidDays } =
      await import("@/lib/internal/team/payroll-math");
    expect(employedDays("2026-02")).toBe(28);
    expect(employedDays("2026-02", "2026-02-10")).toBe(19);
    expect(employedDays("2026-12", "2025-01-01", "2026-12-15")).toBe(15);
    expect(employedDays("2026-12", "2027-01-05")).toBe(0);
    expect(employedDays("2026-12", null, "2026-11-30")).toBe(0);
    expect(paidDays("2026-02", 2, employedDays("2026-02", "2026-02-10"))).toBe(
      17,
    );
  });
});

describe("salary over time", () => {
  it("uses the salary of the period a month falls in, else the current one", async () => {
    const { salaryFor, cleanSalaryHistory } =
      await import("@/lib/internal/team/shared");
    const person = {
      earnings: [{ label: "Basic", amount: 30000 }],
      deductions: [],
      history: cleanSalaryHistory([
        {
          until: "2025-12",
          earnings: [{ label: "Basic", amount: 25000 }],
          deductions: [],
        },
        {
          until: "2025-06",
          earnings: [{ label: "Basic", amount: 20000 }],
          deductions: [{ label: "TDS", amount: 500 }],
        },
        { until: "bad", earnings: [{ label: "Basic", amount: 1 }] },
        { until: "2024-01", earnings: [] },
      ]),
    };
    expect(person.history.map((period) => period.until)).toEqual([
      "2025-06",
      "2025-12",
    ]);
    expect(salaryFor(person, "2025-03").earnings[0].amount).toBe(20000);
    expect(salaryFor(person, "2025-06").deductions[0].amount).toBe(500);
    expect(salaryFor(person, "2025-07").earnings[0].amount).toBe(25000);
    expect(salaryFor(person, "2026-01").earnings[0].amount).toBe(30000);
  });
});
