import { isDateKey, type AttendanceDay, type LeaveType } from "@/lib/internal/team/shared";
import { peopleOn, type Task } from "@/lib/internal/tasks/shared";

/**
 * The Day view of Tasks (admins): one day across the team — who's away,
 * whose leave is coming, and what each person is on. Pure.
 */

/** How far either side of today the Day view goes. */
export const DAYS_BACK = 60;
export const DAYS_AHEAD = 45;

export function shiftDay(day: string, by: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + by);
  return date.toISOString().slice(0, 10);
}

/** ?day=YYYY-MM-DD within reach, else today. */
export function dayToShow(value: string | undefined, today: string) {
  if (!isDateKey(value)) return today;
  if (value < shiftDay(today, -DAYS_BACK) || value > shiftDay(today, DAYS_AHEAD)) return today;
  return value;
}

export type Away = {
  email: string;
  day: string;
  /** A whole day off, or half of one. */
  half: boolean;
  leave_type: LeaveType | null;
  note: string;
};

/** Leave and half days in the attendance rows, by person (lowercased) and day. */
export function awayDays(days: readonly AttendanceDay[]): Away[] {
  return days
    .filter((row) => row.kind === "leave" || row.kind === "half_day")
    .map((row) => ({
      email: row.email.toLowerCase(),
      day: row.day,
      half: row.kind === "half_day",
      leave_type: row.leave_type ?? null,
      note: row.note ?? "",
    }));
}

/** Who's away on `day`. */
export function awayOn(away: readonly Away[], day: string) {
  return away.filter((entry) => entry.day === day);
}

/** Leave after `day` and up to `until`, one entry per person with their days in order. */
export function leaveAhead(away: readonly Away[], day: string, until: string) {
  const byPerson = new Map<string, Away[]>();
  for (const entry of away) {
    if (entry.day <= day || entry.day > until) continue;
    byPerson.set(entry.email, [...(byPerson.get(entry.email) ?? []), entry]);
  }
  return [...byPerson.entries()]
    .map(([email, days]) => ({ email, days: days.sort((a, b) => a.day.localeCompare(b.day)) }))
    .sort((a, b) => a.days[0].day.localeCompare(b.days[0].day) || a.email.localeCompare(b.email));
}

/** Runs of consecutive days ("22–24 Dec", "26 Dec"), for a short line. */
export function dayRuns(days: readonly string[]) {
  const runs: { from: string; to: string }[] = [];
  for (const day of [...days].sort()) {
    const last = runs[runs.length - 1];
    if (last && shiftDay(last.to, 1) === day) last.to = day;
    else runs.push({ from: day, to: day });
  }
  return runs;
}

export type DayWork = {
  late: Task[];
  due: Task[];
  doing: Task[];
  review: Task[];
  done: Task[];
};

const empty = (): DayWork => ({ late: [], due: [], doing: [], review: [], done: [] });

/**
 * What each person is on for `day`: done that day; else (open work) in
 * review, past its due date, due that day, or in progress (marked In
 * progress, or planned over a span that covers the day). Each task once per
 * person, in the most pressing place.
 */
export function workOn(tasks: readonly Task[], day: string): Map<string, DayWork> {
  const out = new Map<string, DayWork>();
  const put = (task: Task, bucket: keyof DayWork) => {
    for (const email of peopleOn(task)) {
      const key = email.toLowerCase();
      if (!out.has(key)) out.set(key, empty());
      out.get(key)![bucket].push(task);
    }
  };
  for (const task of tasks) {
    if (task.status === "done") {
      if (task.done_on === day) put(task, "done");
      continue;
    }
    if (task.status === "review") {
      put(task, "review");
      continue;
    }
    if (task.due_on && task.due_on < day) put(task, "late");
    else if (task.due_on === day) put(task, "due");
    else if (task.status === "doing" || (task.start_on && task.start_on <= day && task.due_on && task.due_on >= day))
      put(task, "doing");
  }
  return out;
}

/** How busy someone is that day, for sorting: open work first. */
export function openCount(work: DayWork | undefined) {
  return work ? work.late.length + work.due.length + work.doing.length + work.review.length : 0;
}
