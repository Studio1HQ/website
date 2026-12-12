import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The Monday job against the database in memory: the secret check, what it
// queues, and the runs that must queue nothing. A table named in `missing`
// answers the way PostgREST does before the migration has run.
const missing = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/supabase-server", async () => {
  const { fakeSupabase } = await import("@/lib/internal/team/test-db");
  const gone = (table: string) => ({
    ok: false as const,
    message: `404 {"code":"PGRST205","message":"Could not find the table 'public.${table}' in the schema cache"}`,
  });
  return {
    ...fakeSupabase,
    selectRows: async (table: string, query: URLSearchParams) =>
      missing.has(table) ? gone(table) : fakeSupabase.selectRows(table, query),
    insertRow: async (table: string, row: Record<string, unknown>) =>
      missing.has(table)
        ? { ...gone(table), duplicate: false }
        : fakeSupabase.insertRow(table, row),
  };
});

const { GET } = await import("@/app/api/cron/gtm-review/route");
const { db } = await import("@/lib/internal/team/test-db");
const { REVIEW_LIMITS } = await import("@/lib/internal/gtm/review");

const SECRET = "a-cron-secret-of-some-length";
const DAY = 24 * 60 * 60 * 1000;
const call = (authorization?: string) =>
  GET(
    new NextRequest("https://dashboard.studio1hq.com/api/cron/gtm-review", {
      headers: authorization ? { authorization } : {},
    }),
  );
const run = async () => {
  const response = await call(`Bearer ${SECRET}`);
  return { status: response.status, body: await response.json() };
};

let next = 0;
const id = () => `00000000-0000-4000-8000-${String(++next).padStart(12, "0")}`;

/** An open inbound lead that came in `days` ago and has nothing planned. */
function quietLead(name: string, days = 10) {
  const lead = {
    id: id(),
    name,
    stage: "lead",
    source: "inbound_email",
    follow_up_on: null,
    created_at: new Date(Date.now() - days * DAY).toISOString(),
  };
  db.add("outreach_orgs", lead);
  return lead;
}

type Post = {
  body: { title: string; sections: { title: string; lines: string[] }[] };
  status: string;
  kind: string;
};

describe("the pipeline review job", () => {
  beforeEach(() => {
    db.reset();
    missing.clear();
    vi.stubEnv("CRON_SECRET", SECRET);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("runs nothing without the right secret", async () => {
    quietLead("Acme");
    for (const header of [undefined, "Bearer wrong", `Bearer ${SECRET}x`]) {
      expect((await call(header)).status).toBe(404);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(404);
    expect(db.rows("agent_posts")).toHaveLength(0);
  });

  it("queues nothing, and says so, before the migration has run", async () => {
    quietLead("Acme");
    for (const table of ["agent_posts", "agent_drafts", "agent_files"])
      missing.add(table);
    const { status, body } = await run();
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, queued: false });
    expect(body.skipped).toMatch(/tables/);
    expect(db.rows("agent_posts")).toHaveLength(0);
  });

  it("queues nothing when there is nothing to say", async () => {
    // Busy: the agent has it queued. Won: not open. No drafts, no files.
    const busy = quietLead("Kestrel");
    db.add("agent_events", {
      org_id: busy.id,
      kind: "lead_created",
      status: "queued",
      waiting_items: [],
      next_items: [],
    });
    db.add("outreach_orgs", {
      id: id(),
      name: "Lumen",
      stage: "won",
      source: "inbound_call",
    });
    const { status, body } = await run();
    expect(status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      queued: false,
      skipped: "Nothing to say this week",
    });
    expect(db.rows("agent_posts")).toHaveLength(0);
  });

  it("queues one post a week, never a second the same Monday", async () => {
    const waiting = quietLead("Orbit CLI", 12);
    db.add("agent_events", {
      org_id: waiting.id,
      kind: "lead_created",
      status: "done",
      created_at: new Date(Date.now() - 8 * DAY).toISOString(),
      finished_at: new Date(Date.now() - 7 * DAY).toISOString(),
      waiting_items: ["Pilot price", "Start date"],
      next_items: [],
    });
    // The agent wrote the follow-up twice: one draft to approve, not two.
    db.add(
      "agent_drafts",
      {
        org_id: waiting.id,
        name: "draft-follow-up.md",
        status: "waiting",
        body: "Hi",
        created_at: new Date(Date.now() - 2 * DAY).toISOString(),
      },
      {
        org_id: waiting.id,
        name: "draft-follow-up.md",
        status: "waiting",
        body: "Hi, corrected",
        created_at: new Date(Date.now() - DAY).toISOString(),
      },
    );
    // A prospect kit from before this company moved to Inbound: its report
    // waits on a founder to approve the first message. Not the lead's wait.
    const moved = quietLead("Moved Co", 3);
    moved.follow_up_on = null;
    db.add("agent_events", {
      org_id: moved.id,
      kind: "prospect_kit",
      status: "done",
      created_at: new Date(Date.now() - 9 * DAY).toISOString(),
      finished_at: new Date(Date.now() - 9 * DAY).toISOString(),
      waiting_items: ["Approve the first message"],
      next_items: [],
    });
    db.add("agent_events", {
      org_id: moved.id,
      kind: "lead_created",
      status: "queued",
      waiting_items: [],
      next_items: [],
    });
    expect((await run()).body).toEqual({ ok: true, queued: true });
    expect((await run()).body).toMatchObject({
      ok: true,
      queued: false,
      skipped: "This week's review is already queued",
    });
    const posts = db.rows("agent_posts") as unknown as Post[];
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      kind: "pipeline_review",
      status: "queued",
      created_by: "cron:review",
    });
    const sections = Object.fromEntries(
      posts[0].body.sections.map((section) => [section.title, section.lines]),
    );
    expect(posts[0].body.title).toMatch(
      /^Pipeline review, \d{1,2} [A-Z][a-z]{2} \d{4}$/,
    );
    expect(sections["No next step"]).toEqual(["None."]);
    expect(sections["Waiting a while"]).toEqual([
      "Orbit CLI: 2 things waiting on a founder for 7 days",
    ]);
    expect(sections["Waiting on a founder"]).toEqual([
      "1 lead is waiting on a founder",
      "Orbit CLI, waiting 7 days",
    ]);
    expect(sections["Drafts and files to approve"]).toEqual([
      "1 draft to approve",
    ]);
  });

  it("keeps every section and line within the caps, with names only", async () => {
    for (let index = 0; index < 20; index += 1)
      quietLead(`Company ${String(index).padStart(2, "0")}`, 10 + index);
    quietLead(`A very long name ${"x".repeat(300)}`, 40);
    const { body } = await run();
    expect(body).toEqual({ ok: true, queued: true });
    const [post] = db.rows("agent_posts") as unknown as Post[];
    for (const section of post.body.sections) {
      expect(section.lines.length).toBeLessThanOrEqual(REVIEW_LIMITS.lines);
      for (const line of section.lines) {
        expect(line.length).toBeLessThanOrEqual(REVIEW_LIMITS.lineChars);
        expect(line).not.toMatch(/[–—→@$]/);
      }
    }
    const quiet = post.body.sections[0].lines;
    expect(quiet).toHaveLength(8);
    expect(quiet[7]).toBe("and 14 more");
    // The oldest first, the long name cut to fit.
    expect(quiet[0].length).toBeLessThan(160);
    expect(quiet[0]).toMatch(
      /^A very long name x+, at Lead: nothing planned, last activity 40 days ago$/,
    );
    expect(JSON.stringify(post.body).length).toBeLessThan(20_000);
  });
});
