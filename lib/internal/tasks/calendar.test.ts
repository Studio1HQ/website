import { describe, expect, it } from "vitest";
import type { Deliverable } from "@/lib/internal/clients/schema";
import { doneSpan, finishedDay, movedSpan, onDay, placeCards, spanLabel, taskSpan, weekTally, type CalendarCard } from "@/lib/internal/tasks/calendar";
import type { Task } from "@/lib/internal/tasks/shared";

const deliverable = (id: string, patch: Partial<Deliverable>) =>
  ({
    id,
    engagement_id: "e1",
    title: id,
    kind: "blog",
    status: "in_progress",
    owner: "me@studio1hq.com",
    reviewer: null,
    due_on: null,
    published_at: null,
    ...patch,
  }) as Deliverable;

const task = (id: string, patch: Partial<Task>) =>
  ({
    id,
    created_by: "me@studio1hq.com",
    email: "me@studio1hq.com",
    title: id,
    notes: "",
    status: "todo",
    priority: "medium",
    with_emails: [],
    area: "content",
    engagement_id: null,
    deliverable_id: null,
    start_on: null,
    due_on: "2026-11-18",
    done_on: null,
    blocked: false,
    block_reason: "",
    ...patch,
  }) as Task;

const place = (input: {
  deliverables?: Deliverable[];
  reviewing?: Deliverable[];
  tasks?: Task[];
  today?: string;
  person?: string;
  names?: Record<string, string>;
}) =>
  placeCards({
    week: "2026-11-16",
    end: "2026-11-22",
    today: input.today ?? "2026-11-17",
    person: input.person ?? "me@studio1hq.com",
    names: input.names,
    tasks: input.tasks ?? [],
    deliverables: input.deliverables ?? [],
    reviewing: input.reviewing ?? [],
    community: [],
    engagements: new Map(),
    dayOf: (value) => (value ? value.slice(0, 10) : null),
  });

describe("placeCards: client deliverables", () => {
  it("puts one due this week on its day", () => {
    const { cards, tray } = place({ deliverables: [deliverable("a", { due_on: "2026-11-18" })] });
    expect(cards.map((card) => [card.id, card.day])).toEqual([["a", "2026-11-18"]]);
    expect(tray).toEqual([]);
  });

  it("keeps overdue and undated open ones in the tray, oldest first", () => {
    const { cards, tray } = place({
      deliverables: [deliverable("undated", {}), deliverable("late", { due_on: "2026-11-05" })],
    });
    expect(cards).toEqual([]);
    expect(tray.map((card) => card.id)).toEqual(["late", "undated"]);
  });

  it("leaves published ones from earlier weeks, and next week's, off this week", () => {
    const { cards, tray } = place({
      deliverables: [
        deliverable("old", { status: "published", published_at: "2026-11-03T10:00:00Z", due_on: "2026-11-03" }),
        deliverable("next", { due_on: "2026-11-25" }),
      ],
    });
    expect([...cards, ...tray]).toEqual([]);
  });

  it("shows someone else's piece that's waiting on your review, once", () => {
    const mine = deliverable("mine", { status: "internal_review", due_on: "2026-11-18" });
    const { cards, tray } = place({
      deliverables: [mine],
      reviewing: [mine, deliverable("theirs", { status: "internal_review", owner: "x@studio1hq.com" }), deliverable("moved-on", { status: "client_review" })],
    });
    expect(cards.map((card) => card.id)).toEqual(["mine"]);
    expect(tray.map((card) => [card.id, card.kind === "deliverable" && card.status])).toEqual([["theirs", "Your review"]]);
  });

  it("has no tray on a week that's over", () => {
    const { tray } = place({ today: "2026-11-30", deliverables: [deliverable("late", { due_on: "2026-11-05" })] });
    expect(tray).toEqual([]);
  });
});

describe("placeCards: a finished task added as a client piece", () => {
  it("shows the work once, as the task", () => {
    const { cards } = place({
      tasks: [task("t", { status: "done", done_on: "2026-11-18", due_on: "2026-11-18", deliverable_id: "p" })],
      deliverables: [
        deliverable("p", { status: "published", published_at: "2026-11-18T06:30:00Z" }),
        deliverable("other", { status: "published", published_at: "2026-11-18T06:30:00Z" }),
      ],
    });
    expect(cards.map((card) => card.id).sort()).toEqual(["other", "t"]);
  });
});

describe("placeCards: shared tasks", () => {
  it("names everyone else on it, on the owner's week and on a co-worker's", () => {
    const shared = task("video", { email: "lead@studio1hq.com", created_by: "lead@studio1hq.com", with_emails: ["me@studio1hq.com", "nancy.d@studio1hq.com"] });
    const names = { "lead@studio1hq.com": "Shivam Kumar", "me@studio1hq.com": "Arindam Majumder" };
    // On a co-worker's week ("me"): with the owner and the other co-worker; no "From", that's the owner's line.
    const { cards } = place({ tasks: [shared], names });
    const card = cards[0];
    expect(card.kind === "task" && [card.owner, card.withNames, card.from, card.people]).toEqual([
      "lead@studio1hq.com",
      ["Shivam", "Nancy"],
      null,
      ["me@studio1hq.com", "nancy.d@studio1hq.com"],
    ]);
    // On the owner's week: with the two others.
    const owner = place({ tasks: [shared], names, person: "lead@studio1hq.com" }).cards[0];
    expect(owner.kind === "task" && owner.withNames).toEqual(["Arindam", "Nancy"]);
  });
});

describe("placeCards: priority", () => {
  it("lists a day's open tasks Top first, Low last, blocked first within a priority, done after", () => {
    const { cards } = place({
      tasks: [
        task("b low", { priority: "low" }),
        task("a medium", {}),
        task("z top", { priority: "top" }),
        task("c medium blocked", { blocked: true, block_reason: "Waiting" }),
        task("a done top", { status: "done", priority: "top", done_on: "2026-11-18" }),
        task("b done", { status: "done", done_on: "2026-11-18" }),
      ],
      deliverables: [deliverable("m client piece", { due_on: "2026-11-18" })],
    });
    expect(cards.map((card) => card.id)).toEqual([
      "z top",
      "c medium blocked",
      "a medium",
      "m client piece",
      "b low",
      "a done top",
      "b done",
    ]);
    expect(cards[0].kind === "task" && cards[0].priority).toBe("top");
  });
});

describe("finishedDay: marking a card Done without a day", () => {
  // Wednesday 25 Nov 2026; its week starts Monday 23 Nov.
  const today = "2026-11-25";

  it("keeps the card's own day when it's this week and not ahead", () => {
    expect(finishedDay("2026-11-23", today)).toBe("2026-11-23");
    expect(finishedDay("2026-11-25", today)).toBe("2026-11-25");
  });

  it("stamps today for an overdue card from an earlier week", () => {
    expect(finishedDay("2026-11-10", today)).toBe(today);
    expect(finishedDay("2026-11-22", today)).toBe(today);
  });

  it("stamps today for a day still ahead, or no day at all", () => {
    expect(finishedDay("2026-11-26", today)).toBe(today);
    expect(finishedDay("2026-12-02", today)).toBe(today);
    expect(finishedDay(null, today)).toBe(today);
  });

  it("counts Sunday as the end of its own week", () => {
    expect(finishedDay("2026-11-23", "2026-11-29")).toBe("2026-11-23");
    expect(finishedDay("2026-11-29", "2026-11-30")).toBe("2026-11-30");
  });
});

describe("tasks over several days", () => {
  /** Each card of a task: the day it sits on, and its first and last day. */
  const spans = (cards: CalendarCard[], id: string) =>
    cards.filter((card) => card.id === id).map((card) => [card.day, card.kind === "task" && card.range ? `${card.range.from}..${card.range.to}` : null]);

  it("is one card across its days, counted once", () => {
    const { cards, tray } = place({ tasks: [task("launch", { status: "doing", start_on: "2026-11-17", due_on: "2026-11-19" })] });
    expect(spans(cards, "launch")).toEqual([["2026-11-17", "2026-11-17..2026-11-19"]]);
    expect(tray).toEqual([]);
    expect(weekTally(cards)).toEqual({ done: 0, doing: 1, todo: 0 });
  });

  it("sits on the week's first day when it started earlier, and keeps all its days", () => {
    const { cards } = place({
      tasks: [
        task("from last week", { start_on: "2026-11-12", due_on: "2026-11-17" }),
        task("into next week", { start_on: "2026-11-21", due_on: "2026-11-26" }),
      ],
    });
    expect(spans(cards, "from last week")).toEqual([["2026-11-16", "2026-11-12..2026-11-17"]]);
    expect(spans(cards, "into next week")).toEqual([["2026-11-21", "2026-11-21..2026-11-26"]]);
  });

  it("runs a done one to the day it was finished, not its last day", () => {
    const { cards } = place({
      tasks: [
        task("early", { status: "done", start_on: "2026-11-16", due_on: "2026-11-20", done_on: "2026-11-18" }),
        task("late", { status: "done", start_on: "2026-11-20", due_on: "2026-11-21", done_on: "2026-11-24" }),
      ],
    });
    expect(spans(cards, "early")).toEqual([["2026-11-16", "2026-11-16..2026-11-18"]]);
    expect(spans(cards, "late")).toEqual([["2026-11-20", "2026-11-20..2026-11-24"]]);
  });

  it("is on each of its days for My day, and a one-day card only on its own", () => {
    const { cards } = place({
      tasks: [task("launch", { start_on: "2026-11-17", due_on: "2026-11-19" }), task("call", { due_on: "2026-11-18" })],
    });
    const on = (day: string) => cards.filter((card) => onDay(card, day)).map((card) => card.id);
    expect(on("2026-11-16")).toEqual([]);
    expect(on("2026-11-17")).toEqual(["launch"]);
    expect(on("2026-11-18").sort()).toEqual(["call", "launch"]);
    expect(on("2026-11-19")).toEqual(["launch"]);
  });

  it("puts an open one that ended before the week in the tray, once", () => {
    const { cards, tray } = place({ tasks: [task("overdue", { start_on: "2026-11-09", due_on: "2026-11-12" })] });
    expect(cards).toEqual([]);
    expect(tray.map((card) => [card.id, card.day])).toEqual([["overdue", "2026-11-12"]]);
  });

  it("treats a first day that isn't before the last as one day", () => {
    expect(taskSpan({ status: "todo", start_on: "2026-11-18", due_on: "2026-11-18", done_on: null })).toEqual({ from: null, to: "2026-11-18" });
    expect(taskSpan({ status: "done", start_on: "2026-11-20", due_on: "2026-11-22", done_on: "2026-11-17" })).toEqual({
      from: null,
      to: "2026-11-17",
    });
    const { cards } = place({ tasks: [task("finished first", { status: "done", start_on: "2026-11-20", due_on: "2026-11-22", done_on: "2026-11-17" })] });
    expect(cards.map((card) => [card.day, card.kind === "task" && card.range])).toEqual([["2026-11-17", null]]);
  });
});

describe("doneSpan: the days a card keeps when it's ticked Done", () => {
  // Today is Thursday 26 Nov; the week runs Mon 23 to Sun 29.
  const today = "2026-11-26";

  it("ends a run that reaches past today on today", () => {
    expect(doneSpan({ from: "2026-11-24", to: "2026-11-28" }, "2026-11-24", today)).toEqual({ from: "2026-11-24", to: today });
  });

  it("is one day again when the run started today", () => {
    expect(doneSpan({ from: today, to: "2026-11-27" }, today, today)).toEqual({ from: null, to: today });
  });

  it("keeps a run that ended by today", () => {
    expect(doneSpan({ from: "2026-11-25", to: today }, "2026-11-25", today)).toEqual({ from: "2026-11-25", to: today });
  });

  it("moves a one-day card from a day ahead, or an earlier week, to today", () => {
    expect(doneSpan(null, "2026-11-27", today)).toEqual({ from: null, to: today });
    expect(doneSpan(null, "2026-11-19", today)).toEqual({ from: null, to: today });
    expect(doneSpan(null, "2026-11-24", today)).toEqual({ from: null, to: "2026-11-24" });
  });
});

describe("movedSpan", () => {
  const run = { from: "2026-11-17", to: "2026-11-19" };

  it("moves a one-day task to the day it's dropped on", () => {
    expect(movedSpan(null, "2026-11-18", "2026-11-20", true)).toEqual({ from: null, to: "2026-11-20" });
  });

  it("moves the whole run by as many days as it's dragged", () => {
    // Picked up on its Wednesday, dropped on Friday: two days later.
    expect(movedSpan(run, "2026-11-18", "2026-11-20", true)).toEqual({ from: "2026-11-19", to: "2026-11-21" });
    // Picked up on its Tuesday, dropped on Monday: a day earlier.
    expect(movedSpan(run, "2026-11-17", "2026-11-16", true)).toEqual({ from: "2026-11-16", to: "2026-11-18" });
  });

  it("starts the run on the day when it comes from the tray", () => {
    expect(movedSpan({ from: "2026-11-09", to: "2026-11-12" }, "2026-11-12", "2026-11-18", false)).toEqual({
      from: "2026-11-18",
      to: "2026-11-21",
    });
  });
});

describe("spanLabel", () => {
  it("names the month once inside a month, both across two", () => {
    expect(spanLabel({ from: "2026-11-24", to: "2026-11-27" })).toBe("24–27 Nov");
    expect(spanLabel({ from: "2026-11-28", to: "2026-12-02" })).toBe("28 Nov – 2 Dec");
  });
});
