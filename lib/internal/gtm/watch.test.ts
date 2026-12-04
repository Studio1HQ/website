import { describe, expect, it } from "vitest";
import {
  CHECKED_TODAY,
  WATCH_FULL,
  canWatch,
  checkIsDue,
  checksToday,
  istDayStart,
  planSignalChecks,
  prospectAgentState,
  prospectEventProblem,
  sentence,
  watchProblem,
  type WatchedProspect,
} from "@/lib/internal/gtm/watch";
import { toAgentEvent } from "@/lib/internal/inbound/schema";

const prospect = {
  id: "o1",
  name: "Acme",
  kind: "client",
  source: "outbound",
  client_id: null,
  stage: "contacted",
  watch: true,
};

const event = (over: Record<string, unknown>) =>
  toAgentEvent({
    id: crypto.randomUUID(),
    org_id: "o1",
    kind: "signal_check",
    status: "done",
    created_at: "2026-11-20T10:00:00Z",
    ...over,
  });

describe("the watch list", () => {
  it("keeps the contract's words", () => {
    expect(CHECKED_TODAY).toBe(
      "this company was already checked 2 times today",
    );
    expect(WATCH_FULL).toBe("100 companies are already on the watch list");
    expect(sentence(WATCH_FULL)).toBe(
      "100 companies are already on the watch list.",
    );
    expect(sentence("this event is not for this kind of company")).toBe(
      "This event is not for this kind of company.",
    );
  });

  it("takes a prospect at an early stage, up to 100", () => {
    expect(canWatch(prospect)).toBe(true);
    expect(watchProblem(prospect, 99)).toBeNull();
    expect(watchProblem(prospect, 100)).toBe(
      "100 companies are already on the watch list. Take one off first.",
    );
    expect(watchProblem({ ...prospect, stage: "proposal" }, 0)).toMatch(
      /Lead, Contacted, Replied or Not now/,
    );
    expect(watchProblem({ ...prospect, kind: "influencer" }, 0)).toMatch(
      /client prospect/,
    );
    expect(
      watchProblem({ ...prospect, source: "inbound_call" }, 0),
    ).not.toBeNull();
    expect(watchProblem({ ...prospect, client_id: "c1" }, 0)).not.toBeNull();
  });
});

describe("what a person may queue for a prospect", () => {
  const now = new Date("2026-12-01T12:00:00+05:30");

  it("counts today's checks from midnight in IST", () => {
    expect(istDayStart("2026-12-01")).toBe("2026-11-30T18:30:00.000Z");
    const events = [
      event({ created_at: "2026-11-30T18:31:00Z" }),
      event({ created_at: "2026-11-30T18:29:00Z" }),
      event({ created_at: "2026-12-01T05:00:00Z", kind: "prospect_kit" }),
      event({ created_at: "2026-12-01T05:00:00Z", org_id: "o2" }),
    ];
    expect(checksToday("o1", events, now)).toBe(1);
  });

  it("refuses the third check of the day in the contract's words", () => {
    const two = [
      event({ created_at: "2026-12-01T01:00:00Z" }),
      event({ created_at: "2026-12-01T02:00:00Z", status: "failed" }),
    ];
    expect(
      prospectEventProblem("signal_check", prospect, two.slice(0, 1), now),
    ).toBeNull();
    expect(prospectEventProblem("signal_check", prospect, two, now)).toBe(
      "This company was already checked 2 times today. Try again tomorrow.",
    );
    // A kit isn't a check: it doesn't count against them.
    expect(prospectEventProblem("prospect_kit", prospect, two, now)).toBeNull();
  });

  it("waits while anything is queued or running for the company", () => {
    for (const status of ["queued", "running"]) {
      const busy = [
        event({
          status,
          kind: "prospect_kit",
          created_at: "2026-11-01T00:00:00Z",
        }),
      ];
      expect(prospectEventProblem("prospect_kit", prospect, busy, now)).toMatch(
        /already has something/,
      );
      expect(prospectEventProblem("signal_check", prospect, busy, now)).toMatch(
        /already has something/,
      );
    }
  });

  it("checks only a watched company, and only a prospect at an early stage", () => {
    expect(
      prospectEventProblem(
        "signal_check",
        { ...prospect, watch: false },
        [],
        now,
      ),
    ).toBe("Watch this company first.");
    expect(
      prospectEventProblem(
        "prospect_kit",
        { ...prospect, watch: false },
        [],
        now,
      ),
    ).toBeNull();
    expect(
      prospectEventProblem(
        "prospect_kit",
        { ...prospect, stage: "call_booked" },
        [],
        now,
      ),
    ).toMatch(/Lead, Contacted, Replied or Not now/);
    expect(
      prospectEventProblem(
        "prospect_kit",
        { ...prospect, source: "inbound_email" },
        [],
        now,
      ),
    ).toBe("This event is not for this kind of company.");
  });
});

describe("which watched companies the daily job checks", () => {
  const now = new Date("2026-12-01T03:30:00Z");
  const settings = { enabled: true, per_day: 2, every_days: 7 };
  const companies: WatchedProspect[] = [
    { ...prospect, id: "never", name: "B never checked" },
    { ...prospect, id: "old", name: "A checked long ago" },
    { ...prospect, id: "recent", name: "C checked 3 days ago" },
    { ...prospect, id: "older", name: "D checked 20 days ago" },
  ];
  const events = [
    event({ org_id: "old", created_at: "2026-11-10T10:00:00Z" }),
    event({ org_id: "older", created_at: "2026-11-11T10:00:00Z" }),
    event({ org_id: "recent", created_at: "2026-11-28T10:00:00Z" }),
  ];

  it("takes the never checked and the oldest first, at most per_day", () => {
    expect(planSignalChecks(companies, events, settings, now)).toEqual([
      "never",
      "old",
    ]);
    expect(
      planSignalChecks(companies, events, { ...settings, per_day: 5 }, now),
    ).toEqual(["never", "old", "older"]);
  });

  it("waits every_days days between checks of one company", () => {
    expect(
      planSignalChecks(
        companies,
        events,
        { ...settings, per_day: 5, every_days: 2 },
        now,
      ),
    ).toEqual(["never", "old", "older", "recent"]);
    expect(
      planSignalChecks(
        companies,
        events,
        { ...settings, per_day: 5, every_days: 30 },
        now,
      ),
    ).toEqual(["never"]);
  });

  it("skips a company with anything queued or running, a company not watched, and one past the early stages", () => {
    const list: WatchedProspect[] = [
      { ...prospect, id: "busy", name: "Busy" },
      { ...prospect, id: "off", name: "Off", watch: false },
      { ...prospect, id: "late", name: "Late", stage: "proposal" },
      { ...prospect, id: "lead", name: "Lead", source: "inbound_call" },
    ];
    const busy = [
      event({ org_id: "busy", kind: "prospect_kit", status: "running" }),
    ];
    expect(
      planSignalChecks(list, busy, { ...settings, per_day: 10 }, now),
    ).toEqual([]);
  });

  it("queues nothing while the watch setting is off", () => {
    expect(
      planSignalChecks(companies, events, { ...settings, enabled: false }, now),
    ).toEqual([]);
  });
});

describe("the Agent panel", () => {
  it("shows what runs now and the newest finished run", () => {
    const events = [
      event({
        id: "a",
        kind: "prospect_kit",
        status: "done",
        created_at: "2026-11-20T10:00:00Z",
        finished_at: "2026-11-20T10:20:00Z",
      }),
      event({
        id: "b",
        status: "failed",
        created_at: "2026-11-25T10:00:00Z",
        finished_at: "2026-11-25T10:01:00Z",
      }),
      event({ id: "c", status: "queued", created_at: "2026-11-30T10:00:00Z" }),
    ];
    const state = prospectAgentState(events);
    expect(state.now?.id).toBe("c");
    expect(state.last?.id).toBe("b");
    expect(prospectAgentState([])).toEqual({ now: null, last: null });
  });
});

describe("when a company is due again", () => {
  // The job fires at 09:00 IST (03:30 UTC) each day; its check is written
  // a few seconds after.
  const job = (day: string) => new Date(`${day}T03:30:00Z`);
  const written = (day: string) => `${day}T03:30:04.512Z`;

  it("counts calendar days in IST, so every 1 day means every day", () => {
    expect(checkIsDue(written("2026-11-30"), 1, job("2026-12-01"))).toBe(true);
    expect(checkIsDue(written("2026-12-01"), 1, job("2026-12-01"))).toBe(false);
    expect(checkIsDue(written("2026-11-24"), 7, job("2026-12-01"))).toBe(true);
    expect(checkIsDue(written("2026-11-25"), 7, job("2026-12-01"))).toBe(false);
    expect(checkIsDue(null, 7, job("2026-12-01"))).toBe(true);
  });

  it("checks a company with the every-day setting on each run, never every other day", () => {
    const company: WatchedProspect = { ...prospect, id: "o1", name: "Acme" };
    const settings = { enabled: true, per_day: 5, every_days: 1 };
    const events: ReturnType<typeof event>[] = [];
    const checkedOn: string[] = [];
    for (const day of [
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]) {
      const queued = planSignalChecks([company], events, settings, job(day));
      if (queued.length) {
        checkedOn.push(day);
        events.push(event({ created_at: written(day), status: "done" }));
      }
    }
    expect(checkedOn).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
    ]);
  });

  it("goes by the day in IST, not in UTC", () => {
    // 23:00 IST on 30 Nov is still 30 Nov there; 00:30 IST on 1 Dec is the 1st.
    expect(checkIsDue("2026-11-30T17:30:00Z", 1, job("2026-12-01"))).toBe(true);
    expect(checkIsDue("2026-11-30T19:00:00Z", 1, job("2026-12-01"))).toBe(
      false,
    );
  });
});
