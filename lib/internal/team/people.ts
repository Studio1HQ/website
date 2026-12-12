import { cache } from "react";
import { inList, insertRow, selectRows, updateRows } from "@/lib/supabase-server";
import { accessFor, type Member } from "@/lib/internal/members";
import { OWNERS, isOwner, isStaffEmail } from "@/lib/internal/roles";
import { emailAddress } from "@/lib/internal/token";
import { audit } from "@/lib/internal/team/audit";
import { deleteTeamFiles, saveTeamFile } from "@/lib/internal/team/files";
import { photosChanged } from "@/lib/internal/team/photos";
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_LABEL,
  TEAM_MIGRATION_HINT,
  cleanLines,
  cleanOwnName,
  cleanSalaryHistory,
  displayName,
  isDateKey,
  isMissingTable,
  shortText,
  type PayDetails,
  type PayLine,
  type PersonKind,
  type SalaryPeriod,
  type TeamPerson,
  type TeamPersonPay,
  type TeamResult,
} from "@/lib/internal/team/shared";

/**
 * The team roster (team_people): employees and interns with their employee
 * ID, name, photo and payslip defaults. No session checks here; the pages and
 * actions do that. Server only.
 */

const TABLE = "team_people";

/**
 * Everything but the salary lines. Reads that aren't for the Money pages ask
 * for these columns only, so pay never leaves the database for them.
 */
const PUBLIC_COLUMNS = "email,name,employee_code,photo_path,kind,designation,joined_on,reviewer,active,updated_at,created_at";

function toPerson(row: Record<string, unknown>): TeamPerson | null {
  if (typeof row.email !== "string") return null;
  return {
    email: row.email,
    name: typeof row.name === "string" ? row.name : "",
    employee_code: typeof row.employee_code === "string" && row.employee_code ? row.employee_code : null,
    photo_path: typeof row.photo_path === "string" && row.photo_path ? row.photo_path : null,
    kind: row.kind === "intern" ? "intern" : "employee",
    designation: typeof row.designation === "string" ? row.designation : "",
    joined_on: typeof row.joined_on === "string" ? row.joined_on : null,
    reviewer: typeof row.reviewer === "string" && row.reviewer ? row.reviewer : null,
    active: row.active !== false,
    updated_at: String(row.updated_at ?? ""),
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
  };
}

const text = (value: unknown) => (typeof value === "string" ? value : "");

function toPayDetails(row: Record<string, unknown>): PayDetails {
  return {
    department: text(row.department),
    pay_mode: text(row.pay_mode),
    bank_account: text(row.bank_account),
    pan: text(row.pan),
    left_on: typeof row.left_on === "string" && row.left_on ? row.left_on.slice(0, 10) : null,
  };
}

function toPersonPay(row: Record<string, unknown>): TeamPersonPay | null {
  const person = toPerson(row);
  return person
    ? {
        ...person,
        earnings: cleanLines(row.earnings),
        deductions: cleanLines(row.deductions),
        details: toPayDetails(row),
        history: cleanSalaryHistory(row.salary_history),
      }
    : null;
}

/**
 * This person's own roster row (if active) and the interns whose days they
 * log. Quiet when the migration hasn't run: the dashboard works without it.
 */
export async function teamAccessFor(email: string): Promise<{ person: TeamPerson | null; interns: string[] }> {
  const result = await selectRows(
    TABLE,
    new URLSearchParams({
      select: PUBLIC_COLUMNS,
      or: `(email.eq."${email}",reviewer.eq."${email}")`,
      active: "eq.true",
      limit: "200",
    }),
  );
  if (!result.ok) {
    if (!isMissingTable(result.message)) console.error(`[team] reading ${TABLE} failed: ${result.message}`);
    return { person: null, interns: [] };
  }
  const people = result.rows.map(toPerson).filter((person): person is TeamPerson => person !== null);
  return {
    person: people.find((person) => person.email === email) ?? null,
    // Only staff log interns' days: an outside writer named as a reviewer
    // doesn't get the People page.
    interns: isStaffEmail(email)
      ? people.filter((person) => person.kind === "intern" && person.reviewer === email).map((person) => person.email)
      : [],
  };
}

/**
 * The active interns this person reviews (logs the days of), or null when
 * the list can't be read.
 */
export async function internsOf(reviewer: string): Promise<TeamPerson[] | null> {
  const result = await selectRows(
    TABLE,
    new URLSearchParams({
      select: PUBLIC_COLUMNS,
      reviewer: `eq.${reviewer}`,
      kind: "eq.intern",
      active: "eq.true",
      limit: "200",
    }),
  );
  if (!result.ok) {
    if (isMissingTable(result.message)) return [];
    console.error(`[team] reading ${TABLE} failed: ${result.message}`);
    return null;
  }
  return result.rows.map(toPerson).filter((person): person is TeamPerson => person !== null);
}

/**
 * The founders belong on the team list like everyone else, so People shows
 * them and Payroll can make their payslips, without anyone adding them
 * first. Adds whichever of them is missing; a founder already there (even
 * marked as left) is never touched. Checked once per server instance, on a
 * founder's request (lib/internal/session.ts).
 */
let ownersOnTeam: Promise<void> | null = null;

export function ensureOwnersOnTeam() {
  ownersOnTeam ??= addMissingOwners().then((done) => {
    // Try again on the next request when the read or a write failed.
    if (!done) ownersOnTeam = null;
  });
  return ownersOnTeam;
}

async function addMissingOwners(): Promise<boolean> {
  const found = await selectRows(TABLE, new URLSearchParams({ select: "email", email: inList([...OWNERS]), limit: "10" }));
  if (!found.ok) {
    if (!isMissingTable(found.message)) console.error(`[team] checking the founders on ${TABLE} failed: ${found.message}`);
    return false;
  }
  const have = new Set(found.rows.map((row) => row.email));
  let done = true;
  for (const email of OWNERS) {
    if (have.has(email)) continue;
    const row = { email, name: displayName({ email }), kind: "employee", designation: "Co-founder", updated_by: "system" };
    const added = await insertRow(TABLE, row);
    if (added.ok) await audit({ actor: "system", area: "people", action: "added", subject: email, detail: row });
    else if (!added.duplicate) {
      console.error(`[team] adding founder ${email} failed: ${added.message}`);
      done = false;
    }
  }
  return done;
}

/**
 * Puts someone on the team list when they have no row there at all:
 * everyone at Studio1 with dashboard access is on it, which is what gives
 * them My day and Tasks and shows them on People. Inviting and approving
 * call this (lib/internal/team/teammates.ts, the login). A row that's already
 * there, even one marked as left, is never touched. True when they were
 * added, false when a row was there already, null when the write failed.
 */
export async function addToTeam(email: string, name: string, by: string): Promise<boolean | null> {
  const row = { email, name: name.trim() || displayName({ email }), kind: "employee", updated_by: by };
  const added = await insertRow(TABLE, row);
  if (added.ok) {
    await audit({ actor: by, area: "people", action: "added", subject: email, detail: row });
    return true;
  }
  if (added.duplicate) return false;
  if (!isMissingTable(added.message)) console.error(`[team] adding ${email} to ${TABLE} failed: ${added.message}`);
  return null;
}

/**
 * Puts every approved Studio1 member who isn't on the team list yet onto it
 * (addToTeam), so nobody invited or approved before that was automatic is
 * left out. People runs it when it opens, with the lists
 * they've already read: `people` must be the whole list, left ones
 * included, so nobody marked as left comes back. The addresses added.
 */
export async function addMissingMembers(
  members: readonly Pick<Member, "email" | "name" | "status">[],
  people: readonly Pick<TeamPerson, "email">[],
  by: string,
): Promise<string[]> {
  const listed = new Set(people.map((person) => person.email.toLowerCase()));
  const missing = members.filter(
    (member) =>
      member.status === "active" &&
      isStaffEmail(member.email) &&
      !isOwner(member.email) &&
      !listed.has(member.email.toLowerCase()),
  );
  const added: string[] = [];
  for (const member of missing) {
    if (await addToTeam(member.email.toLowerCase(), member.name, by)) added.push(member.email);
  }
  return added;
}

/** Addresses addToTeam has already been tried for on this server instance. */
const onTeamChecked = new Set<string>();

/**
 * addToTeam for the signed-in person, at most once per server instance (it's
 * checked on every request; lib/internal/session.ts). For people approved
 * before inviting and approving did it themselves. True when they were added.
 */
export async function ensureOnTeam(email: string, name: string): Promise<boolean> {
  if (onTeamChecked.has(email)) return false;
  onTeamChecked.add(email);
  const added = await addToTeam(email, name, "system");
  // Try again on a later request when the write failed.
  if (added === null) onTeamChecked.delete(email);
  return added === true;
}

export type PeopleResult = { ok: true; people: TeamPerson[] } | { ok: false; message: string; missing: boolean };

function peopleQuery(columns: string, options: { activeOnly?: boolean; emails?: string[] }) {
  const query = new URLSearchParams({ select: columns, order: "active.desc,name.asc,email.asc", limit: "500" });
  if (options.activeOnly) query.set("active", "eq.true");
  if (options.emails) query.set("email", inList(options.emails));
  return query;
}

function listError(message: string): { ok: false; message: string; missing: boolean } {
  const missing = isMissingTable(message);
  if (!missing) console.error(`[team] listing ${TABLE} failed: ${message}`);
  return { ok: false, missing, message: missing ? TEAM_MIGRATION_HINT : "Couldn't load the team." };
}

/** Everyone on the roster, active first, then by name. No salary lines. */
export async function listPeople(options: { activeOnly?: boolean; emails?: string[] } = {}): Promise<PeopleResult> {
  if (options.emails && options.emails.length === 0) return { ok: true, people: [] };
  const result = await selectRows(TABLE, peopleQuery(PUBLIC_COLUMNS, options));
  if (!result.ok) return listError(result.message);
  return { ok: true, people: result.rows.map(toPerson).filter((person): person is TeamPerson => person !== null) };
}

/**
 * Everyone active on the roster, read once per page however many loaders
 * ask (who a task can be shared with, the people calls name, whose tasks
 * someone may see). For pages only: an action that has just changed the
 * list reads it again with listPeople. Don't change the list it hands back.
 */
export const listActivePeople = cache((): Promise<PeopleResult> => listPeople({ activeOnly: true }));

export type PeoplePayResult = { ok: true; people: TeamPersonPay[] } | { ok: false; message: string; missing: boolean };

/** The roster with salary lines, for payroll. Admin pages only. */
export async function listPeoplePay(): Promise<PeoplePayResult> {
  const result = await selectRows(TABLE, peopleQuery("*", {}));
  if (!result.ok) return listError(result.message);
  return { ok: true, people: result.rows.map(toPersonPay).filter((person): person is TeamPersonPay => person !== null) };
}

export async function getPerson(email: string): Promise<TeamPerson | null> {
  const result = await selectRows(TABLE, new URLSearchParams({ select: PUBLIC_COLUMNS, email: `eq.${email}`, limit: "1" }));
  return result.ok && result.rows[0] ? toPerson(result.rows[0]) : null;
}

/** Like getPerson, but a failed read says so instead of answering "not there". */
export async function findPerson(email: string): Promise<{ ok: true; person: TeamPerson | null } | { ok: false }> {
  const result = await selectRows(TABLE, new URLSearchParams({ select: PUBLIC_COLUMNS, email: `eq.${email}`, limit: "1" }));
  return result.ok ? { ok: true, person: result.rows[0] ? toPerson(result.rows[0]) : null } : { ok: false };
}

/** One person with their salary lines, for payroll. Admin pages only. */
export async function getPersonPay(email: string): Promise<TeamPersonPay | null> {
  const result = await selectRows(TABLE, new URLSearchParams({ select: "*", email: `eq.${email}`, limit: "1" }));
  return result.ok && result.rows[0] ? toPersonPay(result.rows[0]) : null;
}

/* ----------------------------------------------------------------- input */

export type PersonInput = {
  email: string;
  name: string;
  employee_code: string | null;
  kind: PersonKind;
  designation: string;
  joined_on: string | null;
  reviewer: string | null;
  active: boolean;
};

/** Checks what an admin typed for a person; returns the clean row or why not. */
export function cleanPerson(input: Record<string, unknown>): { ok: true; person: PersonInput } | { ok: false; message: string } {
  const email = emailAddress(input.email);
  if (!email) return { ok: false, message: "Enter a valid email address." };
  const code = shortText(input.employee_code, 24);
  if (code && !/^[A-Za-z0-9][A-Za-z0-9/_-]*$/.test(code)) {
    return { ok: false, message: "Employee IDs use letters, digits, - _ or / only." };
  }
  const joined = shortText(input.joined_on, 10);
  if (joined && !isDateKey(joined)) return { ok: false, message: "The joining date isn't a valid date." };
  const kind: PersonKind = input.kind === "intern" ? "intern" : "employee";
  const reviewerRaw = shortText(input.reviewer, 254);
  const reviewer = reviewerRaw ? emailAddress(reviewerRaw) : null;
  if (reviewerRaw && !reviewer) return { ok: false, message: "The reviewer needs a valid email address." };
  if (reviewer && reviewer === email) return { ok: false, message: "Someone can't review their own days." };
  return {
    ok: true,
    person: {
      email,
      name: shortText(input.name, 80),
      employee_code: code || null,
      kind,
      designation: shortText(input.designation, 80),
      joined_on: joined || null,
      reviewer: kind === "intern" ? reviewer : null,
      active: input.active !== false,
    },
  };
}

/**
 * Why this address can't log an intern's days, or null when it can. Naming a
 * reviewer lets them into the dashboard (the People page), so it has to be
 * someone at Studio1 who's still around: an owner, an active dashboard
 * member, or an active person on the team list.
 */
export async function reviewerProblem(reviewer: string): Promise<string | null> {
  if (!isStaffEmail(reviewer)) return "A reviewer needs an @studio1hq.com address.";
  if (isOwner(reviewer)) return null;
  const [access, person] = await Promise.all([accessFor(reviewer), getPerson(reviewer)]);
  if (access.kind === "member" && access.member.status === "disabled") return "That reviewer's dashboard access is turned off.";
  if (access.kind === "member" && access.member.status === "active" && access.member.roles.length > 0) return null;
  if (person?.active) return null;
  return "The reviewer has to be on the team list or have dashboard access first.";
}

function saveError(message: string): TeamResult {
  if (isMissingTable(message)) return { ok: false, message: TEAM_MIGRATION_HINT };
  if (message.includes("team_people_employee_code") || (message.includes("23505") && message.includes("employee_code"))) {
    return { ok: false, message: "Someone else already has that employee ID." };
  }
  return { ok: false, message: "Couldn't save. Try again in a minute." };
}

/** Adds someone to the roster. */
export async function addPerson(person: PersonInput, by: string): Promise<TeamResult> {
  const result = await insertRow(TABLE, { ...person, updated_by: by });
  if (result.ok) {
    await audit({ actor: by, area: "people", action: "added", subject: person.email, detail: { ...person } });
    return { ok: true };
  }
  if (result.duplicate && !result.message.includes("employee_code")) {
    return { ok: false, message: "That person is already on the team list." };
  }
  console.error(`[team] adding ${person.email} failed: ${result.message}`);
  return saveError(result.message);
}

const TRACKED = ["name", "employee_code", "kind", "designation", "joined_on", "reviewer", "active"] as const;

/** The details that differ, as before and after, for the audit trail; null when nothing changed. */
export function personChanges(
  before: Partial<PersonInput>,
  after: Partial<PersonInput>,
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  const was: Record<string, unknown> = {};
  const now: Record<string, unknown> = {};
  for (const key of TRACKED) {
    if (!(key in after) || (before[key] ?? null) === (after[key] ?? null)) continue;
    was[key] = before[key] ?? null;
    now[key] = after[key] ?? null;
  }
  return Object.keys(now).length ? { before: was, after: now } : null;
}

async function auditChanges(email: string, by: string, before: Partial<PersonInput>, after: Partial<PersonInput>) {
  const detail = personChanges(before, after);
  if (detail) await audit({ actor: by, area: "people", action: "changed", subject: email, detail });
}

/** Changes someone's details; the email stays the same. `before` goes in the audit trail. */
export async function updatePerson(person: PersonInput, by: string, before?: TeamPerson | null): Promise<TeamResult> {
  const { email, ...rest } = person;
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { ...rest, updated_by: by, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) {
    console.error(`[team] updating ${email} failed: ${result.message}`);
    return saveError(result.message);
  }
  if (!result.count) return { ok: false, message: "That person isn't on the team list." };
  if (before) await auditChanges(email, by, before, person);
  return { ok: true };
}

/** One person's employee ID and nothing else. `before` goes in the audit trail. */
export async function setEmployeeCode(email: string, code: string | null, by: string, before?: TeamPerson | null): Promise<TeamResult> {
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { employee_code: code, updated_by: by, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) {
    console.error(`[team] setting ${email}'s employee ID failed: ${result.message}`);
    return saveError(result.message);
  }
  if (!result.count) return { ok: false, message: "That person isn't on the team list." };
  if (before) await auditChanges(email, by, before, { employee_code: code });
  return { ok: true };
}

/** Someone's own name, from My day. */
export async function updateOwnName(email: string, name: unknown): Promise<TeamResult> {
  const clean = cleanOwnName(name);
  if (!clean.ok) return clean;
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { name: clean.name, updated_by: email, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) return saveError(result.message);
  return result.count ? { ok: true } : { ok: false, message: "You're not on the team list yet. Ask an admin to add you." };
}

/** A square 320px WebP of the upload, replacing the old photo. */
export async function setPhoto(email: string, file: File): Promise<TeamResult> {
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, message: `Photos can be ${MAX_UPLOAD_LABEL} at most.` };
  let webp: Buffer;
  try {
    const { default: sharp } = await import("sharp");
    webp = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(320, 320, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return { ok: false, message: "That file isn't a photo we can use. Try a PNG, JPG or WebP." };
  }
  const before = await getPerson(email);
  if (!before) return { ok: false, message: "That person isn't on the team list." };
  const saved = await saveTeamFile("photos", crypto.randomUUID(), webp, "photo.webp");
  if (!saved.ok) return saved;
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { photo_path: saved.path, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) {
    await deleteTeamFiles([saved.path]);
    return saveError(result.message);
  }
  await deleteTeamFiles([before.photo_path]);
  photosChanged();
  return { ok: true };
}

export async function removePhoto(email: string): Promise<TeamResult> {
  const before = await getPerson(email);
  if (!before?.photo_path) return { ok: true };
  const result = await updateRows(TABLE, new URLSearchParams({ email: `eq.${email}` }), { photo_path: null }, "email");
  if (!result.ok) return saveError(result.message);
  await deleteTeamFiles([before.photo_path]);
  photosChanged();
  return { ok: true };
}

/** The salary lines someone's next payslips start from. */
export async function savePayDefaults(
  email: string,
  lines: { earnings: PayLine[]; deductions: PayLine[] },
  by: string,
): Promise<TeamResult> {
  const before = await getPersonPay(email);
  const after = { earnings: cleanLines(lines.earnings), deductions: cleanLines(lines.deductions) };
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { ...after, updated_by: by, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) return saveError(result.message);
  if (!result.count) return { ok: false, message: "That person isn't on the team list." };
  if (JSON.stringify(before ? { earnings: before.earnings, deductions: before.deductions } : null) !== JSON.stringify(after)) {
    await audit({
      actor: by,
      area: "payroll",
      action: "salary-lines",
      subject: email,
      detail: { before: before ? { earnings: before.earnings, deductions: before.deductions } : null, after },
    });
  }
  return { ok: true };
}

/** Before 20261205120000_payroll_details.sql there are no payroll detail columns. */
export const PAY_DETAILS_MIGRATION_HINT =
  "Run supabase/migrations/20261205120000_payroll_details.sql in Supabase first: it adds department, pay mode, bank account, PAN and the leaving date.";

export function noPayDetailColumns(message: string) {
  return isMissingTable(message) && /department|pay_mode|bank_account|\bpan\b|left_on|pay_date/.test(message);
}

/** Checks the payroll details an admin typed; returns the clean set or why not. */
export function cleanPayDetails(input: Record<string, unknown>): { ok: true; details: PayDetails } | { ok: false; message: string } {
  const pan = shortText(input.pan, 20).toUpperCase().replace(/\s+/g, "");
  if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return { ok: false, message: "A PAN looks like ABCDE1234F." };
  const account = shortText(input.bank_account, 60).replace(/[\s-]+/g, "");
  if (account && !/^[A-Za-z0-9]{4,34}$/.test(account)) return { ok: false, message: "The bank account number should be letters and digits only." };
  const left = shortText(input.left_on, 10);
  if (left && !isDateKey(left)) return { ok: false, message: "The leaving date isn't a valid date." };
  return {
    ok: true,
    details: {
      department: shortText(input.department, 60),
      pay_mode: shortText(input.pay_mode, 40),
      bank_account: account,
      pan,
      left_on: left || null,
    },
  };
}

/**
 * Sets someone's payroll details (department, pay mode, bank account, PAN,
 * leaving date). Founders only; the action checks that.
 */
export async function savePayDetails(email: string, details: PayDetails, by: string): Promise<TeamResult> {
  const before = await getPersonPay(email);
  if (!before) return { ok: false, message: "That person isn't on the team list." };
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { ...details, updated_by: by, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) {
    if (noPayDetailColumns(result.message)) return { ok: false, message: PAY_DETAILS_MIGRATION_HINT };
    return saveError(result.message);
  }
  if (!result.count) return { ok: false, message: "That person isn't on the team list." };
  // The account number and PAN stay out of the audit log: only that they changed.
  const changed = (Object.keys(details) as (keyof PayDetails)[]).filter((key) => before.details[key] !== details[key]);
  if (changed.length) {
    await audit({ actor: by, area: "payroll", action: "pay-details", subject: email, detail: { changed } });
  }
  return { ok: true };
}

/** Before 20261208120000_salary_history.sql there's no salary_history column. */
export const SALARY_HISTORY_MIGRATION_HINT =
  "Run supabase/migrations/20261208120000_salary_history.sql in Supabase first: it adds earlier salaries.";

/**
 * Sets what someone was paid in earlier periods. Founders only; the action
 * checks that. Amounts stay out of the audit log's subject, like salary lines.
 */
export async function saveSalaryHistory(email: string, history: SalaryPeriod[], by: string): Promise<TeamResult> {
  const before = await getPersonPay(email);
  if (!before) return { ok: false, message: "That person isn't on the team list." };
  const after = cleanSalaryHistory(history);
  const result = await updateRows(
    TABLE,
    new URLSearchParams({ email: `eq.${email}` }),
    { salary_history: after, updated_by: by, updated_at: new Date().toISOString() },
    "email",
  );
  if (!result.ok) {
    if (isMissingTable(result.message) && /salary_history/.test(result.message)) return { ok: false, message: SALARY_HISTORY_MIGRATION_HINT };
    return saveError(result.message);
  }
  if (!result.count) return { ok: false, message: "That person isn't on the team list." };
  if (JSON.stringify(before.history) !== JSON.stringify(after)) {
    await audit({ actor: by, area: "payroll", action: "salary-history", subject: email, detail: { before: before.history, after } });
  }
  return { ok: true };
}
