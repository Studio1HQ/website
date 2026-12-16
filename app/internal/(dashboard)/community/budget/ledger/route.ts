import { toCsv } from "@/lib/internal/csv";
import { requireCommunity } from "@/lib/internal/session";
import { seesMoney } from "@/lib/internal/community/visibility";
import { loadEvents, loadExpenses } from "@/lib/internal/community/data";
import { bestAmount } from "@/lib/internal/community/budget";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, labelOf } from "@/lib/internal/community/schema";
import { eventStarts, moneyYear } from "@/lib/internal/community/stats";
import { loadClaimAmounts, loadRepayments } from "@/lib/internal/community/repayments-sync";
import { costDay, methodLabel, paise, settledOf } from "@/lib/internal/community/repayments";
import { listPeople } from "@/lib/internal/team/people";
import { displayName } from "@/lib/internal/team/shared";

const COLUMNS = [
  "date",
  "type",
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
  "notes",
  "recorded_by",
  "id",
];

/**
 * Every rupee spent on community events and every repayment to people who
 * paid themselves, one row each, by date: for the accountant. ?year=2026
 * for one year (by when the cost counts), all of it otherwise. Community
 * managers and admins only, like the Budget page.
 */
export async function GET(request: Request) {
  const staff = await requireCommunity();
  if (!seesMoney(staff.community)) return new Response("Not found", { status: 404 });
  const year = new URL(request.url).searchParams.get("year") ?? "all";

  const [events, expenses, repayments, claims, people] = await Promise.all([
    loadEvents(staff.community),
    loadExpenses(staff.community),
    loadRepayments(),
    loadClaimAmounts(),
    listPeople(),
  ]);
  if (!events.ok || !expenses.ok) return new Response("Couldn't read the budget. Try again.", { status: 502 });

  const names = Object.fromEntries((people.ok ? people.people : []).map((person) => [person.email, displayName(person)]));
  const who = (email: string | null | undefined) => (email ? `${names[email] ?? email} <${email}>` : "");
  const eventNames = Object.fromEntries(events.rows.map((event) => [event.id, event.name]));
  const starts = eventStarts(events.rows);
  const lines = repayments.ok ? repayments.lines : [];
  const costs = expenses.rows.filter(
    (line) => (line.status === "to_pay" || line.status === "paid") && (year === "all" || moneyYear(line, starts) === year),
  );
  const costNames = Object.fromEntries(expenses.rows.map((line) => [line.id, line.description]));

  const rows: Record<string, unknown>[] = costs.map((line) => {
    const amount = paise(bestAmount(line) ?? 0);
    const settled = line.paid_by ? settledOf(line.id, lines, claims.get(line.id)) : null;
    return {
      date: costDay(line),
      type: "Cost",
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
      notes: line.notes,
      recorded_by: line.updated_by ?? line.created_by ?? "",
      id: line.id,
    };
  });

  for (const repayment of repayments.ok ? repayments.repayments : []) {
    if (year !== "all" && repayment.paid_on.slice(0, 4) !== year) continue;
    const covers = lines
      .filter((line) => line.repayment_id === repayment.id)
      .map((line) => `${costNames[line.expense_id] ?? line.expense_id}: ${line.amount}`);
    const allocated = lines
      .filter((line) => line.repayment_id === repayment.id)
      .reduce((sum, line) => sum + line.amount, 0);
    const advance = paise(repayment.amount - allocated);
    rows.push({
      date: repayment.paid_on,
      type: "Repayment",
      event: "",
      category: "",
      description: `Repaid to ${names[repayment.person_email] ?? repayment.person_email}`,
      vendor: "",
      amount: repayment.amount,
      currency: repayment.currency,
      status: "Paid",
      paid_by: "Studio1",
      repaid_directly: "",
      repaid_via_payroll: "",
      still_owed_to_person: "",
      voucher: "",
      method: methodLabel(repayment.method),
      reference: repayment.reference,
      covers: [...covers, ...(advance > 0.004 ? [`Advance: ${advance}`] : [])].join("; "),
      notes: repayment.notes,
      recorded_by: repayment.created_by,
      id: repayment.id,
    });
  }

  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.type).localeCompare(String(b.type)));
  console.info(`[community] ${staff.email} downloaded the budget ledger (${year}, ${rows.length} rows)`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return new Response(toCsv(COLUMNS, rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="community-ledger-${year}-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
