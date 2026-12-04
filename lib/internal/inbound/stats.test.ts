import { describe, expect, it } from "vitest";
import {
  countLeadsPerWeek,
  countTicks,
  eventsThisMonth,
  firstLeadTimes,
  median,
  monthStartIso,
  percent,
  searchCallsByProvider,
  sumKnownUsd,
  spanLabel,
  stageCounts,
  weekKeys,
  weekLabel,
  weekStart,
} from "@/lib/internal/inbound/stats-math";

// 2026-11-27 is a Friday.
const NOW = new Date("2026-11-27T10:00:00Z");

describe("weeks", () => {
  it("starts a week on Monday, in IST", () => {
    expect(weekStart("2026-11-27T10:00:00Z")).toBe("2026-11-23");
    expect(weekStart("2026-11-23T00:30:00+05:30")).toBe("2026-11-23");
    // Sunday evening UTC is already Monday in IST.
    expect(weekStart("2026-11-22T19:00:00Z")).toBe("2026-11-23");
    expect(weekStart("2026-11-22T17:00:00Z")).toBe("2026-11-16");
    expect(weekStart("nonsense")).toBe("");
  });

  it("lists the last weeks oldest first", () => {
    expect(weekKeys(NOW, 3)).toEqual([
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
    ]);
    expect(weekKeys(NOW, 8)).toHaveLength(8);
  });

  it("counts leads per week by source and ignores old or odd ones", () => {
    const rows = countLeadsPerWeek(
      [
        { created_at: "2026-11-24T08:00:00Z", source: "inbound_call" },
        { created_at: "2026-11-25T08:00:00Z", source: "inbound_email" },
        { created_at: "2026-11-26T08:00:00Z", source: "inbound_email" },
        { created_at: "2026-11-10T08:00:00Z", source: "inbound_call" },
        { created_at: "2025-01-01T08:00:00Z", source: "inbound_call" },
        { created_at: "2026-11-24T08:00:00Z", source: "outreach" },
      ],
      NOW,
      3,
    );
    expect(rows).toEqual([
      { week: "2026-11-09", call: 1, mail: 0 },
      { week: "2026-11-16", call: 0, mail: 0 },
      { week: "2026-11-23", call: 1, mail: 2 },
    ]);
  });
});

describe("median", () => {
  it("handles none, one, odd and even counts", () => {
    expect(median([])).toBeNull();
    expect(median([5])).toBe(5);
    expect(median([9, 1, 5])).toBe(5);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});

describe("firstLeadTimes", () => {
  const leads = [
    { id: "a", created_at: "2026-11-24T10:00:00Z" },
    { id: "b", created_at: "2026-11-24T10:00:00Z" },
    { id: "c", created_at: "2026-11-24T10:00:00Z" },
  ];
  it("takes the earliest finished event per lead", () => {
    const times = firstLeadTimes(leads, [
      { org_id: "a", finished_at: "2026-11-24T10:30:00Z" },
      { org_id: "a", finished_at: "2026-11-24T10:10:00Z" },
      { org_id: "b", finished_at: null },
      { org_id: "zzz", finished_at: "2026-11-24T11:00:00Z" },
    ]);
    expect(times).toEqual([10 * 60_000]);
  });
  it("leaves out negative spans", () => {
    expect(
      firstLeadTimes(leads, [
        { org_id: "a", finished_at: "2026-11-24T09:00:00Z" },
      ]),
    ).toEqual([]);
  });
});

describe("stageCounts", () => {
  it("counts who is at, and who reached, each stage", () => {
    const order = ["lead", "replied", "proposal", "won", "lost"];
    const rows = stageCounts(
      ["lead", "lead", "replied", "proposal", "won", "lost"],
      order,
    );
    expect(rows).toEqual([
      { stage: "lead", inStage: 2, reached: 5 },
      { stage: "replied", inStage: 1, reached: 3 },
      { stage: "proposal", inStage: 1, reached: 2 },
      { stage: "won", inStage: 1, reached: 1 },
      { stage: "lost", inStage: 1, reached: null },
    ]);
  });
});

describe("month and labels", () => {
  it("counts events run and failed", () => {
    expect(
      eventsThisMonth([
        { status: "done" },
        { status: "done" },
        { status: "failed" },
        { status: "queued" },
        { status: "cancelled" },
      ]),
    ).toEqual({ run: 3, failed: 1 });
  });
  it("finds the start of the month in IST", () => {
    expect(monthStartIso(NOW)).toBe("2026-10-31T18:30:00.000Z");
  });
  it("words a span and a share", () => {
    expect(spanLabel(30_000)).toBe("under a minute");
    expect(spanLabel(12 * 60_000)).toBe("12 min");
    expect(spanLabel(60 * 60_000)).toBe("1 hour");
    expect(spanLabel(72 * 60_000)).toBe("1.2 hours");
    expect(spanLabel(3 * 3_600_000)).toBe("3 hours");
    expect(spanLabel(72 * 3_600_000)).toBe("3 days");
    expect(percent(1, 4)).toBe(25);
    expect(percent(0, 0)).toBeNull();
  });
});

describe("chart axis", () => {
  it("labels a week by its Monday's day and month", () => {
    expect(weekLabel("2026-10-05")).toBe("5 Oct");
    expect(weekLabel("2026-11-02")).toBe("2 Nov");
    expect(weekLabel("not a week")).toBe("");
  });
  it("puts gridlines on whole steps up to the biggest value", () => {
    expect(countTicks(0)).toEqual({ top: 1, ticks: [0, 1] });
    expect(countTicks(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] });
    expect(countTicks(4)).toEqual({ top: 4, ticks: [0, 1, 2, 3, 4] });
    expect(countTicks(7)).toEqual({ top: 8, ticks: [0, 2, 4, 6, 8] });
    expect(countTicks(13)).toEqual({ top: 15, ticks: [0, 5, 10, 15] });
    expect(countTicks(38)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] });
    expect(countTicks(170)).toEqual({
      top: 200,
      ticks: [0, 50, 100, 150, 200],
    });
    expect(countTicks(Number.NaN)).toEqual({ top: 1, ticks: [0, 1] });
  });
});

describe("agent spend", () => {
  it("adds the known dollars and counts rows with no price as nothing", () => {
    expect(
      sumKnownUsd([{ usd: 0.8123 }, { usd: "0.3877" }, { usd: null }]),
    ).toBe(1.2);
  });

  it("is null, not zero, when nothing with a price is recorded", () => {
    expect(sumKnownUsd([])).toBeNull();
    expect(sumKnownUsd([{ usd: null }, { usd: "" }])).toBeNull();
    expect(sumKnownUsd([{ usd: 0 }])).toBe(0);
  });

  it("ignores amounts that aren't numbers or are below zero", () => {
    expect(sumKnownUsd([{ usd: "lots" }, { usd: -3 }, { usd: 2 }])).toBe(2);
  });

  it("counts calls per search provider, most first, leaving out model rows", () => {
    expect(
      searchCallsByProvider([
        { source: "search", provider: "olostep", calls: 31 },
        { source: "search", provider: "github", calls: 9 },
        { source: "search", provider: "olostep", calls: "11" },
        { source: "model", provider: "claude", calls: 14 },
        { source: "search", provider: "brightdata", calls: 0 },
        { source: "search", provider: "", calls: 2 },
      ]),
    ).toEqual([
      { provider: "olostep", calls: 42 },
      { provider: "github", calls: 9 },
      { provider: "unknown", calls: 2 },
    ]);
  });

  it("starts the month in IST", () => {
    // 1 Dec, 00:10 in IST is still 30 Nov in UTC.
    expect(monthStartIso(new Date("2026-11-30T18:40:00Z"))).toBe(
      "2026-11-30T18:30:00.000Z",
    );
  });
});
