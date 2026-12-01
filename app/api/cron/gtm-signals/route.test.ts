import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The whole job, through the route, with the database in memory. `missing`
// stands in for the GTM migration not having run: the watch column and
// agent_signals answer the way PostgREST does when they aren't there.
const missing = new Set<string>();
vi.mock("@/lib/supabase-server", async () => {
  const { fakeSupabase } = await import("@/lib/internal/team/test-db");
  const gone = (what: string) => ({
    ok: false as const,
    duplicate: false,
    message: `404 {"code":"PGRST205","message":"Could not find the table 'public.${what}'"}`,
  });
  const noWatch = (query: URLSearchParams) =>
    missing.has("watch") &&
    ((query.get("select") ?? "").split(",").includes("watch") ||
      query.has("watch"));
  return {
    ...fakeSupabase,
    async selectRows(table: string, query: URLSearchParams) {
      if (missing.has(table)) return gone(table);
      if (table === "outreach_orgs" && noWatch(query))
        return {
          ok: false as const,
          message:
            '400 {"code":"42703","message":"column outreach_orgs.watch does not exist"}',
        };
      return fakeSupabase.selectRows(table, query);
    },
    async upsertRows(...args: Parameters<typeof fakeSupabase.upsertRows>) {
      if (missing.has(args[0])) return gone(args[0]);
      return fakeSupabase.upsertRows(...args);
    },
  };
});
vi.mock("@/lib/internal/notifications/data", () => ({
  notify: vi.fn(async () => undefined),
}));

const { GET } = await import("@/app/api/cron/gtm-signals/route");
const { db } = await import("@/lib/internal/team/test-db");
const { notify } = await import("@/lib/internal/notifications/data");
const { OWNERS } = await import("@/lib/internal/roles");

const SECRET = "a-cron-secret-of-some-length";
/** `null` sends no Authorization header at all. */
const call = (authorization: string | null = `Bearer ${SECRET}`) =>
  GET(
    new NextRequest("https://dashboard.studio1hq.com/api/cron/gtm-signals", {
      headers: authorization ? { authorization } : {},
    }),
  );

const ACME = "11111111-1111-4111-8111-111111111111";
const DAY_MS = 86_400_000;
// 09:00 in IST on 1 Dec 2026, about when the job runs.
const NOW = new Date("2026-12-01T03:30:00Z");
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * DAY_MS).toISOString();

function prospect(over: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    name: "Company",
    kind: "client",
    source: "outbound",
    stage: "lead",
    client_id: null,
    owner: null,
    domain: null,
    watch: true,
    ...over,
  };
}

const job = {
  id: "77777777-7777-4777-8777-777777777777",
  title: "Developer Advocate",
  company: "Acme",
  website: "https://acme.dev",
  url: "https://jobs.example/acme/da",
  posted_on: "2026-11-25",
  live: true,
};

const watchSetting = (value: Record<string, unknown>) =>
  db.add("agent_settings", { key: "watch", value });

beforeEach(() => {
  db.reset();
  missing.clear();
  vi.mocked(notify).mockClear();
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("the signals job's route", () => {
  it("runs nothing without the right secret", async () => {
    db.add(
      "outreach_orgs",
      prospect({ id: ACME, name: "Acme", domain: "acme.dev" }),
    );
    db.add("devrel_jobs", job);
    for (const header of [null, "Bearer wrong", `Bearer ${SECRET}x`]) {
      expect((await call(header)).status).toBe(404);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(404);
    expect(db.rows("agent_signals")).toEqual([]);
    expect(db.rows("agent_events")).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it("does nothing, and says so, before the migration", async () => {
    missing.add("watch");
    missing.add("agent_signals");
    db.add(
      "outreach_orgs",
      prospect({ id: ACME, name: "Acme", domain: "acme.dev" }),
    );
    db.add("devrel_jobs", job);
    watchSetting({ enabled: true, per_day: 5, every_days: 7 });
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, ready: false });
    expect(db.rows("agent_events")).toEqual([]);
    expect(notify).not.toHaveBeenCalled();
  });

  it("adds a hiring signal for a watched company with a matching job, and tells the founders and the owner once", async () => {
    db.add(
      "outreach_orgs",
      prospect({
        id: ACME,
        name: "Acme",
        domain: "acme.dev",
        owner: "priya@studio1hq.com",
        est_value: 9000,
      }),
      // Not watched, and a lead: neither gets a signal from the same job.
      prospect({ name: "Acme", domain: "acme.dev", watch: false }),
      prospect({
        name: "Acme Lead",
        domain: "acme.dev",
        source: "inbound_call",
      }),
    );
    db.add("devrel_jobs", job);
    const response = await call();
    expect(await response.json()).toMatchObject({
      ok: true,
      ready: true,
      hiring: 1,
      notices: 1,
    });
    expect(db.rows("agent_signals")).toHaveLength(1);
    expect(db.rows("agent_signals")[0]).toMatchObject({
      org_id: ACME,
      kind: "hiring",
      strength: "strong",
      summary: "Opened a role: Developer Advocate",
      source_url: "https://jobs.example/acme/da",
      dedupe_key: `job-${job.id}`,
    });
    expect(db.rows("agent_signals")[0].notified_at).toBeTruthy();
    expect(notify).toHaveBeenCalledTimes(1);
    const [to, actor, notice] = vi.mocked(notify).mock.calls[0];
    expect([...to]).toEqual(
      expect.arrayContaining([...OWNERS, "priya@studio1hq.com"]),
    );
    expect(actor).toBe("cron:signals");
    expect(notice).toMatchObject({
      kind: "other",
      title: "New signal for Acme",
      body: "Opened a role: Developer Advocate",
      href: `/outreach/${ACME}`,
    });
    expect(`${notice.title} ${notice.body}`).not.toMatch(/[–—→!]|9000/);
  });

  it("adds nothing for the same job on a second day", async () => {
    db.add(
      "outreach_orgs",
      prospect({ id: ACME, name: "Acme", domain: "acme.dev" }),
    );
    db.add("devrel_jobs", job);
    await call();
    vi.setSystemTime(new Date(NOW.getTime() + DAY_MS));
    const again = await call();
    expect(await again.json()).toMatchObject({
      ok: true,
      hiring: 0,
      notices: 0,
    });
    expect(db.rows("agent_signals")).toHaveLength(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("queues at most per_day checks, oldest first", async () => {
    watchSetting({ enabled: true, per_day: 2, every_days: 7 });
    const never = prospect({ name: "Never checked" });
    const old = prospect({ name: "Checked 20 days ago" });
    const older = prospect({ name: "Checked 30 days ago" });
    db.add("outreach_orgs", never, old, older);
    db.add(
      "agent_events",
      {
        org_id: old.id,
        kind: "signal_check",
        status: "done",
        created_at: daysAgo(20),
      },
      {
        org_id: older.id,
        kind: "signal_check",
        status: "failed",
        created_at: daysAgo(30),
      },
    );
    expect(await (await call()).json()).toMatchObject({ queued: 2 });
    const queued = db
      .rows("agent_events")
      .filter((event) => event.status === "queued");
    expect(queued.map((event) => event.org_id).sort()).toEqual(
      [never.id, older.id].sort(),
    );
    for (const event of queued)
      expect(event).toMatchObject({
        kind: "signal_check",
        payload: {},
        created_by: "cron:signals",
      });
  });

  it("waits every_days days between two checks of one company", async () => {
    watchSetting({ enabled: true, per_day: 5, every_days: 7 });
    const recent = prospect({ name: "Checked 3 days ago" });
    const due = prospect({ name: "Checked 8 days ago" });
    db.add("outreach_orgs", recent, due);
    db.add(
      "agent_events",
      {
        org_id: recent.id,
        kind: "signal_check",
        status: "done",
        created_at: daysAgo(3),
      },
      {
        org_id: due.id,
        kind: "signal_check",
        status: "done",
        created_at: daysAgo(8),
      },
    );
    await call();
    const queued = db
      .rows("agent_events")
      .filter((event) => event.status === "queued");
    expect(queued.map((event) => event.org_id)).toEqual([due.id]);
  });

  it("checks an every-day company on each day's run, though the last check was written seconds after the job began", async () => {
    watchSetting({ enabled: true, per_day: 5, every_days: 1 });
    db.add("outreach_orgs", prospect({ name: "Daily" }));
    // Day one: the job's check lands a few seconds after 09:00 IST.
    vi.setSystemTime(new Date("2026-12-01T03:30:04Z"));
    expect(await (await call()).json()).toMatchObject({ queued: 1 });
    db.rows("agent_events")[0].status = "done";
    // Day two, 09:00 IST sharp: less than 24 hours on, but a new day.
    vi.setSystemTime(new Date("2026-12-02T03:30:00Z"));
    expect(await (await call()).json()).toMatchObject({ queued: 1 });
    expect(db.rows("agent_events")).toHaveLength(2);
  });

  it("gives no daily check to a watched company that is no prospect now", async () => {
    watchSetting({ enabled: true, per_day: 5, every_days: 7 });
    db.add(
      "outreach_orgs",
      prospect({ name: "Now a client", client_id: "c1" }),
      prospect({ name: "Now a lead", source: "inbound_call" }),
      prospect({ name: "Now a partner", kind: "partner" }),
    );
    expect(await (await call()).json()).toMatchObject({ queued: 0 });
  });

  it("never queues a check for a company with an event already queued or running", async () => {
    watchSetting({ enabled: true, per_day: 5, every_days: 7 });
    const busy = prospect({ name: "Busy" });
    const working = prospect({ name: "Working" });
    db.add("outreach_orgs", busy, working);
    db.add(
      "agent_events",
      {
        org_id: busy.id,
        kind: "prospect_kit",
        status: "queued",
        created_at: daysAgo(1),
      },
      {
        org_id: working.id,
        kind: "signal_check",
        status: "running",
        created_at: daysAgo(40),
      },
    );
    expect(await (await call()).json()).toMatchObject({ queued: 0 });
    expect(db.rows("agent_events")).toHaveLength(2);
  });

  it("still adds hiring signals and notices with the watch setting off, and queues nothing", async () => {
    watchSetting({ enabled: false, per_day: 5, every_days: 7 });
    db.add(
      "outreach_orgs",
      prospect({ id: ACME, name: "Acme", domain: "acme.dev" }),
    );
    db.add("devrel_jobs", job);
    expect(await (await call()).json()).toMatchObject({
      ok: true,
      ready: true,
      hiring: 1,
      notices: 1,
      queued: 0,
    });
    expect(db.rows("agent_events")).toEqual([]);
    // No setting stored at all reads as off too.
    db.reset();
    db.add("outreach_orgs", prospect({ name: "Fresh" }));
    expect(await (await call()).json()).toMatchObject({ queued: 0 });
  });

  it("tells of a strong signal the worker found, and not of a normal or dismissed one", async () => {
    db.add("outreach_orgs", prospect({ id: ACME, name: "Acme" }));
    db.add(
      "agent_signals",
      {
        org_id: ACME,
        kind: "funding",
        strength: "strong",
        summary: "Raised a $6M seed",
        dedupe_key: "a",
        notified_at: null,
        dismissed_at: null,
      },
      {
        org_id: ACME,
        kind: "other",
        strength: "normal",
        summary: "Spoke at a meetup",
        dedupe_key: "b",
        notified_at: null,
        dismissed_at: null,
      },
      {
        org_id: ACME,
        kind: "launch",
        strength: "strong",
        summary: "Launched v2",
        dedupe_key: "c",
        notified_at: null,
        dismissed_at: daysAgo(1),
      },
    );
    await call();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(vi.mocked(notify).mock.calls[0][2].title).toBe(
      "New signal for Acme",
    );
    expect(vi.mocked(notify).mock.calls[0][2].body).toBe("Raised a $6M seed");
  });
});
