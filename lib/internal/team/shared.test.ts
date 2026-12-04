import { describe, expect, it } from "vitest";
import { cantLog } from "@/lib/internal/team/access";
import { cleanDay } from "@/lib/internal/team/attendance";
import {
  activeAfterBreaks,
  breakMinutes,
  cleanLines,
  cleanTime,
  dateRange,
  dayTakenProblem,
  daysInMonth,
  displayName,
  formatMinutes,
  inTimeOrder,
  isDateKey,
  istNow,
  lopFor,
  minutesBetween,
  minutesSoFar,
  monthLabel,
  openSlot,
  parseAmount,
  parseHours,
  readSlots,
  runningDay,
  shiftDay,
  shiftMonth,
  slotsLabel,
  type WorkSlot,
} from "@/lib/internal/team/shared";

describe("time helpers", () => {
  it("cleans clock times", () => {
    expect(cleanTime("9:05")).toBe("09:05");
    expect(cleanTime("18:30:00")).toBe("18:30");
    expect(cleanTime("24:00")).toBeNull();
    expect(cleanTime("nope")).toBeNull();
  });

  it("measures start to end, past midnight too", () => {
    expect(minutesBetween("09:30", "18:00")).toBe(510);
    expect(minutesBetween("22:00", "01:30")).toBe(210);
    expect(minutesBetween("09:30", null)).toBeNull();
  });

  it("reads active hours the ways people type them", () => {
    expect(parseHours("7.5")).toBe(450);
    expect(parseHours("7:30")).toBe(450);
    expect(parseHours("7h 30m")).toBe(450);
    expect(parseHours("45m")).toBe(45);
    expect(parseHours("")).toBeNull();
    expect(parseHours("lots")).toBeNaN();
  });

  it("formats minutes", () => {
    expect(formatMinutes(450)).toBe("7h 30m");
    expect(formatMinutes(480)).toBe("8h");
    expect(formatMinutes(25)).toBe("25m");
    expect(formatMinutes(null)).toBe("—");
  });

  it("gives today in IST", () => {
    // 20:00 UTC on 13 Nov is 01:30 on 14 Nov in India.
    expect(istNow(new Date("2026-11-13T20:00:00Z"))).toEqual({ date: "2026-11-14", time: "01:30" });
  });
});

describe("date helpers", () => {
  it("knows real dates and months", () => {
    expect(isDateKey("2026-02-29")).toBe(false);
    expect(isDateKey("2028-02-29")).toBe(true);
    expect(daysInMonth("2026-02")).toBe(28);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-11", 2)).toBe("2027-01");
    expect(monthLabel("2026-11")).toBe("November 2026");
    expect(dateRange("2026-11-27", "2026-12-02")).toHaveLength(6);
  });
});

describe("money", () => {
  it("parses amounts with symbols and commas", () => {
    expect(parseAmount("₹12,500.50")).toBe(12500.5);
    expect(parseAmount("Rs. 900")).toBe(900);
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("-5")).toBeNaN();
  });

  it("takes plain digits only", () => {
    expect(parseAmount("1250.5")).toBe(1250.5);
    expect(parseAmount(".5")).toBe(0.5);
    for (const odd of ["1e5", "0x10", "Infinity", "1.2.3", "12abc"]) expect(parseAmount(odd)).toBeNaN();
  });

  it("keeps only valid pay lines", () => {
    expect(
      cleanLines([
        { label: " Basic ", amount: "25,000" },
        { label: "", amount: 100 },
        { label: "HRA", amount: "x" },
      ]),
    ).toEqual([{ label: "Basic", amount: 25000 }]);
  });
});

describe("attendance", () => {
  it("counts loss of pay", () => {
    expect(lopFor({ kind: "leave", leave_type: "unpaid" })).toBe(1);
    expect(lopFor({ kind: "half_day", leave_type: "unpaid" })).toBe(0.5);
    expect(lopFor({ kind: "leave", leave_type: "paid" })).toBe(0);
  });

  it("checks a worked day", () => {
    const ok = cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "work", start_time: "09:30", end_time: "18:00" });
    expect(ok.ok && ok.day.active_minutes).toBe(510);
    const less = cleanDay("a@studio1hq.com", {
      day: "2026-11-10",
      kind: "work",
      start_time: "09:30",
      end_time: "18:00",
      active_hours: "7",
    });
    expect(less.ok && less.day.active_minutes).toBe(420);
    expect(cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "work" }).ok).toBe(false);
    expect(
      cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "work", start_time: "09:00", end_time: "10:00", active_hours: "3" }).ok,
    ).toBe(false);
    expect(cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "leave" }).ok).toBe(false);
  });

  it("checks a day worked in several slots", () => {
    const day = (input: Record<string, unknown>) => cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "work", ...input });
    const two = day({ slots: [{ start: "09:30", end: "13:00" }, { start: "16:00", end: "20:00" }] });
    expect(two.ok && two.day.slots).toEqual([{ start: "09:30", end: "13:00" }, { start: "16:00", end: "20:00" }]);
    // The first start and the last end, and the time in the slots, not between them.
    expect(two.ok && [two.day.start_time, two.day.end_time, two.day.active_minutes]).toEqual(["09:30", "20:00", 450]);
    // Blank rows from the form are dropped.
    const blank = day({ slots: [{ start: "09:30", end: "13:00" }, { start: "", end: "" }] });
    expect(blank.ok && blank.day.slots.length).toBe(1);
    // A last slot still going: the day has no end, and the earlier slots count so far.
    const open = day({ slots: [{ start: "09:30", end: "13:00" }, { start: "16:00", end: null }] });
    expect(open.ok && [open.day.end_time, open.day.active_minutes]).toEqual([null, 210]);
    // Only the last slot can be open, they can't overlap, and breaks can't add time.
    expect(day({ slots: [{ start: "09:30", end: "" }, { start: "16:00", end: "20:00" }] }).ok).toBe(false);
    expect(day({ slots: [{ start: "09:30", end: "13:00" }, { start: "12:00", end: "20:00" }] }).ok).toBe(false);
    expect(day({ slots: [{ start: "09:30", end: "08:00" }, { start: "16:00", end: "20:00" }] }).ok).toBe(false);
    expect(day({ slots: [{ start: "", end: "13:00" }] }).ok).toBe(false);
    expect(day({ slots: [{ start: "09:00", end: "10:00" }, { start: "11:00", end: "12:00" }], active_hours: "3" }).ok).toBe(false);
    expect(day({ slots: Array.from({ length: 7 }, (_, hour) => ({ start: `0${hour + 1}:00`, end: `0${hour + 1}:30` })) }).ok).toBe(false);
    // The last slot may run past midnight.
    const late = day({ slots: [{ start: "10:00", end: "13:00" }, { start: "22:00", end: "01:00" }] });
    expect(late.ok && late.day.active_minutes).toBe(360);
  });

  it("adds one slot to a running day without ending it", () => {
    const day = (slots: unknown[]) => cleanDay("a@studio1hq.com", { day: "2026-11-10", kind: "work", slots });
    // Started at 14:00 and still going; the morning added below it in the form.
    const added = day([{ start: "14:00", end: "" }, { start: "09:00", end: "12:00" }]);
    expect(added.ok && added.day.slots).toEqual([{ start: "09:00", end: "12:00" }, { start: "14:00", end: null }]);
    expect(added.ok && openSlot(added.day.slots)?.start).toBe("14:00");
    expect(added.ok && [added.day.start_time, added.day.end_time, added.day.active_minutes]).toEqual(["09:00", null, 180]);
    // Rows go in time order; ones with no readable start go last, in the order typed.
    expect(inTimeOrder([{ start: "16:00" }, { start: "" }, { start: "9:30" }, { start: "x" }])).toEqual([
      { start: "9:30" },
      { start: "16:00" },
      { start: "" },
      { start: "x" },
    ]);
  });

  it("only overwrites a logged day from that day's own form", () => {
    const logged = { day: "2026-11-10" };
    // "Log a day" on a day already started would have replaced its slots.
    expect(dayTakenProblem(logged, "2026-11-10", null)).toMatch(/already has a day logged/);
    // Moved onto a logged date: refused too.
    expect(dayTakenProblem(logged, "2026-11-10", "2026-11-09")).toMatch(/already has a day logged/);
    // Editing that day, or logging an empty date, is fine.
    expect(dayTakenProblem(logged, "2026-11-10", "2026-11-10")).toBeNull();
    expect(dayTakenProblem(null, "2026-11-10", null)).toBeNull();
  });

  it("reads slots, and days saved before there were any", () => {
    expect(readSlots(undefined, "09:30", "18:00")).toEqual([{ start: "09:30", end: "18:00" }]);
    expect(readSlots([], null, null)).toEqual([]);
    const slots = readSlots([{ start: "09:30:00", end: "13:00" }, { start: "16:00", end: null }, { start: "nope" }], "09:30", null);
    expect(slots).toEqual([{ start: "09:30", end: "13:00" }, { start: "16:00", end: null }]);
    expect(openSlot(slots)?.start).toBe("16:00");
    expect(slotsLabel(slots)).toBe("09:30–13:00, 16:00–…");
    // Earlier slots plus the running one; a typed figure for the earlier ones is kept.
    expect(minutesSoFar({ slots, active_minutes: 210 }, "17:00")).toBe(270);
    expect(minutesSoFar({ slots, active_minutes: 180 }, "17:00")).toBe(240);
    expect(minutesSoFar({ slots: [{ start: "09:30", end: "18:00" }], active_minutes: 510 }, "19:00")).toBeNull();
  });

  it("keeps breaks, not old active hours, when a day's slots change", () => {
    const morning = { start: "11:00", end: "13:40" };
    const evening = { start: "15:00", end: "19:00" };
    // Active hours that were just the slots: nothing to carry, the new slots decide (the 20 Nov bug: 6h 40m saved as 2h 40m).
    expect(breakMinutes({ slots: [morning], active_minutes: 160 })).toBe(0);
    expect(activeAfterBreaks([morning, evening], 0)).toBeNull();
    // Saved with the second slot still running: the earlier slot's time is no break either.
    expect(breakMinutes({ slots: [morning, { start: "15:00", end: null }], active_minutes: 160 })).toBe(0);
    // 20 minutes off for a break stays off as a slot is added.
    const breaks = breakMinutes({ slots: [morning], active_minutes: 140 });
    expect(breaks).toBe(20);
    expect(activeAfterBreaks([morning, evening], breaks)).toBe(380);
    expect(activeAfterBreaks([morning, { start: "15:00", end: "" }], breaks)).toBe(140);
    // Slots cut shorter than the breaks: back to the slots alone.
    expect(activeAfterBreaks([{ start: "11:00", end: "11:10" }], breaks)).toBeNull();
    expect(breakMinutes({ slots: [morning], active_minutes: null })).toBe(0);
  });

  it("keeps a slot that runs past midnight on the day it started", () => {
    type Day = { slots: WorkSlot[] };
    const late: Day = { slots: [{ start: "22:00", end: null }] };
    const ended: Day = { slots: [{ start: "09:30", end: "18:00" }] };
    // Today's own running slot comes first.
    const now: Day = { slots: [{ start: "00:10", end: null }] };
    expect(runningDay(now, ended, "00:30")).toBe(now);
    // Nothing on today yet: yesterday's open slot is still the one running.
    expect(runningDay(null, late, "00:30")).toBe(late);
    expect(runningDay({ slots: [] }, late, "00:30")).toBe(late);
    expect(runningDay(null, ended, "00:30")).toBeNull();
    expect(runningDay(null, null, "00:30")).toBeNull();
    // Once today has slots of its own, yesterday's is left alone.
    expect(runningDay({ slots: [{ start: "00:05", end: "00:20" }] }, late, "00:30")).toBeNull();
    // A whole day on (the time it started has come round again), it was forgotten.
    expect(runningDay(null, late, "21:59")).toBeNull();
    expect(runningDay(null, late, "22:00")).toBeNull();
    // So was one that would make the day longer than a day can be (16 hours).
    const morning: Day = { slots: [{ start: "09:30", end: null }] };
    expect(runningDay(null, morning, "01:30")).toBe(morning);
    expect(runningDay(null, morning, "01:31")).toBeNull();
    const split: Day = { slots: [{ start: "09:00", end: "18:00" }, { start: "20:00", end: null }] };
    expect(runningDay(null, split, "03:00")).toBe(split);
    expect(runningDay(null, split, "03:01")).toBeNull();
    // The minutes so far carry over midnight.
    expect(minutesSoFar({ slots: late.slots, active_minutes: null }, "00:30")).toBe(150);
  });

  it("moves a date by days, across months and years", () => {
    expect(shiftDay("2026-11-25", -1)).toBe("2026-11-24");
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("names people without a name from their email", () => {
    expect(displayName({ name: "", email: "priya.sharma@studio1hq.com" })).toBe("Priya Sharma");
  });
});

describe("who can log whose days", () => {
  const today = istNow().date;
  const employee = { email: "e@studio1hq.com", kind: "employee" as const, reviewer: null, active: true };
  const intern = { email: "i@studio1hq.com", kind: "intern" as const, reviewer: "r@studio1hq.com", active: true };

  it("lets employees log their own recent days only", () => {
    const self = { email: "e@studio1hq.com", roles: [], interns: [] };
    expect(cantLog(self, employee, today, "work")).toBeNull();
    expect(cantLog(self, employee, "2020-01-01", "work")).not.toBeNull();
    expect(cantLog(self, intern, today, "work")).not.toBeNull();
  });

  it("lets reviewers log their interns, and admins anyone", () => {
    expect(cantLog({ email: "r@studio1hq.com", roles: [], interns: ["i@studio1hq.com"] }, intern, today, "work")).toBeNull();
    expect(cantLog({ email: "i@studio1hq.com", roles: [], interns: [] }, intern, today, "work")).toBe("Your reviewer logs your days.");
    expect(cantLog({ email: "x@studio1hq.com", roles: ["admin"], interns: [] }, employee, "2020-01-01", "work")).toBeNull();
  });
});
