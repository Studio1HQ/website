import { NeedsYou } from "@/components/internal/needs-you";
import { TodayCard, type DueCalls, type DueTasks } from "@/components/internal/today-card";
import type { Attention } from "@/lib/internal/overview-todo";
import { cn } from "@/lib/utils";

/** Home's top row: what needs you, and your own day beside it. */
export function OverviewTop({
  todo,
  tasks,
  calls,
  today,
}: {
  todo: Attention[];
  tasks: DueTasks | null;
  calls: DueCalls | null;
  today: string;
}) {
  const hasToday = Boolean(tasks || calls);
  return (
    <div className={cn("mb-4 grid gap-4", hasToday ? "lg:grid-cols-[minmax(0,10fr)_minmax(0,7fr)]" : null)}>
      <NeedsYou items={todo} />
      {hasToday ? <TodayCard tasks={tasks} calls={calls} today={today} /> : null}
    </div>
  );
}
