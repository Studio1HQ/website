import { beforeEach, describe, expect, it, vi } from "vitest";
import { OWNER_ROLES } from "@/lib/internal/roles";
import type { Staff } from "@/lib/internal/session";

// The Overview's reads with the database in memory: each block only for
// the people with its area, and a block whose GTM table isn't there yet
// says so without breaking the others. A table named in `missing` answers
// the way PostgREST does before the migration has run.
const missing = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/supabase-server", async () => {
  const { fakeSupabase } = await import("@/lib/internal/team/test-db");
  const gone = (table: string) => ({
    ok: false as const,
    message: `404 {"code":"PGRST205","message":"Could not find the table 'public.${table}'"}`,
  });
  return {
    ...fakeSupabase,
    selectRows: async (table: string, query: URLSearchParams) =>
      missing.has(table) ? gone(table) : fakeSupabase.selectRows(table, query),
  };
});
vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
  revalidateTag: vi.fn(),
}));

const { db } = await import("@/lib/internal/team/test-db");
const {
  countAgentRuns,
  countNewLeads,
  followUpsDue,
  isProspect,
  leadsWaiting,
  loadGtmOverview,
  orderSignals,
} = await import("@/lib/internal/gtm/overview");

// Thursday 10 Dec 2026, 10:00 IST: the week began on Monday 7 Dec.
const NOW = new Date("2026-12-10T04:30:00Z");
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

const LEAD = "11111111-1111-4111-8111-111111111111";
const PROSPECT = "22222222-2222-4222-8222-222222222222";
const CLIENT = "33333333-3333-4333-8333-333333333333";

function staff(fields: Partial<Staff>): Staff {
  return {
    email: "priya@studio1hq.com",
    name: "",
    roles: [],
    role: null,
    blog: null,
    community: null,
    clients: null,
    clientScope: null,
    status: "active",
    person: null,
    interns: [],
    localPreview: false,
    ...fields,
  } as Staff;
}

const FOUNDER = staff({
  email: "arindam@studio1hq.com",
  status: "owner",
  roles: [...OWNER_ROLES],
});
const INBOUND = staff({ roles: ["inbound_manager"] });
const OUTREACH = staff({ roles: ["outreach_manager"] });

function seed() {
  db.add(
    "outreach_orgs",
    {
      id: LEAD,
      name: "Acme Cloud",
      source: "inbound_call",
      stage: "proposal",
      kind: "client",
      created_at: daysAgo(1),
      follow_up_on: "2026-12-11",
      client_id: null,
    },
    {
      id: PROSPECT,
      name: "Orbit CLI",
      source: "outbound",
      stage: "lead",
      kind: "client",
      client_id: null,
      created_at: daysAgo(30),
    },
    {
      id: CLIENT,
      name: "Nebula",
      source: "referral",
      stage: "won",
      kind: "client",
      client_id: "c1",
      created_at: daysAgo(90),
    },
  );
  db.add(
    "agent_events",
    {
      org_id: LEAD,
      kind: "lead_created",
      status: "done",
      created_at: daysAgo(5),
      finished_at: daysAgo(5),
      waiting_items: [],
      next_items: [],
    },
    // "Proposal sent" failed once and was tried again: still one proposal.
    {
      org_id: LEAD,
      kind: "proposal_sent",
      status: "failed",
      created_at: daysAgo(3),
      finished_at: daysAgo(3),
      waiting_items: [],
      next_items: [],
    },
    {
      org_id: LEAD,
      kind: "proposal_sent",
      status: "done",
      created_at: daysAgo(3),
      finished_at: daysAgo(3),
      waiting_items: ["Pilot price"],
      next_items: [],
    },
    {
      org_id: PROSPECT,
      kind: "prospect_kit",
      status: "running",
      created_at: daysAgo(0),
      waiting_items: [],
      next_items: [],
    },
    {
      org_id: CLIENT,
      kind: "lead_created",
      status: "failed",
      created_at: daysAgo(1),
      waiting_items: [],
      next_items: [],
    },
  );
  db.add(
    "agent_signals",
    {
      org_id: PROSPECT,
      kind: "hiring",
      strength: "normal",
      summary: "Opened a role: Developer Advocate",
      source_url: "https://jobs.example/1",
      created_at: daysAgo(1),
      dismissed_at: null,
    },
    {
      org_id: PROSPECT,
      kind: "funding",
      strength: "strong",
      summary: "Raised a seed round",
      source_url: "http://not-https.example",
      created_at: daysAgo(2),
      dismissed_at: null,
    },
    {
      org_id: PROSPECT,
      kind: "launch",
      strength: "strong",
      summary: "Put away",
      created_at: daysAgo(1),
      dismissed_at: daysAgo(0),
    },
    {
      org_id: PROSPECT,
      kind: "github",
      strength: "strong",
      summary: "Too old",
      created_at: daysAgo(9),
      dismissed_at: null,
    },
  );
  // The agent wrote the follow-up again: only the newer one waits.
  db.add(
    "agent_drafts",
    {
      org_id: LEAD,
      name: "draft-follow-up.md",
      status: "waiting",
      body: "Hi",
      created_at: daysAgo(2),
    },
    {
      org_id: LEAD,
      name: "draft-follow-up.md",
      status: "waiting",
      body: "Hi again",
      created_at: daysAgo(1),
    },
  );
}

beforeEach(() => {
  db.reset();
  missing.clear();
});

describe("the Overview's blocks", () => {
  it("gives the founders every block", async () => {
    seed();
    const view = await loadGtmOverview(FOUNDER, NOW);
    expect(view.leads?.week).toEqual({
      ok: true,
      value: { newLeads: { call: 1, mail: 0 }, proposals: 1, won: 0, lost: 0 },
    });
    expect(
      view.leads?.waiting.map((lead) => [lead.name, lead.first, lead.days]),
    ).toEqual([["Acme Cloud", "Pilot price", 3]]);
    expect(view.leads?.followUps).toEqual([
      { id: LEAD, name: "Acme Cloud", day: "2026-12-11" },
    ]);
    expect(view.approvals).toEqual({ drafts: 1, files: 0, missing: false });
    // Leads' and prospects' runs, never a client's.
    expect(view.leads?.agent).toEqual({ running: 1, queued: 0, failed: 1 });
    expect(view.signals).toMatchObject({ ok: true });
    if (!view.signals?.ok) return;
    expect(
      view.signals.value.map((signal) => [
        signal.kind,
        signal.strong,
        signal.source_url,
      ]),
    ).toEqual([
      ["funding", true, null],
      ["hiring", false, "https://jobs.example/1"],
    ]);
    expect(view.leads?.review?.toApprove).toEqual({ drafts: 1, files: 0 });
  });

  it("shows someone with Inbound only the lead blocks, with no approvals", async () => {
    seed();
    const view = await loadGtmOverview(INBOUND, NOW);
    expect(view.leads).not.toBeNull();
    expect(view.signals).toBeNull();
    expect(view.approvals).toBeNull();
    expect(view.leads?.review?.toApprove).toEqual({
      drafts: null,
      files: null,
    });
    // The agent line counts the leads' runs only.
    expect(view.leads?.agent).toEqual({ running: 0, queued: 0, failed: 1 });
  });

  it("shows someone with Outreach only the signals and the prospects' runs", async () => {
    seed();
    const view = await loadGtmOverview(OUTREACH, NOW);
    expect(view.leads).toBeNull();
    expect(view.approvals).toBeNull();
    expect(view.signals).toMatchObject({ ok: true });
    expect(view.agentProspects).toEqual({ running: 1, queued: 0, failed: 0 });
  });

  it("says to run the migration in the GTM blocks and keeps the rest", async () => {
    seed();
    for (const table of [
      "agent_drafts",
      "agent_signals",
      "agent_posts",
      "agent_files",
    ])
      missing.add(table);
    const view = await loadGtmOverview(FOUNDER, NOW);
    expect(view.signals).toMatchObject({
      ok: false,
      missing: true,
      message: expect.stringMatching(/20261201100000_agent_gtm/),
    });
    expect(view.approvals).toMatchObject({ drafts: null, missing: true });
    expect(view.leads?.lastPost).toBeNull();
    expect(view.leads?.week.ok).toBe(true);
    expect(view.leads?.waiting).toHaveLength(1);
  });
});

describe("the Overview's rules", () => {
  it("knows a prospect from a lead and a client", () => {
    expect(
      isProspect({ source: "outbound", kind: "client", client_id: null }),
    ).toBe(true);
    expect(
      isProspect({ source: "inbound_email", kind: "client", client_id: null }),
    ).toBe(false);
    expect(
      isProspect({ source: "outbound", kind: "client", client_id: "c1" }),
    ).toBe(false);
    expect(
      isProspect({ source: "outbound", kind: "influencer", client_id: null }),
    ).toBe(false);
  });

  it("counts new leads and the agent's runs by area", () => {
    expect(
      countNewLeads([
        { source: "inbound_call" },
        { source: "inbound_email" },
        { source: "outbound" },
      ]),
    ).toEqual({
      call: 1,
      mail: 1,
    });
    const orgs = new Map([
      ["l", { source: "inbound_call", kind: "client", client_id: null }],
      ["p", { source: "outbound", kind: "client", client_id: null }],
    ]);
    const events = [
      { org_id: "l", status: "queued", kind: "ask" },
      { org_id: "p", status: "failed", kind: "prospect_kit" },
      { org_id: "gone", status: "running", kind: "ask" },
      // A company that moved keeps the other side's runs out of its count.
      { org_id: "l", status: "running", kind: "prospect_kit" },
      { org_id: "p", status: "queued", kind: "lead_created" },
    ];
    expect(
      countAgentRuns(events, orgs, { leads: true, prospects: false }),
    ).toEqual({ running: 0, queued: 1, failed: 0 });
    expect(
      countAgentRuns(events, orgs, { leads: false, prospects: true }),
    ).toEqual({ running: 0, queued: 0, failed: 1 });
    expect(
      countAgentRuns(events, orgs, { leads: true, prospects: true }),
    ).toEqual({ running: 0, queued: 1, failed: 1 });
  });

  it("lists follow-ups due by Sunday, and orders signals strong first", () => {
    const lead = (
      name: string,
      stage: string,
      follow_up_on: string | null,
    ) => ({
      id: name,
      name,
      stage,
      follow_up_on,
      created_at: daysAgo(5),
      events: [],
    });
    expect(
      followUpsDue(
        [
          lead("Late", "proposal", "2026-12-01"),
          lead("Sun", "proposal", "2026-12-13"),
          lead("Next", "proposal", "2026-12-14"),
          lead("Lead", "lead", "2026-12-08"),
        ],
        NOW,
      ).map((item) => item.name),
    ).toEqual(["Late", "Sun"]);
    expect(leadsWaiting([lead("Quiet", "lead", null)], NOW)).toEqual([]);
    expect(
      orderSignals([
        { id: "a", strong: false, created_at: "2026-12-06" },
        { id: "b", strong: true, created_at: "2026-12-01" },
        { id: "c", strong: true, created_at: "2026-12-05" },
      ]).map((signal) => signal.id),
    ).toEqual(["c", "b", "a"]);
  });
});
