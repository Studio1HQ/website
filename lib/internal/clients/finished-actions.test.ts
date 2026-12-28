import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The saves behind the tick-list, a pause and Wrap up, against tables kept
 * in memory: what gets written, and that nothing is written twice.
 */

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  staff: { email: "lead@studio1hq.com", clients: "manager", clientScope: null, roles: [] as string[] },
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/internal/session", () => ({
  requireClients: async () => db.staff,
  canSeeMoney: () => false,
  staffName: () => "Lead",
}));
vi.mock("@/lib/internal/clients/logo", () => ({ clientLogo: async () => null }));
vi.mock("@/lib/internal/notifications/data", () => ({ notify: async () => undefined }));
vi.mock("@/lib/supabase-server", () => {
  const NOT_FILTERS = new Set(["select", "order", "limit", "offset"]);
  const matches = (row: Row, query: URLSearchParams) =>
    [...query.entries()].every(([key, filter]) => {
      if (NOT_FILTERS.has(key)) return true;
      const value = row[key] ?? null;
      const rest = filter.replace(/^(not\.is|is|in|eq|gte|lt)\./, "");
      if (filter.startsWith("not.is.")) return value !== null;
      if (filter.startsWith("is.")) return value === null;
      if (filter.startsWith("in.")) return rest.slice(1, -1).split(",").map((item) => item.replaceAll('"', "")).includes(String(value));
      if (filter.startsWith("gte.")) return String(value) >= rest;
      return String(value) === rest;
    });
  const rowsOf = (table: string) => (db.tables[table] ??= []);
  const insert = (table: string, row: Row) => {
    // The table's own rule: a live piece has its link.
    if (table === "client_deliverables" && row.status === "published" && !row.published_url) return { ok: false, message: "23514" };
    rowsOf(table).push({ id: crypto.randomUUID(), ...row });
    return { ok: true };
  };
  return {
    inList: (values: string[]) => `in.(${values.join(",")})`,
    selectRows: async (table: string, query: URLSearchParams) => ({ ok: true, rows: rowsOf(table).filter((row) => matches(row, query)).map((row) => ({ ...row })) }),
    insertRow: async (table: string, row: Row) => insert(table, row),
    insertRows: async (table: string, rows: Row[]) => rows.map((row) => insert(table, row)).at(-1) ?? { ok: true },
    updateRows: async (table: string, query: URLSearchParams, patch: Row) => {
      const hit = rowsOf(table).filter((row) => matches(row, query));
      // An unknown column is refused, like the real thing before its migration.
      const unknown = Object.keys(patch).find((key) => /^(client_checked|paused_until|status_note)/.test(key) && hit[0] && !(key in hit[0]));
      if (unknown) return { ok: false, message: `PGRST204 ${unknown}` };
      hit.forEach((row) => Object.assign(row, patch));
      return { ok: true, count: hit.length };
    },
    deleteRows: async (table: string, query: URLSearchParams) => {
      const gone = rowsOf(table).filter((row) => matches(row, query));
      db.tables[table] = rowsOf(table).filter((row) => !gone.includes(row));
      return { ok: true, count: gone.length, rows: gone };
    },
    upsertRows: async () => ({ ok: true }),
  };
});

const actions = await import("@/app/internal/(dashboard)/clients/actions");

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const CLIENT = uuid(1);
const WORK = uuid(2);
const DECEMBER = uuid(3);
const BLOGS = uuid(4);
const task = (n: number, more: Row = {}) => ({
  id: uuid(100 + n),
  title: `Task ${n}`,
  email: "writer@studio1hq.com",
  notes: "",
  status: "done",
  done_on: "2026-12-15",
  engagement_id: WORK,
  deliverable_id: null,
  client_checked_at: null,
  client_checked_by: null,
  ...more,
});
const pick = (n: number, more: Row = {}) => ({ id: uuid(100 + n), kind: "blog", withClient: false, link: "", ...more });
const pieces = () => db.tables.client_deliverables;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-28T06:00:00Z"), toFake: ["Date"] });
  db.staff.clients = "manager";
  db.tables = {
    client_accounts: [{ id: CLIENT, name: "Acme", slug: "acme", status: "active", archived_at: null, paused_until: null, status_note: "" }],
    client_engagements: [{ id: WORK, client_id: CLIENT, name: "DevRel", type: "devrel_retainer", status: "active", starts_on: null, ends_on: null }],
    client_cycles: [{ id: DECEMBER, engagement_id: WORK, month: "2026-12", state: "active" }],
    client_scope_lines: [{ id: BLOGS, cycle_id: DECEMBER, kind: "blog", label: "", planned: 4, position: 0 }],
    client_deliverables: [],
    client_status_events: [],
    client_scope_templates: [],
    team_tasks: [task(1), task(2), task(3)],
  };
});

describe("adding finished tasks", () => {
  it("makes each one a piece of its month, counted toward the plan", async () => {
    const result = await actions.addFinishedTasks(CLIENT, [
      pick(1, { link: "https://acme.dev/post" }),
      pick(2, { withClient: true }),
      pick(3, { kind: "video" }),
    ]);
    expect(result).toMatchObject({ ok: true, message: "3 pieces added. 1 still needs its live link" });
    const [live, client, noLink] = [1, 2, 3].map((n) => pieces().find((item) => item.title === `Task ${n}`)!);
    expect(live).toMatchObject({ status: "published", published_url: "https://acme.dev/post", published_at: "2026-12-15T06:30:00.000Z", cycle_id: DECEMBER, scope_line_id: BLOGS, owner: "writer@studio1hq.com" });
    expect(client).toMatchObject({ status: "client_review", client_due_on: "2026-12-31" });
    // Not live without a link, and the plan has no videos: outside the plan.
    expect(noLink).toMatchObject({ status: "approved", scope_line_id: null });
    expect(db.tables.team_tasks.map((item) => item.deliverable_id)).toEqual([live.id, client.id, noLink.id]);
    expect(db.tables.client_status_events).toHaveLength(3);
  });

  it("never adds the same task twice", async () => {
    await actions.addFinishedTasks(CLIENT, [pick(1), pick(1)]);
    expect(pieces()).toHaveLength(1);
    expect(await actions.addFinishedTasks(CLIENT, [pick(1)])).toMatchObject({ ok: false });
    expect(pieces()).toHaveLength(1);
    // Two people pressing Add at once: one copy stays.
    await Promise.all([actions.addFinishedTasks(CLIENT, [pick(2)]), actions.addFinishedTasks(CLIENT, [pick(2)])]);
    expect(pieces().filter((item) => item.title === "Task 2")).toHaveLength(1);
  });

  it("starts the month it belongs to when nobody has", async () => {
    db.tables.client_cycles = [];
    db.tables.client_scope_lines = [];
    expect(await actions.addFinishedTasks(CLIENT, [pick(1)])).toMatchObject({ ok: true });
    expect(db.tables.client_cycles).toMatchObject([{ month: "2026-12", engagement_id: WORK, state: "active" }]);
    expect(pieces()[0].cycle_id).toBe(db.tables.client_cycles[0].id);
  });

  it("leaves alone what isn't this client's, isn't finished, or isn't theirs to add", async () => {
    db.tables.team_tasks = [task(1, { engagement_id: uuid(9) }), task(2, { status: "doing" })];
    expect(await actions.addFinishedTasks(CLIENT, [pick(1), pick(2)])).toMatchObject({ ok: false });
    db.tables.team_tasks = [task(3)];
    expect(await actions.addFinishedTasks(CLIENT, [pick(3, { link: "javascript:alert(1)" })])).toMatchObject({ ok: false });
    expect(await actions.addFinishedTasks(CLIENT, [pick(3, { kind: "nonsense" })])).toMatchObject({ ok: false });
    db.staff.clients = "member";
    expect(await actions.addFinishedTasks(CLIENT, [pick(3)])).toMatchObject({ ok: false });
    expect(await actions.leaveOutTasks(CLIENT, [uuid(103)])).toMatchObject({ ok: false });
    expect(await actions.wrapUpClient(CLIENT)).toMatchObject({ ok: false });
    expect(pieces()).toHaveLength(0);
    expect(db.tables.client_accounts[0].status).toBe("active");
  });

  it("leaves tasks out for good, or says what to run first", async () => {
    expect(await actions.leaveOutTasks(CLIENT, [uuid(101)])).toMatchObject({ ok: true });
    expect(db.tables.team_tasks[0]).toMatchObject({ client_checked_by: "lead@studio1hq.com" });
    expect(db.tables.team_tasks[1].client_checked_at).toBeNull();
    for (const row of db.tables.team_tasks) delete row.client_checked_at;
    const result = await actions.leaveOutTasks(CLIENT, [uuid(102)]);
    expect(result.ok ? "" : result.message).toContain("20261228120000");
  });
});

describe("pausing", () => {
  const client = () => db.tables.client_accounts[0];

  it("keeps the note and the date while paused, and clears them after", async () => {
    expect(await actions.saveClient(CLIENT, { status: "paused", paused_until: "2027-01-28", status_note: "Paused for a month" })).toMatchObject({ ok: true });
    expect(client()).toMatchObject({ status: "paused", paused_until: "2027-01-28", status_note: "Paused for a month" });
    // Another field saved meanwhile leaves the note alone.
    await actions.saveClient(CLIENT, { contact_name: "Jo" });
    expect(client().status_note).toBe("Paused for a month");
    await actions.saveClient(CLIENT, { status: "active" });
    expect(client()).toMatchObject({ status: "active", paused_until: null, status_note: "" });
  });

  it("won't take a day that has passed", async () => {
    expect(await actions.saveClient(CLIENT, { status: "paused", paused_until: "2026-12-01", status_note: "" })).toMatchObject({ ok: false });
    expect(client().status).toBe("active");
  });

  it("still pauses before the migration, and says the note wasn't kept", async () => {
    delete client().paused_until;
    delete client().status_note;
    const result = await actions.saveClient(CLIENT, { status: "paused", paused_until: "2027-01-28", status_note: "Why" });
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.warning).toContain("20261228120000");
    expect(client()).toMatchObject({ status: "paused" });
    expect(client()).not.toHaveProperty("status_note");
  });
});

describe("wrapping up", () => {
  it("ends the work and the client, keeping agreed end dates", async () => {
    db.tables.client_engagements.push(
      { id: uuid(20), client_id: CLIENT, name: "Launch", type: "campaign", status: "active", starts_on: "2026-12-02", ends_on: "2026-12-20" },
      { id: uuid(21), client_id: CLIENT, name: "Later", type: "campaign", status: "planned", starts_on: "2027-02-01", ends_on: null },
    );
    expect(await actions.wrapUpClient(CLIENT)).toMatchObject({ ok: true });
    expect(db.tables.client_engagements.map((item) => [item.status, item.ends_on])).toEqual([
      ["ended", "2026-12-28"],
      ["ended", "2026-12-20"],
      ["ended", null],
    ]);
    expect(db.tables.client_accounts[0].status).toBe("ended");
  });
});
