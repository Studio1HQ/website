import { describe, expect, it } from "vitest";
import {
  hiringSignals,
  httpsUrl,
  parseSignalFilters,
  planNotices,
  signalKindLabel,
  signalsByDay,
  toAgentSignal,
  whyNowByCompany,
  type AgentSignal,
} from "@/lib/internal/gtm/signals";

const signal = (over: Partial<AgentSignal> = {}): AgentSignal => ({
  id: "s1",
  created_at: "2026-11-30T10:00:00Z",
  org_id: "o1",
  event_id: null,
  kind: "hiring",
  strength: "strong",
  summary: "Opened a role: Developer Advocate",
  source_url: null,
  dedupe_key: "job-1",
  seen_on: "2026-11-30",
  notified_at: null,
  dismissed_at: null,
  dismissed_by: null,
  ...over,
});

describe("a signal's link", () => {
  it("is a link only when it is https", () => {
    expect(httpsUrl("https://acme.dev/blog/launch?x=1")).toBe(
      "https://acme.dev/blog/launch?x=1",
    );
    for (const bad of [
      "http://acme.dev",
      "javascript:alert(1)",
      "data:text/html,hi",
      "ftp://acme.dev",
      "https://user:pass@acme.dev",
      "https://localhost",
      "acme.dev",
      "https://acme .dev",
      `https://acme.dev/${"a".repeat(1000)}`,
      "",
      null,
      7,
    ])
      expect(httpsUrl(bad)).toBeNull();
  });
});

describe("a row of agent_signals", () => {
  it("is plain text with a checked link", () => {
    expect(
      toAgentSignal({
        id: "s1",
        org_id: "o1",
        kind: "funding",
        strength: "strong",
        summary: "  Raised a $6M seed\n<b>led by</b> someone ",
        source_url: "javascript:alert(1)",
        dedupe_key: "https://news.example/a",
        created_at: "2026-11-30T10:00:00Z",
        seen_on: "2026-11-30",
      }),
    ).toMatchObject({
      kind: "funding",
      strength: "strong",
      // Kept as text: the page never renders it as HTML.
      summary: "Raised a $6M seed <b>led by</b> someone",
      source_url: null,
      dismissed_at: null,
    });
  });

  it("falls back for odd kinds and strengths, and drops a row without a summary", () => {
    expect(
      toAgentSignal({
        id: "s1",
        org_id: "o1",
        summary: "x",
        kind: "rumour",
        strength: "loud",
      }),
    ).toMatchObject({ kind: "other", strength: "normal" });
    expect(toAgentSignal({ id: "s1", org_id: "o1", summary: "  " })).toBeNull();
    expect(toAgentSignal({ org_id: "o1", summary: "x" })).toBeNull();
  });

  it("names each kind plainly", () => {
    expect(signalKindLabel("funding")).toBe("Funding");
    expect(signalKindLabel("hiring")).toBe("Hiring");
    expect(signalKindLabel("launch")).toBe("Launch");
    expect(signalKindLabel("github")).toBe("GitHub");
    expect(signalKindLabel("blog_quiet")).toBe("Blog gone quiet");
    expect(signalKindLabel("other")).toBe("Other");
  });
});

describe("hiring signals from the DevRel jobs board", () => {
  const companies = [
    { id: "acme", name: "Acme Cloud", domain: "acme.dev" },
    { id: "kestrel", name: "Kestrel", domain: null },
  ];
  const job = {
    id: "j1",
    title: "Developer Advocate",
    company: "Acme",
    website: "https://www.acme.dev/about",
    url: "https://jobs.example/acme/1",
    posted_on: "2026-11-20",
    live: true,
  };
  const TODAY = "2026-12-01";

  it("matches a job's website host to the company's domain", () => {
    expect(hiringSignals(companies, [job], TODAY)).toEqual([
      {
        org_id: "acme",
        kind: "hiring",
        strength: "strong",
        summary: "Opened a role: Developer Advocate",
        source_url: "https://jobs.example/acme/1",
        dedupe_key: "job-j1",
        seen_on: TODAY,
      },
    ]);
  });

  it("matches by name only when the job has no website, case and spaces ignored", () => {
    const byName = { ...job, website: null, company: "acme  CLOUD" };
    expect(
      hiringSignals(companies, [byName], TODAY).map((s) => s.org_id),
    ).toEqual(["acme"]);
    // With a website, a matching name is not enough.
    const other = { ...job, website: "https://other.dev", company: "Kestrel" };
    expect(hiringSignals(companies, [other], TODAY)).toEqual([]);
    expect(
      hiringSignals(
        companies,
        [{ ...job, website: null, company: "Kestrel" }],
        TODAY,
      ).map((s) => s.org_id),
    ).toEqual(["kestrel"]);
  });

  it("leaves out old, future and hidden jobs, and keeps an http link out", () => {
    expect(
      hiringSignals(companies, [{ ...job, posted_on: "2026-10-31" }], TODAY),
    ).toEqual([]);
    expect(
      hiringSignals(companies, [{ ...job, posted_on: "2026-11-01" }], TODAY),
    ).toHaveLength(1);
    expect(
      hiringSignals(companies, [{ ...job, posted_on: "2026-12-02" }], TODAY),
    ).toEqual([]);
    expect(hiringSignals(companies, [{ ...job, live: false }], TODAY)).toEqual(
      [],
    );
    expect(
      hiringSignals(
        companies,
        [{ ...job, url: "http://jobs.example/1" }],
        TODAY,
      )[0].source_url,
    ).toBeNull();
  });

  it("cuts a long title to the summary's 240 characters", () => {
    const long = hiringSignals(
      companies,
      [{ ...job, title: "Role ".repeat(100) }],
      TODAY,
    );
    expect(long[0].summary.length).toBeLessThanOrEqual(240);
    expect(long[0].summary.startsWith("Opened a role: Role")).toBe(true);
  });
});

describe("bell notices for strong signals", () => {
  const companies = new Map([
    ["o1", { name: "Acme", owner: "priya@studio1hq.com" }],
    ["o2", { name: "Kestrel", owner: null }],
  ]);

  it("tells once per company, names the newest, and skips the told and the dismissed", () => {
    const notices = planNotices(
      [
        signal({ id: "a", org_id: "o1", created_at: "2026-11-30T09:00:00Z" }),
        signal({
          id: "b",
          org_id: "o1",
          kind: "funding",
          summary: "Raised a $6M seed",
          created_at: "2026-11-30T11:00:00Z",
        }),
        signal({ id: "c", org_id: "o1", strength: "normal" }),
        signal({ id: "d", org_id: "o2", notified_at: "2026-11-29T10:00:00Z" }),
        signal({ id: "e", org_id: "o2", dismissed_at: "2026-11-30T10:00:00Z" }),
        signal({ id: "f", org_id: "gone" }),
      ],
      companies,
    );
    expect(notices).toEqual([
      {
        orgId: "o1",
        title: "2 new signals for Acme",
        body: "Raised a $6M seed, and 1 more",
        href: "/outreach/o1",
        signalIds: ["b", "a"],
        owner: "priya@studio1hq.com",
      },
    ]);
    for (const notice of notices)
      expect(`${notice.title} ${notice.body}`).not.toMatch(/[–—→!]/);
  });

  it("waits a day for a company already told today", () => {
    expect(
      planNotices([signal({ org_id: "o2" })], companies, new Set(["o2"])),
    ).toEqual([]);
    expect(planNotices([signal({ org_id: "o2" })], companies)[0].title).toBe(
      "New signal for Kestrel",
    );
  });
});

describe("signal lists", () => {
  it("takes each company's newest signal nobody dismissed as its why now", () => {
    const why = whyNowByCompany([
      signal({ id: "old", created_at: "2026-11-20T10:00:00Z" }),
      signal({ id: "new", created_at: "2026-11-30T10:00:00Z" }),
      signal({
        id: "gone",
        created_at: "2026-12-01T10:00:00Z",
        dismissed_at: "x",
      }),
      signal({ id: "other", org_id: "o2" }),
    ]);
    expect(why.get("o1")?.id).toBe("new");
    expect(why.get("o2")?.id).toBe("other");
    expect(whyNowByCompany([signal({ dismissed_at: "x" })]).size).toBe(0);
  });

  it("groups by the day found in IST, newest first", () => {
    const days = signalsByDay([
      signal({ id: "a", created_at: "2026-11-30T10:00:00Z" }),
      // 20:00 UTC on the 30th is the 1st in IST.
      signal({ id: "b", created_at: "2026-11-30T20:00:00Z" }),
      signal({ id: "c", created_at: "2026-11-29T10:00:00Z" }),
      signal({ id: "d", created_at: "2026-11-30T12:00:00Z" }),
    ]);
    expect(days.map((day) => [day.day, day.signals.map((s) => s.id)])).toEqual([
      ["2026-12-01", ["b"]],
      ["2026-11-30", ["d", "a"]],
      ["2026-11-29", ["c"]],
    ]);
  });

  it("reads the page's filters, anything unknown as any", () => {
    expect(
      parseSignalFilters({
        kind: "funding",
        strength: "strong",
        dismissed: "1",
      }),
    ).toEqual({
      kind: "funding",
      strength: "strong",
      dismissed: true,
    });
    expect(
      parseSignalFilters({
        kind: "rumour",
        strength: "loud",
        dismissed: "yes",
      }),
    ).toEqual({
      kind: "",
      strength: "",
      dismissed: false,
    });
  });
});
