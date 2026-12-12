import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Payroll from start to finish, the way a founder uses it: people who have
// left (under Gmail, and under a Studio1 address with access off), old
// payroll with its paid date, claims moved between months, and the PDF that
// comes out. The database is in memory, no email leaves, the PDF is real.
// Set PAYSLIP_OUT to a folder to keep the PDFs for a look.
vi.mock(
  "@/lib/supabase-server",
  async () => (await import("@/lib/internal/team/test-db")).fakeSupabase,
);
vi.mock("@/lib/mailer", () => ({
  isMailerConfigured: () => true,
  sendMail: vi.fn(async () => ({ id: "resend-1" })),
}));
vi.mock("@/lib/email-delivery", () => ({
  recordAccepted: vi.fn(async () => undefined),
  logEmails: vi.fn(async () => ({ ok: true })),
}));

const { db } = await import("@/lib/internal/team/test-db");
const {
  getSlipFor,
  listPayslips,
  payrollMonth,
  payslipPdfInput,
  savePastPayslip,
  savePayslip,
  sendPayslip,
} = await import("@/lib/internal/team/payroll");
const { payslipPdf } = await import("@/lib/internal/team/payslip-pdf");
const { moveReimbursement } =
  await import("@/lib/internal/team/reimbursements");
const { addPastPerson, mergeTeam, saveTeammate } =
  await import("@/lib/internal/team/teammates");
const { listPeople, getPersonPay, savePayDetails, saveSalaryHistory } =
  await import("@/lib/internal/team/people");
const { listMembers } = await import("@/lib/internal/members");
const { sendMail } = await import("@/lib/mailer");
const {
  NO_PAY_DETAILS,
  defaultPayDate,
  istNow,
  monthOf,
  monthStart,
  shiftMonth,
} = await import("@/lib/internal/team/shared");

const FOUNDER = { email: "arindam@studio1hq.com", owner: true };
const BY = FOUNDER.email;
const PRIYA = "priya@studio1hq.com";
const INTERN = "isha@studio1hq.com";
const OFF = "gone@studio1hq.com";
const NEVER_LISTED = "old@studio1hq.com";
const GMAIL = "ravi.past@gmail.com";
const NOW = monthOf(istNow().date);

const person = (email: string) =>
  db.rows("team_people").find((row) => row.email === email);
const member = (email: string) =>
  db.rows("internal_members").find((row) => row.email === email);
const slipRow = (email: string, month: string) =>
  db
    .rows("team_payslips")
    .find((row) => row.email === email && String(row.month).startsWith(month));

async function team() {
  const [people, members] = await Promise.all([listPeople(), listMembers()]);
  return mergeTeam(people.ok ? people.people : [], members ?? []);
}

async function rowsFor(month: string) {
  const result = await payrollMonth(month);
  if (!result.ok) throw new Error(result.message);
  return result.rows;
}

/** The slip's PDF, kept under PAYSLIP_OUT when that's set. */
async function pdfOf(email: string, month: string, file: string) {
  const slip = await getSlipFor(email, month);
  if (!slip) throw new Error(`no ${month} payslip for ${email}`);
  const input = await payslipPdfInput(slip);
  const bytes = await payslipPdf(input);
  if (process.env.PAYSLIP_OUT) {
    mkdirSync(process.env.PAYSLIP_OUT, { recursive: true });
    writeFileSync(join(process.env.PAYSLIP_OUT, file), bytes);
  }
  return { input, bytes };
}

beforeEach(() => {
  db.reset();
  vi.mocked(sendMail).mockClear();
  db.add(
    "team_people",
    { email: BY, name: "Arindam" },
    {
      email: PRIYA,
      name: "Priya Sharma",
      employee_code: "S1-004",
      designation: "DevRel Engineer",
      joined_on: "2023-06-05",
      earnings: [{ label: "Basic", amount: 60000 }],
      deductions: [{ label: "TDS", amount: 6000 }],
    },
    {
      email: INTERN,
      name: "Isha Rao",
      kind: "intern",
      employee_code: "S1-I02",
      joined_on: "2025-01-06",
      earnings: [{ label: "Stipend", amount: 15000 }],
    },
    // A Studio1 address whose access was turned off.
    {
      email: OFF,
      name: "Gul Khan",
      employee_code: "S1-002",
      joined_on: "2024-01-15",
      active: false,
    },
  );
  db.add(
    "internal_members",
    {
      email: PRIYA,
      status: "active",
      roles: [],
      requested_at: "2024-06-01T00:00:00Z",
    },
    {
      email: OFF,
      status: "disabled",
      roles: [],
      requested_at: "2024-01-10T00:00:00Z",
    },
    // Turned off before they were ever put on the team list.
    {
      email: NEVER_LISTED,
      status: "disabled",
      roles: [],
      name: "Omar Old",
      requested_at: "2023-05-01T00:00:00Z",
    },
  );
});

describe("a past employee under their own Gmail", () => {
  const add = () =>
    addPastPerson(FOUNDER, {
      email: GMAIL,
      name: "Ravi Menon",
      kind: "employee",
      employee_code: "S1-001",
      designation: "Engineer",
      joined_on: "2024-04-01",
      left_on: "2025-02-15",
      department: "Engineering",
    });

  it("is kept for the records: no access, never an outside writer", async () => {
    expect(await add()).toMatchObject({ ok: true });
    expect(person(GMAIL)).toMatchObject({
      active: false,
      joined_on: "2024-04-01",
      left_on: "2025-02-15",
      department: "Engineering",
    });
    expect(member(GMAIL)).toMatchObject({ status: "disabled", roles: [] });
    const row = (await team()).find((item) => item.email === GMAIL);
    expect(row).toMatchObject({ past: true, outside: false, status: "off" });
  });

  it("gets old payslips with the date they were paid, for the months they worked", async () => {
    await add();
    // Their last month: paid on the day typed, for the days up to leaving.
    expect(
      await savePastPayslip(
        GMAIL,
        "2025-02",
        { pay: 40000, tds: 4000, tax: 200, payDate: "2025-02-27" },
        BY,
      ),
    ).toEqual({
      ok: true,
      status: "saved",
    });
    expect(slipRow(GMAIL, "2025-02")).toMatchObject({
      pay_date: "2025-02-27",
      net: 35800,
      paid_days: 15,
    });
    // No date typed: the 1st of the next month.
    expect(
      await savePastPayslip(
        GMAIL,
        "2025-01",
        { pay: 40000, tds: 4000, tax: 0 },
        BY,
      ),
    ).toMatchObject({ status: "saved" });
    expect(slipRow(GMAIL, "2025-01")).toMatchObject({
      pay_date: null,
      paid_days: 31,
    });
    expect(defaultPayDate("2025-01")).toBe("2025-02-01");
    // Never twice, never after they left, never before they joined.
    expect(
      await savePastPayslip(GMAIL, "2025-02", { pay: 1, tds: 0, tax: 0 }, BY),
    ).toMatchObject({ status: "skipped" });
    expect(
      await savePastPayslip(
        GMAIL,
        "2025-03",
        { pay: 40000, tds: 0, tax: 0 },
        BY,
      ),
    ).toMatchObject({ status: "skipped" });
    expect(
      await savePastPayslip(
        GMAIL,
        "2024-03",
        { pay: 40000, tds: 0, tax: 0 },
        BY,
      ),
    ).toMatchObject({ status: "skipped" });

    const { input, bytes } = await pdfOf(
      GMAIL,
      "2025-02",
      "past-employee-gmail-2025-02.pdf",
    );
    expect(input).toMatchObject({
      payDate: "2025-02-27",
      kind: "employee",
      details: { department: "Engineering", left_on: "2025-02-15" },
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });

  it("is on Payroll for the months they worked and not after", async () => {
    await add();
    expect((await rowsFor("2025-02")).map((row) => row.person.email)).toContain(
      GMAIL,
    );
    expect((await rowsFor("2024-12")).map((row) => row.person.email)).toContain(
      GMAIL,
    );
    expect(
      (await rowsFor("2025-03")).map((row) => row.person.email),
    ).not.toContain(GMAIL);
    expect((await rowsFor(NOW)).map((row) => row.person.email)).not.toContain(
      GMAIL,
    );
  });

  it("can be paid a different salary in different periods", async () => {
    await add();
    await savePayDetails(
      GMAIL,
      { ...NO_PAY_DETAILS, department: "Engineering", left_on: "2025-02-15" },
      BY,
    );
    const saved = await saveSalaryHistory(
      GMAIL,
      [
        {
          until: "2024-09",
          earnings: [{ label: "Basic", amount: 30000 }],
          deductions: [],
        },
      ],
      BY,
    );
    expect(saved).toMatchObject({ ok: true });
    const early = (await rowsFor("2024-08")).find(
      (row) => row.person.email === GMAIL,
    );
    expect(early?.figures.earnings).toEqual([
      { label: "Basic", amount: 30000 },
    ]);
  });
});

describe("someone with a Studio1 address whose access is off", () => {
  it("gets old payslips with a paid date like anyone else", async () => {
    expect(
      await savePastPayslip(
        OFF,
        "2024-11",
        { pay: 50000, tds: 5000, tax: 0, payDate: "2024-11-29" },
        BY,
      ),
    ).toEqual({
      ok: true,
      status: "saved",
    });
    expect(slipRow(OFF, "2024-11")).toMatchObject({
      pay_date: "2024-11-29",
      net: 45000,
    });
    expect(member(OFF)?.status).toBe("disabled");
    expect(person(OFF)?.active).toBe(false);
  });

  it("is on Payroll in earlier months, and in the month they leave", async () => {
    expect((await rowsFor("2024-11")).map((row) => row.person.email)).toContain(
      OFF,
    );
    expect((await rowsFor(NOW)).map((row) => row.person.email)).not.toContain(
      OFF,
    );
    // Their last day is this month: this month's payslip can still be made.
    await savePayDetails(OFF, { ...NO_PAY_DETAILS, left_on: `${NOW}-05` }, BY);
    expect((await rowsFor(NOW)).map((row) => row.person.email)).toContain(OFF);
    // Gone a month ago: not this month.
    await savePayDetails(
      OFF,
      { ...NO_PAY_DETAILS, left_on: `${shiftMonth(NOW, -1)}-20` },
      BY,
    );
    expect((await rowsFor(NOW)).map((row) => row.person.email)).not.toContain(
      OFF,
    );
    expect(
      (await rowsFor(shiftMonth(NOW, -1))).map((row) => row.person.email),
    ).toContain(OFF);
  });

  it("goes on the team list as left when their details are saved, access still off", async () => {
    expect(person(NEVER_LISTED)).toBeUndefined();
    const saved = await saveTeammate(FOUNDER, {
      email: NEVER_LISTED,
      name: "Omar Old",
      kind: "employee",
      employee_code: "S1-000",
      designation: "Writer",
      joined_on: "2023-05-01",
      reviewer: "",
    });
    expect(saved).toMatchObject({ ok: true });
    expect(person(NEVER_LISTED)).toMatchObject({
      active: false,
      joined_on: "2023-05-01",
    });
    expect(member(NEVER_LISTED)).toMatchObject({ status: "disabled" });
    expect(
      await savePastPayslip(
        NEVER_LISTED,
        "2023-08",
        { pay: 20000, tds: 0, tax: 0, payDate: "2023-08-31" },
        BY,
      ),
    ).toMatchObject({
      status: "saved",
    });
    expect(slipRow(NEVER_LISTED, "2023-08")).toMatchObject({
      pay_date: "2023-08-31",
    });
  });

  it("can also be added through Add past employee", async () => {
    expect(
      await addPastPerson(FOUNDER, {
        email: NEVER_LISTED,
        name: "Omar Old",
        kind: "employee",
        joined_on: "2023-05-01",
      }),
    ).toMatchObject({
      ok: true,
    });
    expect(person(NEVER_LISTED)).toMatchObject({ active: false });
    expect(member(NEVER_LISTED)).toMatchObject({ status: "disabled" });
  });
});

describe("this month's payroll", () => {
  it("pays on the 1st of the next month unless a date is set", async () => {
    const lines = {
      earnings: [{ label: "Basic", amount: 60000 }],
      deductions: [{ label: "TDS", amount: 6000 }],
      lopDays: 0,
      saveDefaults: false,
    };
    expect(await savePayslip(PRIYA, "2025-02", lines, BY)).toEqual({
      ok: true,
    });
    expect(slipRow(PRIYA, "2025-02")).toMatchObject({
      pay_date: null,
      paid_days: 28,
    });
    expect(defaultPayDate("2025-02")).toBe("2025-03-01");
    expect(
      await savePayslip(
        PRIYA,
        "2025-02",
        { ...lines, payDate: "2025-02-28" },
        BY,
      ),
    ).toEqual({ ok: true });
    expect(slipRow(PRIYA, "2025-02")).toMatchObject({ pay_date: "2025-02-28" });
  });

  it("moves an approved claim to the month it's paid with", async () => {
    const last = shiftMonth(NOW, -1);
    db.add("team_reimbursements", {
      email: PRIYA,
      amount: 1500,
      status: "approved",
      month: monthStart(NOW),
      description: "Stickers",
    });
    const claim = db.rows("team_reimbursements")[0];
    const of = async (month: string) =>
      (await rowsFor(month)).find((row) => row.person.email === PRIYA)?.figures
        .reimbursement;
    expect(await of(NOW)).toBe(1500);
    expect(await moveReimbursement(String(claim.id), last, BY)).toEqual({
      ok: true,
    });
    expect(await of(NOW)).toBe(0);
    expect(await of(last)).toBe(1500);
    // Once it's been paid it stays where it is.
    claim.status = "paid";
    expect(await moveReimbursement(String(claim.id), NOW, BY)).toMatchObject({
      ok: false,
    });
  });

  it("puts a payslip on the person's own My day without an email, to download", async () => {
    await savePastPayslip(
      PRIYA,
      "2025-03",
      { pay: 60000, tds: 6000, tax: 0 },
      BY,
    );
    const mine = () => listPayslips({ email: PRIYA, status: "sent" });
    expect((await mine()).ok && (await mine()).ok).toBe(true);
    const before = await mine();
    expect(before.ok ? before.slips.length : -1).toBe(0);
    expect(
      await sendPayslip(PRIYA, "2025-03", BY, { email: false }),
    ).toMatchObject({ ok: true });
    expect(sendMail).not.toHaveBeenCalled();
    const after = await mine();
    expect(after.ok ? after.slips.map((slip) => slip.month) : []).toEqual([
      "2025-03",
    ]);
  });
});

describe("the payslip itself", () => {
  it("for an employee carries the once-per-person details and TDS", async () => {
    await savePayDetails(
      PRIYA,
      {
        department: "DevRel",
        pay_mode: "Bank transfer",
        bank_account: "50100123456789",
        pan: "ABCDE1234F",
        left_on: null,
      },
      BY,
    );
    await savePayslip(
      PRIYA,
      "2024-02",
      {
        earnings: [{ label: "Basic", amount: 60000 }],
        deductions: [
          { label: "TDS", amount: 6000 },
          { label: "Professional tax", amount: 200 },
        ],
        lopDays: 1,
        saveDefaults: false,
      },
      BY,
    );
    // A leap February: 29 days, one unpaid.
    expect(slipRow(PRIYA, "2024-02")).toMatchObject({
      paid_days: 28,
      lop_days: 1,
    });
    const { input } = await pdfOf(PRIYA, "2024-02", "employee-2024-02.pdf");
    expect(input).toMatchObject({
      kind: "employee",
      details: {
        department: "DevRel",
        pay_mode: "Bank transfer",
        pan: "ABCDE1234F",
      },
    });
    expect((await getPersonPay(PRIYA))?.details.bank_account).toBe(
      "50100123456789",
    );
  });

  it("for an intern is an Internship Stipend slip", async () => {
    expect(
      await savePastPayslip(
        INTERN,
        "2025-04",
        { pay: 15000, tds: 1500, tax: 0, payDate: "2025-04-30" },
        BY,
      ),
    ).toMatchObject({ status: "saved" });
    expect(slipRow(INTERN, "2025-04")).toMatchObject({
      earnings: [{ label: "Stipend", amount: 15000 }],
      paid_days: 30,
    });
    const { input } = await pdfOf(INTERN, "2025-04", "intern-2025-04.pdf");
    expect(input).toMatchObject({ kind: "intern", payDate: "2025-04-30" });
  });
});
