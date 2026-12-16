import { describe, expect, it } from "vitest";
import {
  costsFromCsv,
  draftProblem,
  draftValues,
  guessCategory,
  guessStatus,
  mapHeaders,
  matchPerson,
  readDate,
  EMPTY_DRAFT,
} from "@/lib/internal/community/cost-import";

const people = [
  { value: "indrajit@studio1hq.com", label: "Indrajit Sen" },
  { value: "arindam@studio1hq.com", label: "Arindam Roy" },
];

describe("mapHeaders", () => {
  it("reads common header names", () => {
    expect(
      mapHeaders([
        "Item",
        "Qty",
        "Rate",
        "Total (₹)",
        "Paid By",
        "Date",
        "Remarks",
      ]),
    ).toEqual([
      "description",
      "quantity",
      "unit",
      "total",
      "paid_by",
      "paid_on",
      "notes",
    ]);
  });

  it("tells expected from final", () => {
    expect(
      mapHeaders(["Particulars", "Estimated cost", "Actual cost", "Vendor"]),
    ).toEqual(["description", "expected", "final", "vendor"]);
  });
});

describe("guesses", () => {
  it("finds a category from the item", () => {
    expect(guessCategory("Pizza for 80")).toBe("food");
    expect(guessCategory("Uber to venue")).toBe("travel");
    expect(guessCategory("Food & drinks")).toBe("food");
    expect(guessCategory("T-shirts")).toBe("swag");
    expect(guessCategory("Misc")).toBeNull();
  });

  it("reads status words", () => {
    expect(guessStatus("Paid")).toBe("paid");
    expect(guessStatus("Pending")).toBe("to_pay");
    expect(guessStatus("Estimate")).toBe("planned");
    expect(guessStatus("")).toBeNull();
  });

  it("reads dates day first", () => {
    expect(readDate("05/12/2026")).toBe("2026-12-05");
    expect(readDate("5-12-26")).toBe("2026-12-05");
    expect(readDate("12/25/2026")).toBe("2026-12-25");
    expect(readDate("5 Dec 2026")).toBe("2026-12-05");
    expect(readDate("Dec 5, 2026")).toBe("2026-12-05");
    expect(readDate("2026-12-05")).toBe("2026-12-05");
    expect(readDate("soon")).toBe("");
  });

  it("matches people by email, name or a unique first name", () => {
    expect(matchPerson("Indrajit", people)).toBe("indrajit@studio1hq.com");
    expect(matchPerson("arindam roy", people)).toBe("arindam@studio1hq.com");
    expect(matchPerson("Someone", people)).toBe("");
  });
});

describe("costsFromCsv", () => {
  it("turns a bill sheet into draft costs", () => {
    const result = costsFromCsv(
      [
        "December hackathon costs",
        "Item,Qty,Rate,Status,Paid by,Date,Tags",
        "Pizza,10,450,Paid,,05/12/2026,food;day 1",
        "Cab to venue,,800,Pending,Indrajit,06/12/2026,",
        "Stickers,500,4,Estimate,,,",
        "Total,,,,,,",
      ].join("\n"),
      people,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe(1);
    const [pizza, cab, stickers] = result.drafts;
    expect(pizza).toMatchObject({
      description: "Pizza",
      quantity: "10",
      amount: "4500",
      status: "paid",
      category: "food",
      paid_on: "2026-12-05",
      tags: "food, day 1".replace(" ", ""),
    });
    expect(cab).toMatchObject({
      amount: "800",
      status: "to_pay",
      paid_by: "indrajit@studio1hq.com",
      category: "travel",
    });
    expect(stickers).toMatchObject({
      expected_amount: "2000",
      amount: "",
      status: "planned",
      category: "swag",
      cost_type: "variable",
    });
  });

  it("explains a file it can't read", () => {
    expect(costsFromCsv("hello\nworld").ok).toBe(false);
    expect(costsFromCsv("Item,Vendor\nPizza,Dominos").ok).toBe(false);
  });

  it("lists who-paid names nobody matches", () => {
    const result = costsFromCsv("Item,Amount,Paid by\nTea,200,Ravi", people);
    expect(result.ok && result.unknownPayers).toEqual(["Ravi"]);
  });
});

describe("drafts", () => {
  it("needs a name and an amount", () => {
    expect(draftProblem({ ...EMPTY_DRAFT, description: "Tea" })).toBe(
      "Add an amount.",
    );
    expect(
      draftProblem({
        ...EMPTY_DRAFT,
        description: "Tea",
        expected_amount: "abc",
      }),
    ).toBe("Expected isn't a number.");
    expect(
      draftProblem({
        ...EMPTY_DRAFT,
        description: "Tea",
        expected_amount: "200",
      }),
    ).toBe("");
  });

  it("holds a teammate's owed cost as Planned until its bill is in", () => {
    const values = draftValues({
      ...EMPTY_DRAFT,
      description: "Cab",
      amount: "800",
      status: "to_pay",
      paid_by: "a@b.co",
      paid_on: "2026-12-06",
    });
    expect(values.status).toBe("planned");
    expect(values.paid_on).toBe("");
    expect(values.notes).toMatch(/attach the bill/);
  });
});
