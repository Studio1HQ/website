import { describe, expect, it } from "vitest";
import {
  closedLeads,
  draftDecisions,
  leadsBySource,
  monthWindow,
  pickReportMonth,
  proposalsSent,
  reportMonths,
  researchMedian,
  signalsByKind,
  spendSummary,
  stagesReached,
  whyItClosed,
} from "@/lib/internal/gtm/reports";

describe("the reports' months", () => {
  it("offers this month and the eleven before, newest first", () => {
    const months = reportMonths("2026-12-01");
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({ key: "2026-12", label: "December 2026" });
    expect(months[11]).toEqual({ key: "2026-01", label: "January 2026" });
  });

  it("takes only a month from the list, else this month", () => {
    expect(pickReportMonth("2026-03", "2026-12-01")).toBe("2026-03");
    expect(pickReportMonth("2025-12", "2026-12-01")).toBe("2026-12");
    expect(pickReportMonth("2027-01", "2026-12-01")).toBe("2026-12");
    expect(pickReportMonth("nope", "2026-12-01")).toBe("2026-12");
    expect(pickReportMonth(undefined, "2026-12-01")).toBe("2026-12");
  });

  it("bounds a month at midnight IST", () => {
    expect(monthWindow("2026-11")).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      since: "2026-10-31T18:30:00.000Z",
      until: "2026-11-30T18:30:00.000Z",
    });
    expect(monthWindow("2026-12").until).toBe("2026-12-31T18:30:00.000Z");
  });
});

describe("the month's leads", () => {
  it("counts them by how they came and by how far they got", () => {
    expect(
      leadsBySource([
        { source: "inbound_call" },
        { source: "inbound_email" },
        { source: "inbound_call" },
      ]),
    ).toEqual({
      call: 2,
      mail: 1,
      total: 3,
    });
    const stages = stagesReached(["lead", "proposal", "won", "lost"]);
    expect(stages.find((row) => row.stage === "proposal")).toEqual({
      stage: "proposal",
      inStage: 1,
      reached: 2,
    });
    expect(stages.find((row) => row.stage === "lost")).toEqual({
      stage: "lost",
      inStage: 1,
      reached: null,
    });
  });

  it("takes the middle time to a first finished research", () => {
    const leads = [
      { id: "a", created_at: "2026-11-01T00:00:00Z" },
      { id: "b", created_at: "2026-11-02T00:00:00Z" },
      { id: "c", created_at: "2026-11-03T00:00:00Z" },
    ];
    const research = [
      { org_id: "a", finished_at: "2026-11-01T01:00:00Z" },
      { org_id: "a", finished_at: "2026-11-05T00:00:00Z" },
      { org_id: "b", finished_at: "2026-11-02T03:00:00Z" },
      { org_id: "c", finished_at: null },
    ];
    expect(researchMedian(leads, research)).toEqual({
      medianMs: 2 * 3_600_000,
      timed: 2,
    });
    expect(researchMedian(leads, [])).toEqual({ medianMs: null, timed: 0 });
  });
});

describe("why it closed", () => {
  it("reads the section under its heading, in its usual shapes", () => {
    expect(
      whyItClosed(
        "Why it closed\n- They chose to hire a writer.\n- Budget moved to Q2.\n\nDone:\n- Notes saved",
      ),
    ).toEqual(["They chose to hire a writer.", "Budget moved to Q2."]);
    expect(
      whyItClosed(
        "## Why it closed\n\nThe pilot went well and they signed.\n\n## Next\nKick-off call",
      ),
    ).toEqual(["The pilot went well and they signed."]);
    expect(
      whyItClosed("**Why it closed**\n1. Price\n2. Timing\n**Done**"),
    ).toEqual(["Price", "Timing"]);
    expect(whyItClosed("Why it closed: Not known")).toEqual(["Not known"]);
  });

  it("keeps at most four plain lines, and none without the section", () => {
    const long = `Why it closed\n${["a", "b", "c", "d", "e"].join("\n")}`;
    expect(whyItClosed(long)).toEqual(["a", "b", "c", "d"]);
    expect(whyItClosed("Report\nThey said no.")).toEqual([]);
    expect(whyItClosed("")).toEqual([]);
    expect(whyItClosed(`Why it closed\n${"x".repeat(500)}`)[0]).toHaveLength(
      300,
    );
    expect(whyItClosed("Why it closed\n<b>Price</b> `too` **high**")).toEqual([
      "<b>Price</b> too high",
    ]);
  });

  it("pairs each closed lead with its run's report and the reason typed", () => {
    const closed = closedLeads(
      [
        {
          id: "a",
          name: "Acme",
          stage: "won",
          closed_on: "2026-11-10",
          lost_reason: "",
        },
        {
          id: "b",
          name: "Bolt",
          stage: "lost",
          closed_on: "2026-11-20",
          lost_reason: "",
        },
        { id: "c", name: "Open", stage: "proposal", closed_on: null },
      ],
      [
        {
          org_id: "a",
          kind: "won",
          status: "done",
          created_at: "2026-11-10T10:00:00Z",
          report: "Why it closed\nGood fit.",
        },
        {
          org_id: "b",
          kind: "lost",
          status: "failed",
          created_at: "2026-11-21T10:00:00Z",
          report: null,
          payload: { reason: "Went quiet" },
        },
        {
          org_id: "b",
          kind: "lost",
          status: "done",
          created_at: "2026-11-20T10:00:00Z",
          report: "Why it closed\nNot known",
          payload: { reason: "Went quiet" },
        },
        // Another lead's report never shows up here.
        {
          org_id: "c",
          kind: "won",
          status: "done",
          created_at: "2026-11-01T10:00:00Z",
          report: "Why it closed\nNo",
        },
      ],
    );
    expect(closed).toEqual([
      {
        id: "b",
        name: "Bolt",
        outcome: "lost",
        closedOn: "2026-11-20",
        why: ["Not known"],
        reason: "Went quiet",
      },
      {
        id: "a",
        name: "Acme",
        outcome: "won",
        closedOn: "2026-11-10",
        why: ["Good fit."],
        reason: "",
      },
    ]);
  });
});

describe("the month's spend", () => {
  it("splits it by leads and prospects, with the average lead and the costliest", () => {
    const companies = new Map([
      ["a", { name: "Acme", lead: true }],
      ["b", { name: "Bolt", lead: true }],
      ["p", { name: "Orbit", lead: false }],
    ]);
    const summary = spendSummary(
      [
        { org_id: "a", usd: 1.5 },
        { org_id: "a", usd: "0.5" },
        { org_id: "b", usd: 1 },
        { org_id: "b", usd: null },
        { org_id: "p", usd: 0.25 },
        // The sorter's own calls: in the total only.
        { org_id: null, usd: 0.1 },
        // A client, or a company gone: in the total only.
        { org_id: "x", usd: 2 },
      ],
      companies,
      true,
    );
    expect(summary).toEqual({
      totalUsd: 5.35,
      leadsUsd: 3,
      prospectsUsd: 0.25,
      leadsWithSpend: 2,
      perLeadUsd: 1.5,
      top: [
        { id: "a", name: "Acme", usd: 2 },
        { id: "b", name: "Bolt", usd: 1 },
      ],
      partial: true,
    });
    expect(spendSummary([], new Map())).toMatchObject({
      totalUsd: null,
      leadsUsd: null,
      perLeadUsd: null,
      top: [],
    });
  });
});

describe("the prospects' numbers", () => {
  it("counts signals by kind in a fixed order, and decided drafts", () => {
    expect(
      signalsByKind([
        { kind: "hiring" },
        { kind: "hiring" },
        { kind: "funding" },
        { kind: "weird" },
      ]),
    ).toEqual([
      { kind: "funding", label: "Funding", count: 1 },
      { kind: "hiring", label: "Hiring", count: 2 },
      { kind: "launch", label: "Launch", count: 0 },
      { kind: "github", label: "GitHub", count: 0 },
      { kind: "blog_quiet", label: "Blog gone quiet", count: 0 },
      { kind: "other", label: "Other", count: 1 },
    ]);
    expect(
      draftDecisions([
        { status: "approved" },
        { status: "dropped" },
        { status: "approved" },
      ]),
    ).toEqual({
      approved: 2,
      dropped: 1,
    });
  });
});

describe("proposals sent", () => {
  it("counts leads, not events: a failed run tried again is one proposal", () => {
    expect(
      proposalsSent([
        { org_id: "a", status: "failed" },
        { org_id: "a", status: "done" },
        { org_id: "b", status: "queued" },
        { org_id: "c", status: "cancelled" },
        { org_id: null, status: "done" },
      ]),
    ).toBe(2);
  });

  it("keeps only the leads' own, by company", () => {
    const events = [
      { org_id: "lead", status: "done" },
      { org_id: "prospect", status: "done" },
    ];
    expect(proposalsSent(events, (id) => id === "lead")).toBe(1);
    expect(proposalsSent([])).toBe(0);
  });
});
