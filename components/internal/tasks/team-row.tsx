"use client";

import { useState, type ReactNode } from "react";
import Link from "@/components/internal/link";
import { CaretRight } from "@/components/internal/icons";
import { rowClass } from "@/components/internal/community/ui";
import { cn } from "@/lib/utils";

/** One task in a person's week, as the Team view lists it. */
export type TeamTask = {
  id: string;
  title: string;
  /** The day it shows on: its day, or the day it was done. */
  day: string;
  status: "todo" | "doing" | "review" | "done";
  statusLabel: string;
  blocked: boolean;
  /** "3–5 Dec" for a task over several days. */
  span: string | null;
};

const DOT: Record<TeamTask["status"], string> = {
  todo: "bg-[var(--i-faint)]",
  doing: "bg-sky-500",
  review: "bg-violet-500",
  done: "bg-emerald-500",
};

/**
 * A person's row on the Team view, and their week's tasks under it: the name
 * opens them in place, grouped by day, so nobody has to open each board in turn.
 */
export function TeamRow({
  name,
  person,
  cells,
  tasks,
  days,
  boardHref,
  columns,
}: {
  name: string;
  /** The avatar and name block. */
  person: ReactNode;
  /** The rest of the row's cells. */
  cells: ReactNode;
  tasks: TeamTask[];
  /** The week's days, with their column labels. */
  days: { day: string; label: string }[];
  boardHref: string;
  columns: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr className={cn(rowClass, open && "bg-[var(--i-hover)]")}>
        <td>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} ${name}'s tasks this week`}
            className="group flex w-full min-w-0 items-center gap-2 text-left"
          >
            <CaretRight
              size={12}
              className={cn(
                "shrink-0 text-[var(--i-faint)] transition-transform",
                open && "rotate-90 text-[var(--i-ink)]",
              )}
            />
            {person}
          </button>
        </td>
        {cells}
      </tr>
      {open ? (
        <tr className="border-b border-[var(--i-line)] bg-[var(--i-sunken)]">
          <td colSpan={columns} className="!px-5 !py-3">
            {tasks.length ? (
              <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                {days.map(({ day, label }) => {
                  const list = tasks.filter((task) => task.day === day);
                  return (
                    <div key={day} className="min-w-0">
                      <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)]">
                        {label}
                      </p>
                      {list.length ? (
                        <ul className="space-y-1">
                          {list.map((task) => (
                            <li
                              key={task.id}
                              title={`${task.title} · ${task.statusLabel}${task.blocked ? " · blocked" : ""}`}
                              className="flex items-start gap-1.5 rounded-md bg-[var(--i-panel)] px-2 py-1.5 text-[12.5px] leading-snug ring-1 ring-inset ring-[var(--i-line)]"
                            >
                              <span
                                className={cn(
                                  "mt-[5px] size-1.5 shrink-0 rounded-full",
                                  task.blocked
                                    ? "bg-rose-500"
                                    : DOT[task.status],
                                )}
                              />
                              <span className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    "line-clamp-2 break-words",
                                    task.status === "done" &&
                                      "text-[var(--i-muted)]",
                                  )}
                                >
                                  {task.title}
                                </span>
                                {task.span ? (
                                  <span className="block text-[11px] tabular-nums text-[var(--i-faint)]">
                                    {task.span}
                                  </span>
                                ) : null}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[12px] text-[var(--i-faint)]">—</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[12.5px] text-[var(--i-muted)]">
                No tasks on {name.split(" ")[0]}&apos;s week.
              </p>
            )}
            <Link
              href={boardHref}
              className="mt-3 inline-block text-[12.5px] font-medium text-[var(--i-accent-text)] hover:underline"
            >
              Open {name.split(" ")[0]}&apos;s board →
            </Link>
          </td>
        </tr>
      ) : null}
    </>
  );
}
