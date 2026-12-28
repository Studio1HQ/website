import Link from "@/components/internal/link";
import { WarningCircle } from "@/components/internal/icons";
import { OlderTasks, TodayTasks } from "@/components/internal/today-tasks";
import { Card } from "@/components/internal/ui";
import { timeRange } from "@/lib/internal/calls/shared";
import type { TodayCall, TodayTask } from "@/lib/internal/overview-today";
import { cn } from "@/lib/utils";

type Loaded<T> = ({ ok: true } & T) | { ok: false };
export type DueTasks = Loaded<{ today: TodayTask[]; late: TodayTask[] }>;
export type DueCalls = Loaded<{ items: TodayCall[] }>;

function Failed({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 border-t border-[var(--i-line)] py-3 text-[13px] text-[var(--i-muted)]">
      <WarningCircle size={15} className="shrink-0 text-[var(--i-faint)]" />
      {children}
    </p>
  );
}

/**
 * "Due today" on Home: your own tasks for today, any calls you're in, and
 * one line for what's left from earlier days. Calls only show on a day that
 * has some.
 */
export function TodayCard({ tasks, calls, today }: { tasks: DueTasks | null; calls: DueCalls | null; today: string }) {
  const showCalls = calls && (!calls.ok || calls.items.length > 0);
  return (
    <Card className="flex min-h-0 flex-col px-5 py-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-[16px] font-medium tracking-[-0.01em]">{tasks ? "Due today" : "Your calls today"}</h2>
        {tasks ? (
          <Link href="/tasks" className="text-[13px] text-[var(--i-muted)] underline underline-offset-2 hover:text-[var(--i-ink)]">
            Your week
          </Link>
        ) : null}
      </div>

      {tasks ? tasks.ok ? <TodayTasks tasks={tasks.today} /> : <Failed>Couldn&apos;t load your tasks. Reload in a minute.</Failed> : null}

      {showCalls ? (
        <section className={tasks ? "mt-3" : undefined}>
          {tasks ? <h3 className="pb-1 text-[12.5px] text-[var(--i-muted)]">Calls</h3> : null}
          {!calls.ok ? (
            <Failed>Couldn&apos;t load your calls. Reload in a minute.</Failed>
          ) : (
            <ul>
              {calls.items.map((call) => (
                <li key={call.key} className="flex min-h-11 items-center gap-3 border-t border-[var(--i-line)] py-1.5">
                  <Link href="/calls?view=day" className={cn("flex min-w-0 flex-1 items-baseline gap-3", call.over ? "opacity-55" : null)}>
                    <span className="shrink-0 text-[12.5px] tabular-nums text-[var(--i-muted)]">{timeRange(call.start, call.minutes)}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px]">{call.title}</span>
                  </Link>
                  {!call.over && /^https?:\/\//.test(call.link) ? (
                    <a
                      href={call.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-md px-2 py-1 text-[13px] font-medium text-[var(--i-accent-text)] hover:bg-[var(--i-accent-soft)]"
                    >
                      Join
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tasks?.ok ? <OlderTasks tasks={tasks.late} today={today} /> : null}
      {!tasks && !showCalls ? <p className="border-t border-[var(--i-line)] py-3 text-[13.5px] text-[var(--i-muted)]">No calls today.</p> : null}
    </Card>
  );
}
