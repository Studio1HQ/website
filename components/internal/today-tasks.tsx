"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  editTask as editTaskAction,
  moveTask as moveTaskAction,
  removeTask as removeTaskAction,
} from "@/app/internal/(dashboard)/tasks/actions";
import { guarded } from "@/components/internal/guarded";
import { Check, X } from "@/components/internal/icons";
import { useToast } from "@/components/internal/toast";
import { buttonClass } from "@/components/internal/ui";
import type { TodayTask } from "@/lib/internal/overview-today";
import { dayMonth } from "@/lib/internal/overview-todo";
import type { TaskResult } from "@/lib/internal/tasks/shared";
import { cn } from "@/lib/utils";

const editTask = guarded(editTaskAction);
const moveTask = guarded(moveTaskAction);
const removeTask = guarded(removeTaskAction);

/** Saves, takes the task off the list straight away, and puts it back if the save fails. */
function useTaskList(tasks: TodayTask[]) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  const [shown, drop] = useOptimistic(tasks, (list, id: string) =>
    list.filter((task) => task.id !== id),
  );
  const run = (
    task: TodayTask,
    save: () => Promise<TaskResult>,
    said: string,
  ) =>
    start(async () => {
      drop(task.id);
      const result = await save();
      if (!result.ok) {
        toast("error", result.message);
        return;
      }
      toast("success", said);
      // Tasks' actions refresh the Tasks pages; Home isn't one of them.
      router.refresh();
    });
  return { shown, busy, run };
}

/** Today's tasks on Home: tick one and it's done. */
export function TodayTasks({ tasks }: { tasks: TodayTask[] }) {
  const { shown, run } = useTaskList(tasks);
  if (!shown.length)
    return (
      <p className="border-t border-[var(--i-line)] py-3 text-[13.5px] text-[var(--i-muted)]">
        Nothing due today.
      </p>
    );
  return (
    <ul>
      {shown.map((task) => (
        <li
          key={task.id}
          className="flex items-start gap-3 border-t border-[var(--i-line)] py-2.5"
        >
          <button
            type="button"
            aria-label={`Mark "${task.title}" done`}
            title="Mark done"
            onClick={() => run(task, () => moveTask(task.id, "done"), "Done")}
            className="group mt-px flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-[var(--i-line-strong)] text-transparent transition-colors hover:border-[var(--i-ink)] hover:text-[var(--i-ink)]"
          >
            <Check size={12} />
          </button>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] leading-snug [overflow-wrap:anywhere]">
              {task.title}
            </span>
            <span className="mt-0.5 block text-[12.5px] text-[var(--i-muted)]">
              {task.tag ?? "Studio1"}
              {task.blocked ? (
                <span className="text-[var(--i-accent-text)]"> · blocked</span>
              ) : null}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The tasks left open from earlier days, folded into one line so they don't
 * bury today's. "Clear them up" lists them: done, move to today, or drop.
 */
export function OlderTasks({
  tasks,
  today,
}: {
  tasks: TodayTask[];
  today: string;
}) {
  const { shown, busy, run } = useTaskList(tasks);
  const [open, setOpen] = useState(false);
  // Dropping deletes the task, so it takes a second press.
  const [sure, setSure] = useState<string | null>(null);
  if (!tasks.length) return null;
  const one = shown.length === 1;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSure(null);
      }}
    >
      <div className="mt-auto pt-3">
        <div className="rounded-xl bg-[var(--i-sunken)] px-4 py-3">
          <p className="text-[13.5px] font-medium">
            {shown.length} older {one ? "task is" : "tasks are"} still open
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            {one ? "It was" : "The oldest was"} for {dayMonth(tasks[0].due_on)}.
            Finish, move or drop {one ? "it" : "each"}.
          </p>
          <Dialog.Trigger asChild>
            <button
              type="button"
              className={cn(buttonClass("secondary", "sm"), "mt-2.5")}
            >
              Clear {one ? "it" : "them"} up
            </button>
          </Dialog.Trigger>
        </div>
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(680px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <Dialog.Title className="text-[15px] font-medium">
              Older tasks
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Mark each one done, move it to today, or drop it.
            </Dialog.Description>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex size-8 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>
          {shown.length ? (
            <ul
              aria-busy={busy}
              className="min-h-0 flex-1 overflow-y-auto px-5 pb-3"
            >
              {shown.map((task) => (
                <li
                  key={task.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--i-line)] py-2.5 last:border-b-0"
                >
                  <span className="min-w-[12rem] flex-1">
                    <span className="block text-[13.5px] leading-snug [overflow-wrap:anywhere]">
                      {task.title}
                    </span>
                    <span className="mt-0.5 block text-[12.5px] text-[var(--i-muted)]">
                      {task.tag ?? "Studio1"} · for {dayMonth(task.due_on)}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className={buttonClass("secondary", "sm")}
                      onClick={() =>
                        run(task, () => moveTask(task.id, "done"), "Done")
                      }
                    >
                      Done
                    </button>
                    <button
                      type="button"
                      className={buttonClass("secondary", "sm")}
                      onClick={() =>
                        run(
                          task,
                          () => editTask(task.id, { day: today }),
                          "Moved to today",
                        )
                      }
                    >
                      Today
                    </button>
                    {sure === task.id ? (
                      <button
                        type="button"
                        className={buttonClass("danger", "sm")}
                        onClick={() =>
                          run(task, () => removeTask(task.id), "Task deleted")
                        }
                      >
                        Delete it
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={buttonClass("ghost", "sm")}
                        onClick={() => setSure(task.id)}
                      >
                        Drop
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-10 text-center text-[13.5px] text-[var(--i-muted)]">
              All cleared up.
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
