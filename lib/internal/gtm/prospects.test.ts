import { beforeEach, describe, expect, it, vi } from "vitest";

// The GTM writes with the database in memory. `missing` stands in for the
// migration not having run: those tables (and the watch column) answer
// the way PostgREST does when they aren't there.
const missing = new Set<string>();
// Someone else putting a company on the watch list at the same moment.
const race = { add: false };
vi.mock("@/lib/supabase-server", async () => {
  const { fakeSupabase } = await import("@/lib/internal/team/test-db");
  const gone = (what: string) => ({
    ok: false as const,
    duplicate: false,
    message: `404 {"code":"PGRST205","message":"Could not find the table 'public.${what}'"}`,
  });
  const noWatch = {
    ok: false as const,
    message:
      '400 {"code":"42703","message":"column outreach_orgs.watch does not exist"}',
  };
  const usesWatch = (query: URLSearchParams, patch?: Record<string, unknown>) =>
    missing.has("watch") &&
    ((query.get("select") ?? "").split(",").includes("watch") ||
      query.has("watch") ||
      Boolean(patch && "watch" in patch));
  return {
    ...fakeSupabase,
    async selectRows(table: string, query: URLSearchParams) {
      if (missing.has(table)) return gone(table);
      if (table === "outreach_orgs" && usesWatch(query)) return noWatch;
      return fakeSupabase.selectRows(table, query);
    },
    async updateRows(
      table: string,
      query: URLSearchParams,
      patch: Record<string, unknown>,
    ) {
      if (missing.has(table)) return gone(table);
      if (table === "outreach_orgs" && usesWatch(query, patch)) return noWatch;
      const result = await fakeSupabase.updateRows(table, query, patch);
      if (race.add && table === "outreach_orgs" && patch.watch === true) {
        race.add = false;
        const { db } = await import("@/lib/internal/team/test-db");
        db.add("outreach_orgs", {
          name: "Racer",
          kind: "client",
          source: "outbound",
          stage: "lead",
          watch: true,
        });
      }
      return result;
    },
    async insertRow(table: string, row: Record<string, unknown>) {
      // Before the migration, agent_events' kind check refuses the new kinds.
      if (
        missing.has("kinds") &&
        table === "agent_events" &&
        ["prospect_kit", "signal_check"].includes(String(row.kind))
      )
        return {
          ok: false as const,
          duplicate: false,
          message:
            '400 {"code":"23514","message":"violates check constraint \\"agent_events_kind_check\\""}',
        };
      return fakeSupabase.insertRow(table, row);
    },
  };
});
vi.mock("@/lib/internal/team/audit", () => ({ audit: vi.fn(async () => {}) }));

const { db } = await import("@/lib/internal/team/test-db");
const {
  dismissSignal,
  loadProspectMarks,
  loadProspectPanel,
  loadSignals,
  queueProspectEvent,
  setWatch,
} = await import("@/lib/internal/gtm/prospects");
const { audit } = await import("@/lib/internal/team/audit");
const { GTM_MIGRATION_HINT } = await import("@/lib/internal/inbound/schema");

const ORG = "11111111-1111-4111-8111-111111111111";
const FOUNDER = { email: "arindam@studio1hq.com" };
const TEAM = { email: "priya@studio1hq.com" };

beforeEach(() => {
  db.reset();
  missing.clear();
  race.add = false;
  vi.mocked(audit).mockClear();
  db.add("outreach_orgs", {
    id: ORG,
    name: "Acme",
    kind: "client",
    source: "outbound",
    stage: "contacted",
    client_id: null,
    owner: TEAM.email,
    domain: "acme.dev",
    est_value: 9000,
    notes: "Private notes",
    watch: false,
  });
});

describe("watching a prospect", () => {
  it("puts it on the list, takes it off, and audits both", async () => {
    expect(await setWatch(ORG, true, TEAM)).toMatchObject({
      ok: true,
      message: "Watching Acme",
    });
    expect(db.rows("outreach_orgs")[0].watch).toBe(true);
    expect(await setWatch(ORG, false, TEAM)).toMatchObject({ ok: true });
    expect(db.rows("outreach_orgs")[0].watch).toBe(false);
    expect(vi.mocked(audit).mock.calls.map(([entry]) => entry.action)).toEqual([
      "watched",
      "unwatched",
    ]);
    expect(vi.mocked(audit).mock.calls[0][0]).toMatchObject({
      area: "inbound",
      subject: ORG,
    });
  });

  it("refuses the 101st in the contract's words", async () => {
    for (let n = 0; n < 100; n += 1)
      db.add("outreach_orgs", {
        name: `Watched ${n}`,
        kind: "client",
        source: "outbound",
        stage: "lead",
        watch: true,
      });
    const result = await setWatch(ORG, true, TEAM);
    expect(result).toEqual({
      ok: false,
      message:
        "100 companies are already on the watch list. Take one off first.",
    });
    expect(db.rows("outreach_orgs")[0].watch).toBe(false);
  });

  it("gives no place on the list to a watched company that is no prospect now", async () => {
    // Watched once, then a client, a lead and a partner: none of them count.
    for (let n = 0; n < 100; n += 1)
      db.add("outreach_orgs", {
        name: `Was watched ${n}`,
        kind: n % 3 === 0 ? "partner" : "client",
        source: n % 3 === 1 ? "inbound_call" : "outbound",
        client_id: n % 3 === 2 ? "c1" : null,
        stage: "lead",
        watch: true,
      });
    const { watchedCount } = await import("@/lib/internal/gtm/prospects");
    expect(await watchedCount()).toBe(0);
    expect(await setWatch(ORG, true, TEAM)).toMatchObject({ ok: true });
    expect(await watchedCount()).toBe(1);
  });

  it("takes its own mark back when someone else filled the last place at the same moment", async () => {
    for (let n = 0; n < 99; n += 1)
      db.add("outreach_orgs", {
        name: `Watched ${n}`,
        kind: "client",
        source: "outbound",
        stage: "lead",
        watch: true,
      });
    race.add = true;
    expect(await setWatch(ORG, true, TEAM)).toEqual({
      ok: false,
      message:
        "100 companies are already on the watch list. Take one off first.",
    });
    expect(db.rows("outreach_orgs")[0].watch).toBe(false);
    expect(audit).not.toHaveBeenCalled();
  });

  it("refuses a company that isn't a prospect, but always lets one off", async () => {
    db.rows("outreach_orgs")[0].kind = "partner";
    expect((await setWatch(ORG, true, TEAM)).ok).toBe(false);
    db.rows("outreach_orgs")[0].watch = true;
    expect(await setWatch(ORG, false, TEAM)).toMatchObject({ ok: true });
  });

  it("says to run the migration before the column is there", async () => {
    missing.add("watch");
    expect(await setWatch(ORG, true, TEAM)).toEqual({
      ok: false,
      message: GTM_MIGRATION_HINT,
    });
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("making a prospect kit", () => {
  it("queues it with the focus, who asked and the main contact's name and role only", async () => {
    db.add(
      "outreach_contacts",
      {
        org_id: ORG,
        name: "Sam",
        title: "CEO",
        email: "sam@acme.dev",
        is_primary: true,
        do_not_contact: true,
        created_at: "2026-11-01T00:00:00Z",
      },
      {
        org_id: ORG,
        name: "Priya Rao",
        title: "Head of DevRel",
        email: "priya@acme.dev",
        is_primary: false,
        do_not_contact: false,
        created_at: "2026-11-02T00:00:00Z",
      },
    );
    const result = await queueProspectEvent(
      ORG,
      "prospect_kit",
      { ask: "  Lead with their docs  " },
      TEAM,
      false,
    );
    expect(result).toMatchObject({ ok: true });
    const [queued] = db.rows("agent_events");
    expect(queued).toMatchObject({
      org_id: ORG,
      kind: "prospect_kit",
      status: "queued",
      created_by: TEAM.email,
      payload: {
        ask: "Lead with their docs",
        asker: "team",
        contact_name: "Priya Rao",
        contact_role: "Head of DevRel",
      },
    });
    // Never an email, a deal value or notes.
    expect(JSON.stringify(queued.payload)).not.toMatch(/@|9000|Private/);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "inbound",
        action: "queued",
        subject: ORG,
      }),
    );
  });

  it("stamps a founder as the founder, whatever the form says", async () => {
    await queueProspectEvent(
      ORG,
      "prospect_kit",
      { ask: "", asker: "team" } as never,
      FOUNDER,
      true,
    );
    expect(db.rows("agent_events")[0].payload).toEqual({ asker: "founder" });
  });

  it("refuses a focus over 2,000 characters, and a key pasted in", async () => {
    expect(
      (
        await queueProspectEvent(
          ORG,
          "prospect_kit",
          { ask: "a".repeat(2001) },
          TEAM,
          false,
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await queueProspectEvent(
          ORG,
          "prospect_kit",
          { ask: "their admin password: made-up-123" },
          TEAM,
          false,
        )
      ).ok,
    ).toBe(false);
    expect(db.rows("agent_events")).toEqual([]);
  });

  it("refuses plainly while something is queued or running for the company", async () => {
    db.add("agent_events", {
      org_id: ORG,
      kind: "signal_check",
      status: "running",
    });
    const result = await queueProspectEvent(
      ORG,
      "prospect_kit",
      {},
      TEAM,
      false,
    );
    expect(result).toEqual({
      ok: false,
      message:
        "The agent already has something queued or running for this company. Try again when it's done.",
    });
    expect(db.rows("agent_events")).toHaveLength(1);
  });

  it("refuses a lead, a client and a late stage", async () => {
    for (const change of [
      { source: "inbound_call" },
      { client_id: "c1" },
      { stage: "proposal" },
    ]) {
      Object.assign(db.rows("outreach_orgs")[0], {
        source: "outbound",
        client_id: null,
        stage: "contacted",
        ...change,
      });
      expect(
        (await queueProspectEvent(ORG, "prospect_kit", {}, TEAM, false)).ok,
      ).toBe(false);
    }
    expect(db.rows("agent_events")).toEqual([]);
  });

  it("says to run the migration when the table refuses the new kind", async () => {
    missing.add("kinds");
    expect(
      await queueProspectEvent(ORG, "prospect_kit", {}, TEAM, false),
    ).toEqual({
      ok: false,
      message: GTM_MIGRATION_HINT,
    });
  });
});

describe("checking for signals now", () => {
  const now = new Date("2026-12-01T12:00:00+05:30");

  it("needs the company watched", async () => {
    expect(
      await queueProspectEvent(ORG, "signal_check", {}, TEAM, false, now),
    ).toEqual({
      ok: false,
      message: "Watch this company first.",
    });
  });

  it("queues an empty check, at most 2 a day counting the daily job's", async () => {
    db.rows("outreach_orgs")[0].watch = true;
    db.add("agent_events", {
      org_id: ORG,
      kind: "signal_check",
      status: "done",
      created_by: "cron:signals",
      created_at: "2026-12-01T01:00:00Z",
    });
    const first = await queueProspectEvent(
      ORG,
      "signal_check",
      {},
      TEAM,
      true,
      now,
    );
    expect(first).toMatchObject({ ok: true });
    const mine = db.rows("agent_events")[1];
    expect(mine).toMatchObject({
      kind: "signal_check",
      payload: {},
      created_by: TEAM.email,
    });
    mine.status = "done";
    mine.created_at = "2026-12-01T05:00:00Z";
    expect(
      await queueProspectEvent(ORG, "signal_check", {}, TEAM, true, now),
    ).toEqual({
      ok: false,
      message:
        "This company was already checked 2 times today. Try again tomorrow.",
    });
  });

  it("says to run the migration before the watch column is there", async () => {
    missing.add("watch");
    expect(
      await queueProspectEvent(ORG, "signal_check", {}, TEAM, false, now),
    ).toEqual({
      ok: false,
      message: GTM_MIGRATION_HINT,
    });
  });
});

describe("dismissing a signal", () => {
  const SIGNAL = "22222222-2222-4222-8222-222222222222";
  beforeEach(() => {
    db.add("agent_signals", {
      id: SIGNAL,
      org_id: ORG,
      kind: "hiring",
      strength: "strong",
      summary: "Opened a role: Developer Advocate",
      dedupe_key: "job-1",
      dismissed_at: null,
      dismissed_by: null,
    });
  });

  it("puts it away once, records who, and audits", async () => {
    expect(await dismissSignal(SIGNAL, TEAM)).toMatchObject({
      ok: true,
      message: "Dismissed",
    });
    expect(db.rows("agent_signals")[0]).toMatchObject({
      dismissed_by: TEAM.email,
    });
    expect(db.rows("agent_signals")[0].dismissed_at).toBeTruthy();
    expect(await dismissSignal(SIGNAL, FOUNDER)).toMatchObject({
      ok: true,
      message: "It was already dismissed",
    });
    expect(db.rows("agent_signals")[0].dismissed_by).toBe(TEAM.email);
    expect(audit).toHaveBeenCalledTimes(1);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "inbound",
        action: "dismissed signal",
        subject: ORG,
      }),
    );
  });

  it("says to run the migration before the table is there", async () => {
    missing.add("agent_signals");
    expect(await dismissSignal(SIGNAL, TEAM)).toEqual({
      ok: false,
      message: GTM_MIGRATION_HINT,
    });
  });
});

describe("reading before the migration", () => {
  it("fails soft, part by part", async () => {
    missing.add("agent_fit");
    missing.add("agent_signals");
    const panel = await loadProspectPanel(ORG, false);
    expect(panel.fit).toMatchObject({
      ok: false,
      missing: true,
      message: GTM_MIGRATION_HINT,
    });
    expect(panel.signals).toMatchObject({ ok: false, missing: true });
    expect(panel.events).toEqual({ ok: true, value: [] });
    expect(panel.files).toEqual({ ok: true, value: [] });
    const marks = await loadProspectMarks();
    expect(marks.ready).toEqual({ fit: false, signals: false });
    expect(marks.fits.size + marks.whyNow.size).toBe(0);
    expect(
      await loadSignals({ kind: "", strength: "", dismissed: false }),
    ).toMatchObject({
      ok: false,
      missing: true,
    });
  });

  it("lists only the files its own prospect runs made", async () => {
    const KIT = "33333333-3333-4333-8333-333333333333";
    const LEAD_RUN = "44444444-4444-4444-8444-444444444444";
    db.add(
      "agent_events",
      { id: KIT, org_id: ORG, kind: "prospect_kit", status: "done" },
      { id: LEAD_RUN, org_id: ORG, kind: "proposal_sent", status: "done" },
    );
    db.add(
      "agent_files",
      { org_id: ORG, event_id: KIT, name: "one-pager.pdf", kind: "one_pager" },
      {
        org_id: ORG,
        event_id: LEAD_RUN,
        name: "proposal.pdf",
        kind: "proposal",
      },
      { org_id: ORG, event_id: null, name: "brief.md", kind: "brief" },
    );
    const panel = await loadProspectPanel(ORG, true);
    expect(
      panel.files.ok && panel.files.value.map((file) => file.name),
    ).toEqual(["one-pager.pdf"]);
  });

  it("keeps lead events off a prospect's panel", async () => {
    db.add(
      "agent_events",
      { org_id: ORG, kind: "lead_created", status: "done" },
      { org_id: ORG, kind: "prospect_kit", status: "done" },
    );
    const panel = await loadProspectPanel(ORG, true);
    expect(
      panel.events.ok && panel.events.value.map((event) => event.kind),
    ).toEqual(["prospect_kit"]);
  });
});
