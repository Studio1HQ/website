import { toCsv } from "@/lib/internal/csv";
import { requireCommunity } from "@/lib/internal/session";
import { seesMoney } from "@/lib/internal/community/visibility";
import { loadEvents, loadExpenses } from "@/lib/internal/community/data";
import { bestAmount } from "@/lib/internal/community/budget";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  labelOf,
} from "@/lib/internal/community/schema";
import {
  loadClaimAmounts,
  loadRepayments,
} from "@/lib/internal/community/repayments-sync";
import {
  costDay,
  exportRanges,
  kindOf,
  methodLabel,
  monthName,
  paise,
  settledOf,
  statusOf,
} from "@/lib/internal/community/repayments";
import { listPeople } from "@/lib/internal/team/people";
import { displayName } from "@/lib/internal/team/shared";

const COLUMNS = [
  "date",
  "type",
  "kind",
  "event",
  "category",
  "description",
  "vendor",
  "amount",
  "currency",
  "status",
  "paid_by",
  "repaid_directly",
  "repaid_via_payroll",
  "still_owed_to_person",
  "voucher",
  "method",
  "reference",
  "covers",
  "tags",
  "notes",
  "recorded_by",
  "id",
];

/**
 * Every rupee spent on community events and every repayment to people who
 * money paid to people (upfront or back), one row each, by date: for the
 * accountant. ?range=6m|9m|fy|lastfy|all, or ?year=2026, or ?from=&to=
 * (days). Community managers and admins only, like the Budget page.
 */
export async function GET(request: Request) {
  const staff = await requireCommunity();
  if (!seesMoney(staff.community))
    return new Response("Not found", { status: 404 });
  const params = new URL(request.url).searchParams;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const preset = exportRanges(today).find(
    (range) => range.key === params.get("range"),
  );
  const year = params.get("year");
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const from =
    preset?.from ??
    (year && /^\d{4}$/.test(year)
      ? `${year}-01-01`
      : day.test(params.get("from") ?? "")
        ? params.get("from")!
        : "1900-01-01");
  const to =
    preset?.to ??
    (year && /^\d{4}$/.test(year)
      ? `${year}-12-31`
      : day.test(params.get("to") ?? "")
        ? params.get("to")!
        : "2999-12-31");
  const inRange = (value: string) => value >= from && value <= to;
  // ?event=<id>: one event's money only, planned costs included, for the
  // wrap-up after an event.
  const eventId = /^[0-9a-f-]{36}$/i.test(params.get("event") ?? "")
    ? params.get("event")!
    : null;
  const label =
    preset?.key ??
    (year && /^\d{4}$/.test(year)
      ? year
      : params.get("event")
        ? "event"
        : from === "1900-01-01"
        ? "all"
        : `${from}-to-${to}`);

  const [events, expenses, repayments, claims, people] = await Promise.all([
    loadEvents(staff.community),
    loadExpenses(staff.community),
    loadRepayments(),
    loadClaimAmounts(),
    listPeople(),
  ]);
  if (!events.ok || !expenses.ok) return new Response("Couldn't read the budget. Try again.", { status: 502 });

  const names = Object.fromEntries(
    (people.ok ? people.people : []).map((person) => [
      person.email,
      displayName(person),
    ]),
  );
  const who = (email: string | null | undefined) =>
    email ? `${names[email] ?? email} <${email}>` : "";
  const eventNames = Object.fromEntries(
    events.rows.map((event) => [event.id, event.name]),
  );
  const lines = repayments.ok ? repayments.lines : [];
  const event = eventId
    ? events.rows.find((item) => item.id === eventId)
    : null;
  if (eventId && !event) return new Response("Not found", { status: 404 });
  const costs = expenses.rows.filter((line) =>
    event
      ? line.event_id === event.id && line.status !== "cancelled"
      : (line.status === "to_pay" || line.status === "paid") &&
        inRange(costDay(line)),
  );
  const costNames = Object.fromEntries(expenses.rows.map((line) => [line.id, line.description]));

  const rows: Record<string, unknown>[] = costs.map((line) => {
    const amount = paise(bestAmount(line) ?? 0);
    const settled = line.paid_by ? settledOf(line.id, lines, claims.get(line.id)) : null;
    return {
      date: costDay(line),
      type: "Cost",
      kind: line.paid_by ? "Paid by a person" : "Paid by Studio1",
      event: line.event_id ? (eventNames[line.event_id] ?? "") : "General",
      category: labelOf(EXPENSE_CATEGORIES, line.category),
      description: line.description,
      vendor: line.vendor,
      amount,
      currency: line.currency,
      status: labelOf(EXPENSE_STATUSES, line.status) + (line.amount === null ? " (estimate)" : ""),
      paid_by: line.paid_by ? who(line.paid_by) : "Studio1",
      repaid_directly: settled ? settled.direct : "",
      repaid_via_payroll: settled ? settled.payroll : "",
      still_owed_to_person: settled ? paise(Math.max(0, amount - settled.total)) : "",
      voucher: line.receipt_path ? `Yes: ${line.receipt_name ?? "bill"}` : line.receipt_url ? `Yes: ${line.receipt_url}` : "MISSING",
      method: "",
      reference: "",
      covers: "",
      tags: (line.tags ?? []).join(", "),
      notes: line.notes,
      recorded_by: line.updated_by ?? line.created_by ?? "",
      id: line.id,
    };
  });

  for (const repayment of repayments.ok ? repayments.repayments : []) {
    const status = statusOf(repayment);
    if (status === "rejected") continue;
    const when = repayment.paid_on ?? repayment.created_at.slice(0, 10);
    if (event ? repayment.event_id !== event.id : !inRange(when)) continue;
    const covers = lines
      .filter((line) => line.repayment_id === repayment.id)
      .map((line) => `${costNames[line.expense_id] ?? line.expense_id}: ${line.amount}`);
    const allocated = lines
      .filter((line) => line.repayment_id === repayment.id)
      .reduce((sum, line) => sum + line.amount, 0);
    const advance = paise(repayment.amount - allocated);
    rows.push({
      date: when,
      type: "Payment to person",
      kind:
        kindOf(repayment) === "advance"
          ? "Upfront (advance)"
          : "Repayment of costs",
      event: repayment.event_id ? (eventNames[repayment.event_id] ?? "") : "",
      category: repayment.for_month
        ? `For ${monthName(repayment.for_month)}`
        : "",
      description: `${kindOf(repayment) === "advance" ? "Upfront to" : "Repaid to"} ${who(repayment.person_email)}${repayment.purpose ? `: ${repayment.purpose}` : ""}`,
      vendor: "",
      amount: repayment.amount,
      currency: repayment.currency,
      status:
        status === "paid"
          ? "Paid"
          : status === "scheduled"
            ? `In the ${repayment.payroll_month ? monthName(repayment.payroll_month.slice(0, 7)) : ""} payroll`
            : "Requested",
      paid_by: "Studio1",
      repaid_directly: "",
      repaid_via_payroll: "",
      still_owed_to_person: "",
      voucher: "",
      method: methodLabel(repayment.method),
      reference: repayment.reference,
      covers:
        status === "paid"
          ? [
              ...covers,
              ...(advance > 0.004 ? [`Unused advance: ${advance}`] : []),
            ].join("; ")
          : "",
      tags: (repayment.tags ?? []).join(", "),
      notes: repayment.notes,
      recorded_by: repayment.created_by,
      id: repayment.id,
    });
  }

  rows.sort(
    (a, b) =>
      String(a.date).localeCompare(String(b.date)) ||
      String(a.type).localeCompare(String(b.type)),
  );
  // Totals at the foot: by category, by tag, and the bottom line, so the
  // spend reads "food ₹X, travel ₹Y" without a pivot table.
  const spentCosts = costs.filter(
    (line) => line.status === "to_pay" || line.status === "paid",
  );
  const totalRow = (
    type: string,
    name: string,
    list: typeof costs,
  ): Record<string, unknown> => {
    const sum = (status: string) =>
      paise(
        list
          .filter((line) => line.status === status)
          .reduce((total, line) => total + (bestAmount(line) ?? 0), 0),
      );
    const paid = sum("paid");
    const toPay = sum("to_pay");
    const planned = sum("planned");
    return {
      type,
      category: name,
      amount: paise(paid + toPay),
      currency: "INR",
      status: [
        `${paid} paid`,
        `${toPay} to pay`,
        planned ? `${planned} planned (not spent yet)` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      description: `${list.length} ${list.length === 1 ? "cost" : "costs"}`,
    };
  };
  const inr = costs.filter((line) => line.currency === "INR");
  if (inr.length) {
    rows.push({});
    for (const category of EXPENSE_CATEGORIES) {
      const list = inr.filter((line) => line.category === category.value);
      if (list.length) rows.push(totalRow("Total by category", category.label, list));
    }
    const tags = [...new Set(inr.flatMap((line) => line.tags ?? []))].sort(
      (a, b) => a.localeCompare(b),
    );
    for (const tag of tags)
      rows.push(
        totalRow(
          "Total by tag",
          tag,
          inr.filter((line) => (line.tags ?? []).includes(tag)),
        ),
      );
    const untagged = inr.filter((line) => !(line.tags ?? []).length);
    if (tags.length && untagged.length)
      rows.push(totalRow("Total by tag", "(no tag)", untagged));
    rows.push(totalRow("Total", event ? event.name : "All costs", inr));
    if (event?.budget)
      rows.push({
        type: "Budget limit",
        category: event.name,
        amount: event.budget,
        currency: event.currency,
        status: `${paise(event.budget - spentCosts.filter((line) => line.currency === "INR").reduce((total, line) => total + (bestAmount(line) ?? 0), 0))} left`,
      });
  }

  console.info(
    `[community] ${staff.email} downloaded the budget ledger (${label}, ${rows.length} rows)`,
  );
  return new Response(toCsv(COLUMNS, rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="community-ledger-${event ? event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event" : label}-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
