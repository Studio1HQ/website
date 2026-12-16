import { parseAmount } from "@/lib/internal/community/clean";
import { parseCsv } from "@/lib/internal/community/csv";
import {
  EXPENSE_CATEGORIES,
  costTypeFor,
  isDateKey,
} from "@/lib/internal/community/schema";

/**
 * Reads an event's costs from a spreadsheet (CSV, or cells pasted from
 * Excel or Sheets): finds the item, quantity, unit price, total, category,
 * vendor, who paid, status, dates and tags by their headers, and turns each
 * row into a draft cost the manager checks before adding. Pure.
 */

export const MAX_COST_ROWS = 300;

/** One cost as the import form edits it: text, as typed. */
export type CostDraft = {
  description: string;
  quantity: string;
  category: string;
  cost_type: string;
  expected_amount: string;
  amount: string;
  status: string;
  vendor: string;
  paid_by: string;
  due_on: string;
  paid_on: string;
  tags: string;
  notes: string;
};

export const EMPTY_DRAFT: CostDraft = {
  description: "",
  quantity: "",
  category: "other",
  cost_type: "fixed",
  expected_amount: "",
  amount: "",
  status: "planned",
  vendor: "",
  paid_by: "",
  due_on: "",
  paid_on: "",
  tags: "",
  notes: "",
};

type Column =
  | "description"
  | "quantity"
  | "unit"
  | "expected"
  | "final"
  | "total"
  | "category"
  | "cost_type"
  | "status"
  | "vendor"
  | "paid_by"
  | "due_on"
  | "paid_on"
  | "tags"
  | "notes";

/** Header words for each column, most specific first. Headers are compared lowercased, letters and digits only. */
const HEADERS: readonly [Column, readonly string[]][] = [
  [
    "unit",
    [
      "unitprice",
      "unitcost",
      "priceeach",
      "costeach",
      "rate",
      "priceperunit",
      "costperunit",
      "perunit",
      "each",
      "unitrate",
    ],
  ],
  [
    "expected",
    [
      "expected",
      "estimate",
      "estimated",
      "budgeted",
      "planned",
      "plannedamount",
      "expectedamount",
      "expectedcost",
      "estimatedcost",
      "quote",
      "quoted",
    ],
  ],
  [
    "final",
    [
      "final",
      "actual",
      "actualcost",
      "finalcost",
      "finalamount",
      "actualamount",
      "spent",
      "paidamount",
      "amountpaid",
      "billamount",
      "billed",
    ],
  ],
  [
    "total",
    [
      "amount",
      "total",
      "totalamount",
      "totalcost",
      "cost",
      "price",
      "value",
      "inr",
      "amountinr",
      "rs",
      "rupees",
    ],
  ],
  [
    "quantity",
    [
      "quantity",
      "qty",
      "units",
      "count",
      "nos",
      "no",
      "pieces",
      "pcs",
      "number",
    ],
  ],
  [
    "description",
    [
      "description",
      "item",
      "items",
      "what",
      "particulars",
      "details",
      "expense",
      "name",
      "itemname",
      "title",
      "purpose",
      "line",
      "lineitem",
    ],
  ],
  ["cost_type", ["costtype", "fixedvariable", "fixedorvariable", "nature"]],
  ["category", ["category", "type", "head", "expensehead", "group", "bucket"]],
  ["status", ["status", "state", "paymentstatus", "paid"]],
  [
    "vendor",
    [
      "vendor",
      "paidto",
      "supplier",
      "payee",
      "shop",
      "merchant",
      "seller",
      "store",
    ],
  ],
  [
    "paid_by",
    [
      "paidby",
      "spentby",
      "whopaid",
      "payer",
      "byperson",
      "frontedby",
      "person",
      "owedto",
      "reimburse",
      "reimburseto",
    ],
  ],
  ["due_on", ["dueon", "duedate", "due", "payby"]],
  [
    "paid_on",
    [
      "paidon",
      "paiddate",
      "date",
      "billdate",
      "invoicedate",
      "spenton",
      "dateofpayment",
      "paymentdate",
      "on",
    ],
  ],
  ["tags", ["tags", "tag", "labels", "label"]],
  ["notes", ["notes", "note", "remarks", "remark", "comments", "comment"]],
];

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Which column each header is, each column taken once: exact words first, then headers that start with one. */
export function mapHeaders(headers: readonly string[]): (Column | null)[] {
  const keys = headers.map(squash);
  const mapped: (Column | null)[] = headers.map(() => null);
  const taken = new Set<Column>();
  for (const pass of ["exact", "prefix"] as const) {
    for (const [column, words] of HEADERS) {
      if (taken.has(column)) continue;
      const index = keys.findIndex(
        (key, at) =>
          mapped[at] === null &&
          key !== "" &&
          words.some((word) =>
            pass === "exact"
              ? key === word
              : key.startsWith(word) && word.length >= 3,
          ),
      );
      if (index >= 0) {
        mapped[index] = column;
        taken.add(column);
      }
    }
  }
  return mapped;
}

/** Category words, for a category column or, failing that, the item itself. */
const CATEGORY_WORDS: readonly [string, readonly string[]][] = [
  [
    "venue",
    [
      "venue",
      "hall",
      "auditorium",
      "room",
      "space",
      "rent",
      "booking",
      "stage",
      "av",
      "sound",
      "projector",
      "electricity",
      "decor",
      "setup",
    ],
  ],
  [
    "food",
    [
      "food",
      "snack",
      "lunch",
      "dinner",
      "breakfast",
      "pizza",
      "coffee",
      "tea",
      "drinks",
      "beverage",
      "catering",
      "meal",
      "water",
      "refreshment",
      "cake",
      "juice",
    ],
  ],
  [
    "swag",
    [
      "swag",
      "tshirt",
      "t-shirt",
      "tee",
      "hoodie",
      "sticker",
      "badge",
      "lanyard",
      "merch",
      "bottle",
      "notebook",
      "goodie",
      "kit",
      "cap",
      "tote",
    ],
  ],
  [
    "travel",
    [
      "travel",
      "cab",
      "uber",
      "ola",
      "taxi",
      "auto",
      "flight",
      "train",
      "bus",
      "fuel",
      "petrol",
      "hotel",
      "stay",
      "accommodation",
      "transport",
      "parking",
      "toll",
      "rapido",
    ],
  ],
  [
    "prizes",
    [
      "prize",
      "award",
      "trophy",
      "reward",
      "winner",
      "voucher",
      "gift",
      "medal",
      "certificate",
    ],
  ],
  [
    "speakers",
    ["speaker", "honorarium", "guest", "mentor", "judge", "panelist"],
  ],
  [
    "marketing",
    [
      "marketing",
      "ads",
      "ad",
      "promotion",
      "poster",
      "banner",
      "standee",
      "print",
      "printing",
      "flyer",
      "social",
      "boost",
      "photographer",
      "photography",
      "video",
      "design",
    ],
  ],
  [
    "tools",
    [
      "tool",
      "software",
      "subscription",
      "license",
      "domain",
      "hosting",
      "saas",
      "credits",
      "api",
      "cloud",
      "luma",
      "zoom",
    ],
  ],
];

/** The category for a cell ("Food & drinks", "Snacks", "Uber to venue"); null when nothing fits. */
export function guessCategory(text: string): string | null {
  const plain = text.toLowerCase().trim();
  if (!plain) return null;
  const exact = EXPENSE_CATEGORIES.find(
    (category) =>
      category.value === plain || category.label.toLowerCase() === plain,
  );
  if (exact) return exact.value;
  const words = plain.split(/[^a-z0-9-]+/).filter(Boolean);
  // The first word that names a category wins: "Uber to venue" is travel.
  for (const word of words) {
    const found = CATEGORY_WORDS.find(([, hints]) =>
      hints.some(
        (hint) => word === hint || (hint.length >= 4 && word.startsWith(hint)),
      ),
    );
    if (found) return found[0];
  }
  return null;
}

/** "Paid", "done", "yes" → paid; "due", "pending", "unpaid" → to_pay; "estimate", "planned" → planned. */
export function guessStatus(text: string): string | null {
  const plain = squash(text);
  if (!plain) return null;
  if (/^(cancel|void|dropped|notneeded)/.test(plain)) return "cancelled";
  if (
    /^(unpaid|notpaid|due|pending|topay|owed|outstanding|reimburse|payable|no$|n$)/.test(
      plain,
    )
  )
    return "to_pay";
  if (/^(paid|done|settled|cleared|complete|yes$|y$|true$)/.test(plain))
    return "paid";
  if (/^(plan|estimate|quote|tentative|draft|tbd|budget)/.test(plain))
    return "planned";
  return null;
}

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/**
 * A date as YYYY-MM-DD from what spreadsheets write: 2026-12-05,
 * 05/12/2026 and 5-12-26 (day first, the Indian way), 5 Dec 2026,
 * Dec 5, 2026. Empty when it can't tell.
 */
export function readDate(text: string): string {
  const value = text.trim();
  if (!value) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const fullYear = (year: number) => (year < 100 ? 2000 + year : year);
  const build = (year: number, month: number, day: number) => {
    const key = `${fullYear(year)}-${pad(month)}-${pad(day)}`;
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 && isDateKey(key)
      ? key
      : "";
  };
  let match = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (match) return build(+match[1], +match[2], +match[3]);
  match = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (match) {
    const [first, second] = [+match[1], +match[2]];
    // Day first, unless that can't be (12/25/2026).
    return second > 12 && first <= 12
      ? build(+match[3], first, second)
      : build(+match[3], second, first);
  }
  match = value.match(
    /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3})[a-z]*\.?,?[\s-]+(\d{2,4})$/i,
  );
  if (match)
    return build(
      +match[3],
      MONTHS.indexOf(match[2].toLowerCase()) + 1,
      +match[1],
    );
  match = value.match(
    /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2,4})$/i,
  );
  if (match)
    return build(
      +match[3],
      MONTHS.indexOf(match[1].toLowerCase()) + 1,
      +match[2],
    );
  return "";
}

const amountText = (value: number | null) =>
  value === null || Number.isNaN(value)
    ? ""
    : String(Math.round(value * 100) / 100);

/** A person from the People list by email, full name or first name. */
export function matchPerson(
  text: string,
  people: readonly { value: string; label: string }[],
): string {
  const plain = text.trim().toLowerCase();
  if (!plain) return "";
  const exact = people.find(
    (person) =>
      person.value.toLowerCase() === plain ||
      person.label.toLowerCase() === plain,
  );
  if (exact) return exact.value;
  const first = people.filter(
    (person) =>
      person.label.toLowerCase().split(/\s+/)[0] === plain.split(/\s+/)[0] ||
      person.value.toLowerCase().split("@")[0] === plain,
  );
  return first.length === 1 ? first[0].value : "";
}

export type CostImport =
  | {
      ok: true;
      drafts: CostDraft[];
      /** Each header and what it was read as (null: ignored). */
      columns: { header: string; as: Column | null }[];
      /** Who-paid names that matched no one on the People list. */
      unknownPayers: string[];
      skipped: number;
    }
  | { ok: false; message: string };

export const COLUMN_LABELS: Record<Column, string> = {
  description: "Item",
  quantity: "Quantity",
  unit: "Unit price",
  expected: "Expected",
  final: "Final",
  total: "Amount",
  category: "Category",
  cost_type: "Fixed or variable",
  status: "Status",
  vendor: "Paid to",
  paid_by: "Paid by",
  due_on: "Due on",
  paid_on: "Date",
  tags: "Tags",
  notes: "Notes",
};

/**
 * Draft costs from CSV text. `people` is the People list, for "Paid by".
 * A row's amount is its total, or quantity × unit price; it's the final
 * cost when the row is paid or due, the expected one while planned.
 */
export function costsFromCsv(
  text: string,
  people: readonly { value: string; label: string }[] = [],
): CostImport {
  const rows = parseCsv(text);
  // The header row is the first with a word we know: bills often start with a title line.
  const headerAt = rows
    .slice(0, 10)
    .findIndex((row) => mapHeaders(row).filter(Boolean).length >= 2);
  if (headerAt < 0)
    return {
      ok: false,
      message:
        "Couldn't find a header row. Put column names like Item, Quantity, Amount, Category, Paid by in the first row.",
    };
  const headers = rows[headerAt];
  const columns = mapHeaders(headers);
  if (!columns.includes("description"))
    return {
      ok: false,
      message: "No column for what each cost is. Name one Item or Description.",
    };
  if (
    !columns.some(
      (column) =>
        column === "total" ||
        column === "unit" ||
        column === "expected" ||
        column === "final",
    )
  )
    return {
      ok: false,
      message:
        "No amount column. Name one Amount, Total, Unit price, Expected or Final.",
    };

  const cell = (row: string[], column: Column) => {
    const index = columns.indexOf(column);
    return index >= 0 ? (row[index] ?? "").trim() : "";
  };
  const drafts: CostDraft[] = [];
  const unknownPayers = new Set<string>();
  let skipped = 0;
  for (const row of rows.slice(headerAt + 1)) {
    const description = cell(row, "description")
      .replace(/\s+/g, " ")
      .slice(0, 200);
    // Totals rows and blank lines.
    if (!description || /^(sub)?total|^grand total|^sum$/i.test(description)) {
      skipped += 1;
      continue;
    }
    const quantityText = cell(row, "quantity").replace(/[,\s]/g, "");
    const quantity = /^\d{1,9}(\.0+)?$/.test(quantityText)
      ? Math.round(Number(quantityText))
      : null;
    const unit = parseAmount(cell(row, "unit"));
    const total = parseAmount(cell(row, "total"));
    const lineTotal =
      total !== null && !Number.isNaN(total)
        ? total
        : unit !== null && !Number.isNaN(unit)
          ? unit * (quantity ?? 1)
          : null;
    const expectedCell = parseAmount(cell(row, "expected"));
    const finalCell = parseAmount(cell(row, "final"));
    const paidOn = readDate(cell(row, "paid_on"));
    const payerText = cell(row, "paid_by");
    const paidBy = matchPerson(payerText, people);
    if (payerText && !paidBy) unknownPayers.add(payerText);
    const status =
      guessStatus(cell(row, "status")) ??
      (finalCell !== null && !Number.isNaN(finalCell)
        ? paidBy
          ? "to_pay"
          : "paid"
        : null) ??
      (paidBy ? "to_pay" : paidOn ? "paid" : "planned");
    const spent = status === "paid" || status === "to_pay";
    const expected =
      expectedCell !== null && !Number.isNaN(expectedCell)
        ? expectedCell
        : spent
          ? null
          : lineTotal;
    const final =
      finalCell !== null && !Number.isNaN(finalCell)
        ? finalCell
        : spent
          ? lineTotal
          : null;
    const category =
      guessCategory(cell(row, "category")) ??
      guessCategory(`${description} ${cell(row, "vendor")}`) ??
      "other";
    const typed = squash(cell(row, "cost_type"));
    drafts.push({
      description,
      quantity: quantity && quantity > 1 ? String(quantity) : "",
      category,
      cost_type: typed.startsWith("var")
        ? "variable"
        : typed.startsWith("fix")
          ? "fixed"
          : costTypeFor(category),
      expected_amount: amountText(expected),
      amount: amountText(final),
      status,
      vendor: cell(row, "vendor").slice(0, 120),
      paid_by: paidBy,
      due_on: readDate(cell(row, "due_on")),
      paid_on: status === "paid" || status === "to_pay" ? paidOn : "",
      tags: cell(row, "tags").replace(/[;|]/g, ","),
      notes: cell(row, "notes"),
    });
    if (drafts.length === MAX_COST_ROWS) break;
  }
  if (!drafts.length)
    return {
      ok: false,
      message: "The file has headers but no costs under them.",
    };
  return {
    ok: true,
    drafts,
    columns: headers.map((header, index) => ({ header, as: columns[index] })),
    unknownPayers: [...unknownPayers],
    skipped,
  };
}

/** What one draft needs before it can be added; empty when it's fine. */
export function draftProblem(draft: CostDraft): string {
  if (!draft.description.trim()) return "Say what it is.";
  for (const key of ["expected_amount", "amount"] as const) {
    const value = parseAmount(draft[key]);
    if (Number.isNaN(value))
      return `${key === "amount" ? "Final" : "Expected"} isn't a number.`;
  }
  if (!draft.expected_amount.trim() && !draft.amount.trim())
    return "Add an amount.";
  if (
    (draft.status === "paid" || draft.status === "to_pay") &&
    !draft.amount.trim()
  )
    return "Spent costs need a final amount.";
  return "";
}

/**
 * A teammate's cost can't be "To pay" without its bill (the voucher rule):
 * an import has no bills, so such a row goes in as Planned until someone
 * attaches the bill and marks it To pay.
 */
export function needsBillFirst(draft: Pick<CostDraft, "paid_by" | "status">) {
  return Boolean(draft.paid_by) && draft.status === "to_pay";
}

/** The values to add for one draft. */
export function draftValues(draft: CostDraft): Record<string, string> {
  const { notes, ...rest } = draft;
  const held = needsBillFirst(draft);
  return {
    ...rest,
    status: held ? "planned" : draft.status,
    paid_on: held ? "" : draft.paid_on,
    notes: held
      ? [notes, "Imported as Planned: attach the bill, then mark it To pay."]
          .filter(Boolean)
          .join("\n")
      : notes,
  };
}
