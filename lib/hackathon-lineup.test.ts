import { describe, expect, it } from "vitest";
import {
  ALSO_AT,
  JOINED,
  LINEUP,
  SO_FAR,
  type LineupEvent,
} from "@/data/hackathon-lineup";
import { countdown, splitLineup } from "@/lib/hackathon-lineup";

/** An instant given as IST wall-clock time. */
const ist = (time: string) => Date.parse(`${time}+05:30`);

const event = (slug: string, startDate?: string, endDate?: string) =>
  ({ slug, startDate, endDate }) as LineupEvent;

const EVENTS = [
  event("undated"),
  event("spring", "2027-03-01", "2027-03-02"),
  event("january", "2027-01-16", "2027-01-31"),
  event("autumn", "2026-10-01", "2026-10-02"),
  event("december", "2026-12-12", "2026-12-26"),
];
const names = (events: LineupEvent[]) => events.map(({ slug }) => slug);

describe("splitLineup", () => {
  it("puts the soonest first, undated last, and the newest finished first", () => {
    const { upcoming, hosted } = splitLineup(
      EVENTS,
      ist("2026-12-30T12:00:00"),
    );
    expect(names(upcoming)).toEqual(["january", "spring", "undated"]);
    expect(names(hosted)).toEqual(["december", "autumn"]);
  });

  it("moves an event over at midnight IST after its last day", () => {
    const last = splitLineup(EVENTS, ist("2027-01-31T23:59:00"));
    expect(names(last.upcoming)).toContain("january");
    const next = splitLineup(EVENTS, ist("2027-02-01T00:00:00"));
    expect(names(next.hosted)[0]).toBe("january");
  });
});

describe("countdown", () => {
  const january = EVENTS[2];
  it("counts whole days in IST", () => {
    expect(countdown(january, ist("2026-12-30T23:59:00"))).toBe(
      "17 days to go",
    );
    expect(countdown(january, ist("2027-01-15T09:00:00"))).toBe(
      "Starts tomorrow",
    );
  });

  it("says when it's on, and nothing without a date or once it's over", () => {
    expect(countdown(january, ist("2027-01-16T00:00:00"))).toBe("On now");
    expect(countdown(january, ist("2027-02-01T00:00:00"))).toBeNull();
    expect(countdown(EVENTS[0], ist("2026-12-30T12:00:00"))).toBeNull();
  });
});

describe("LINEUP", () => {
  it("has whole date ranges and one entry per slug", () => {
    for (const { startDate, endDate } of LINEUP) {
      expect(Boolean(startDate)).toBe(Boolean(endDate));
      if (startDate && endDate) expect(startDate <= endDate).toBe(true);
    }
    expect(new Set(names(LINEUP)).size).toBe(LINEUP.length);
  });

  it("shows a + on every number", () => {
    for (const { results } of LINEUP)
      for (const { value } of results?.stats ?? [])
        expect(value).toMatch(/\d\+$/);
  });
});

describe("SO_FAR", () => {
  it("never says more hackathons than there were", () => {
    const { hosted } = splitLineup(LINEUP, ist("2026-12-30T12:00:00"));
    const all = hosted.length + JOINED.length + ALSO_AT.length;
    expect(SO_FAR[0].label).toContain("hackathons");
    expect(all).toBeGreaterThanOrEqual(SO_FAR[0].atLeast);
  });
});
