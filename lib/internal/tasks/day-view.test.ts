import { describe, expect, it } from "vitest";
import { awayDays, awayOn, dayRuns, dayToShow, leaveAhead, openCount, workOn } from "@/lib/internal/tasks/day-view";
import type { AttendanceDay } from "@/lib/internal/team/shared";
import type { Task } from "@/lib/internal/tasks/shared";

const row = (email: string, day: string, kind: AttendanceDay["kind"], leave_type: AttendanceDay["leave_type"] = "paid") =>
  ({ id: `${email}${day}`, email, day, kind, leave_type, start_time: null, end_time: null, slots: [], active_minutes: null, note: "", logged_by: "", updated_at: "" }) as unknown as AttendanceDay;

const task = (over: Partial<Task>): Task =>
  ({
    id: Math.random().toString(),
    email: "a@x.co",
    with_emails: [],
    title: "t",
    status: "todo",
    start_on: null,
    due_on: null,
    done_on: null,
    blocked: false,
    ...over,
  }) as Task;

describe("dayToShow", () => {
  it("keeps a day in reach and falls back to today", () => {
    expect(dayToShow("2026-12-19", "2026-12-18")).toBe("2026-12-19");
    expect(dayToShow("nope", "2026-12-18")).toBe("2026-12-18");
    expect(dayToShow("2030-01-01", "2026-12-18")).toBe("2026-12-18");
  });
});

describe("leave", () => {
  const away = awayDays([
    row("A@x.co", "2026-12-18", "leave"),
    row("b@x.co", "2026-12-19", "half_day", "sick"),
    row("b@x.co", "2026-12-21", "leave"),
    row("b@x.co", "2026-12-22", "leave"),
    row("c@x.co", "2026-12-18", "work"),
  ]);

  it("finds who's away on a day, worked days left out", () => {
    expect(awayOn(away, "2026-12-18").map((entry) => entry.email)).toEqual(["a@x.co"]);
    expect(awayOn(away, "2026-12-19")[0]).toMatchObject({ half: true, leave_type: "sick" });
  });

  it("lists leave coming after the day, per person", () => {
    const ahead = leaveAhead(away, "2026-12-18", "2027-01-01");
    expect(ahead).toHaveLength(1);
    expect(ahead[0].days.map((entry) => entry.day)).toEqual(["2026-12-19", "2026-12-21", "2026-12-22"]);
  });

  it("joins days that follow each other", () => {
    expect(dayRuns(["2026-12-22", "2026-12-21", "2026-12-26"])).toEqual([
      { from: "2026-12-21", to: "2026-12-22" },
      { from: "2026-12-26", to: "2026-12-26" },
    ]);
  });
});

describe("workOn", () => {
  it("puts each task in its most pressing place", () => {
    const work = workOn(
      [
        task({ title: "late", due_on: "2026-12-17" }),
        task({ title: "due", due_on: "2026-12-18", with_emails: ["b@x.co"] }),
        task({ title: "doing", status: "doing" }),
        task({ title: "span", start_on: "2026-12-16", due_on: "2026-12-20" }),
        task({ title: "later", due_on: "2026-12-30" }),
        task({ title: "review", status: "review" }),
        task({ title: "done", status: "done", done_on: "2026-12-18" }),
        task({ title: "old done", status: "done", done_on: "2026-12-10" }),
      ],
      "2026-12-18",
    );
    const a = work.get("a@x.co")!;
    expect(a.late.map((t) => t.title)).toEqual(["late"]);
    expect(a.due.map((t) => t.title)).toEqual(["due"]);
    expect(a.doing.map((t) => t.title)).toEqual(["doing", "span"]);
    expect(a.review.map((t) => t.title)).toEqual(["review"]);
    expect(a.done.map((t) => t.title)).toEqual(["done"]);
    expect(openCount(a)).toBe(5);
    expect(work.get("b@x.co")!.due).toHaveLength(1);
  });
});
