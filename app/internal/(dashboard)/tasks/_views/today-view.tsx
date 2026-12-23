import Link from "@/components/internal/link";
import { AirplaneTilt, ArrowUpRight } from "@/components/internal/icons";
import { Avatar, Card, CardTitle, Notice } from "@/components/internal/ui";
import { PeriodSwitcher } from "@/components/internal/tasks/week-parts";
import { listDays } from "@/lib/internal/team/attendance";
import { LEAVE_TYPES, displayName, formatMinutes, isWeekend, photoUrl } from "@/lib/internal/team/shared";
import { weekStart } from "@/lib/internal/clients/schema";
import { listTasks } from "@/lib/internal/tasks/data";
import { TASKS_MIGRATION_HINT, tasksHref, type Task } from "@/lib/internal/tasks/shared";
import {
  DAYS_AHEAD,
  DAYS_BACK,
  awayDays,
  awayOn,
  dayRuns,
  dayToShow,
  leaveAhead,
  openCount,
  shiftDay,
  workOn,
  type Away,
  type DayWork,
} from "@/lib/internal/tasks/day-view";
import { cn } from "@/lib/utils";
import type { ViewProps } from "./types";

const LONG_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const short = (day: string) => SHORT_DAY.format(new Date(`${day}T00:00:00Z`));

/** How far ahead the "leave coming up" list looks. */
const AHEAD = 14;

/**
 * One day across the team, for those who see everyone: who's away that day,
 * whose leave is coming in the next two weeks, and a card per person with
 * what they're on (late, due, in progress, in review, done). Each card opens
 * that person's week.
 */
export async function TodayView({ staff, people, params, today }: ViewProps) {
  const day = dayToShow(params.day, today);
  const until = shiftDay(day, AHEAD);
  const emails = people.map((person) => person.email);
  const href = (target: string) => tasksHref({ view: "today", day: target === today ? null : target });

  const [attendance, tasks] = await Promise.all([
    listDays({ from: day, to: until, emails }),
    listTasks({ emails, from: day, to: day, spans: true }),
  ]);

  const tomorrow = shiftDay(today, 1);
  const switcher = (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <PeriodSwitcher
        label={LONG_DAY.format(new Date(`${day}T00:00:00Z`))}
        sub={day === today ? "Today" : day === tomorrow ? "Tomorrow" : day < today ? "Past" : "Ahead"}
        previous={day > shiftDay(today, -DAYS_BACK) ? href(shiftDay(day, -1)) : href(day)}
        next={day < shiftDay(today, DAYS_AHEAD) ? href(shiftDay(day, 1)) : null}
        current={day !== today ? href(today) : null}
        currentLabel="Today"
        noun="day"
      />
      {day !== tomorrow ? (
        <Link
          href={href(tomorrow)}
          className="inline-flex h-8 items-center rounded-lg border border-[var(--i-line)] px-3 text-[13px] text-[var(--i-ink-2)] hover:bg-[var(--i-hover)]"
        >
          Tomorrow
        </Link>
      ) : null}
    </div>
  );

  if (!tasks.ok && !attendance.ok) {
    return (
      <>
        {switcher}
        <Notice tone="error">Couldn&apos;t load the team&apos;s day. Reload in a minute.</Notice>
      </>
    );
  }

  const away = attendance.ok ? awayDays(attendance.days) : [];
  const offToday = new Map(awayOn(away, day).map((entry) => [entry.email, entry]));
  const coming = leaveAhead(away, day, until);
  const worked = new Map(
    (attendance.ok ? attendance.days : [])
      .filter((row) => row.day === day && row.kind !== "leave")
      .map((row) => [row.email.toLowerCase(), row]),
  );
  const work = tasks.ok ? workOn(tasks.rows, day) : new Map<string, DayWork>();
  const byEmail = new Map(people.map((person) => [person.email.toLowerCase(), person]));
  const name = (email: string) => {
    const person = byEmail.get(email);
    return person ? displayName(person) : email;
  };

  const fullDayOff = [...offToday.values()].filter((entry) => !entry.half);
  const halfDayOff = [...offToday.values()].filter((entry) => entry.half);
  const roster = [...people].sort((a, b) => {
    const aOff = offToday.get(a.email.toLowerCase())?.half === false ? 1 : 0;
    const bOff = offToday.get(b.email.toLowerCase())?.half === false ? 1 : 0;
    return (
      aOff - bOff ||
      openCount(work.get(b.email.toLowerCase())) - openCount(work.get(a.email.toLowerCase())) ||
      displayName(a).localeCompare(displayName(b))
    );
  });
  const weekend = isWeekend(day);

  return (
    <>
      {switcher}
      {!tasks.ok ? (
        <div className="mb-4">
          <Notice tone="warning">{tasks.missing ? TASKS_MIGRATION_HINT : "Couldn't load tasks; showing leave only."}</Notice>
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {[
          { label: "in", value: people.length - fullDayOff.length, tone: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200" },
          { label: "on leave", value: fullDayOff.length, tone: "bg-amber-500/15 text-amber-800 dark:text-amber-200" },
          { label: "half day", value: halfDayOff.length, tone: "bg-sky-500/12 text-sky-800 dark:text-sky-200" },
        ].map((stat) => (
          <span
            key={stat.label}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full px-3 text-[12.5px]",
              stat.value ? stat.tone : "bg-black/[0.04] text-[var(--i-faint)] dark:bg-white/[0.05]",
            )}
          >
            <span className="font-medium tabular-nums">{stat.value}</span> {stat.label}
          </span>
        ))}
        {weekend ? <span className="text-[12.5px] text-[var(--i-faint)]">· Weekend</span> : null}
      </div>

      <div className="mb-5 grid gap-3 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardTitle>
            <AirplaneTilt size={15} /> Away {day === today ? "today" : day === tomorrow ? "tomorrow" : `on ${short(day)}`}
          </CardTitle>
          {offToday.size ? (
            <ul className="divide-y divide-[var(--i-line)] pb-1">
              {[...offToday.values()].map((entry) => (
                <AwayRow key={entry.email} entry={entry} name={name(entry.email)} photo={byEmail.get(entry.email)} />
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-4 text-[13px] text-[var(--i-muted)]">Everyone&apos;s in.</p>
          )}
        </Card>
        <Card className="min-w-0">
          <CardTitle>Leave in the next two weeks</CardTitle>
          {coming.length ? (
            <ul className="divide-y divide-[var(--i-line)] pb-1">
              {coming.map((entry) => (
                <li key={entry.email} className="flex items-center gap-3 px-5 py-2.5">
                  <Avatar
                    name={name(entry.email)}
                    email={entry.email}
                    src={byEmail.get(entry.email) ? photoUrl(byEmail.get(entry.email)!) : undefined}
                    size={24}
                  />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{name(entry.email)}</span>
                  <span className="shrink-0 text-right text-[12.5px] tabular-nums text-[var(--i-muted)]">
                    {dayRuns(entry.days.map((item) => item.day))
                      .map((run) => (run.from === run.to ? short(run.from) : `${short(run.from)} – ${short(run.to)}`))
                      .join(", ")}
                    {entry.days.some((item) => item.half) ? <span className="ml-1 text-sky-600 dark:text-sky-300">(½)</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-4 text-[13px] text-[var(--i-muted)]">No leave planned.</p>
          )}
        </Card>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {roster.map((person) => {
          const email = person.email.toLowerCase();
          const off = offToday.get(email);
          const mine = work.get(email);
          const logged = worked.get(email);
          const link = tasksHref({ week: weekStart(day), person: person.email === staff.email ? null : person.email });
          return (
            <li key={email} className="min-w-0">
              <Card className={cn("flex h-full flex-col", off && !off.half && "opacity-60")}>
                <div className="flex items-center gap-3 px-4 pb-2 pt-3.5">
                  <Avatar name={displayName(person)} email={email} src={photoUrl(person)} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium">{displayName(person)}</p>
                    <p className="truncate text-[12px] text-[var(--i-muted)]">{person.designation || "Intern"}</p>
                  </div>
                  <DayStatus off={off} minutes={logged?.active_minutes ?? null} past={day <= today} weekend={weekend} />
                </div>
                <div className="flex-1 px-4 pb-3">
                  {off && !off.half ? (
                    <p className="text-[12.5px] text-[var(--i-muted)]">On leave{off.note ? `: ${off.note}` : "."}</p>
                  ) : mine && (openCount(mine) || mine.done.length) ? (
                    <div className="space-y-2">
                      <Bucket label="Late" tone="rose" items={mine.late} />
                      <Bucket label="Due" tone="amber" items={mine.due} />
                      <Bucket label="In progress" tone="sky" items={mine.doing} />
                      <Bucket label="In review" tone="violet" items={mine.review} />
                      <Bucket label="Done" tone="emerald" items={mine.done} />
                    </div>
                  ) : (
                    <p className="text-[12.5px] text-[var(--i-faint)]">Nothing on for this day.</p>
                  )}
                </div>
                <Link
                  href={link}
                  className="flex items-center justify-between gap-2 border-t border-[var(--i-line)] px-4 py-2 text-[12.5px] text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
                >
                  Open their week <ArrowUpRight size={13} />
                </Link>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function AwayRow({ entry, name, photo }: { entry: Away; name: string; photo?: Parameters<typeof photoUrl>[0] }) {
  return (
    <li className="flex items-center gap-3 px-5 py-2.5">
      <Avatar name={name} email={entry.email} src={photo ? photoUrl(photo) : undefined} size={24} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{name}</span>
        {entry.note ? <span className="block truncate text-[12px] text-[var(--i-muted)]">{entry.note}</span> : null}
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2.5 py-0.5 text-[12px]",
          entry.half ? "bg-sky-500/12 text-sky-800 dark:text-sky-200" : "bg-amber-500/15 text-amber-800 dark:text-amber-200",
        )}
      >
        {entry.half ? "Half day" : "Leave"}
        {entry.leave_type ? ` · ${LEAVE_TYPES[entry.leave_type]}` : ""}
      </span>
    </li>
  );
}

function DayStatus({
  off,
  minutes,
  past,
  weekend,
}: {
  off: Away | undefined;
  minutes: number | null;
  past: boolean;
  weekend: boolean;
}) {
  const pill = "shrink-0 rounded-full px-2.5 py-0.5 text-[12px] tabular-nums";
  if (off)
    return (
      <span className={cn(pill, off.half ? "bg-sky-500/12 text-sky-800 dark:text-sky-200" : "bg-amber-500/15 text-amber-800 dark:text-amber-200")}>
        {off.half ? "Half day" : "On leave"}
      </span>
    );
  if (minutes) return <span className={cn(pill, "bg-emerald-500/12 text-emerald-800 dark:text-emerald-200")}>{formatMinutes(minutes)}</span>;
  if (past && !weekend) return <span className={cn(pill, "bg-black/[0.04] text-[var(--i-muted)] dark:bg-white/[0.06]")}>Not logged</span>;
  return null;
}

const TONES = {
  rose: "text-rose-700 dark:text-rose-300",
  amber: "text-amber-700 dark:text-amber-300",
  sky: "text-sky-700 dark:text-sky-300",
  violet: "text-violet-700 dark:text-violet-300",
  emerald: "text-emerald-700 dark:text-emerald-300",
} as const;

/** One group of a person's tasks: up to four titles and how many more. */
function Bucket({ label, tone, items }: { label: string; tone: keyof typeof TONES; items: Task[] }) {
  if (!items.length) return null;
  const shown = items.slice(0, 4);
  return (
    <div>
      <p className={cn("text-[11.5px] font-medium", TONES[tone])}>
        {label} · {items.length}
      </p>
      <ul className="mt-0.5 space-y-0.5">
        {shown.map((task) => (
          <li key={task.id} className="flex items-start gap-1.5 text-[12.5px] leading-snug text-[var(--i-ink-2)]">
            <span aria-hidden className="mt-[7px] size-1 shrink-0 rounded-full bg-current opacity-40" />
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {task.title}
              {task.blocked ? <span className="ml-1 text-[11.5px] text-rose-600 dark:text-rose-300">(blocked)</span> : null}
            </span>
          </li>
        ))}
        {items.length > shown.length ? (
          <li className="pl-2.5 text-[12px] text-[var(--i-faint)]">+{items.length - shown.length} more</li>
        ) : null}
      </ul>
    </div>
  );
}
