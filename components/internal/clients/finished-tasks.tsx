"use client";

import { useMemo, useState, useTransition } from "react";
import {
  addFinishedTasks as addFinishedTasksAction,
  leaveOutTasks as leaveOutTasksAction,
} from "@/app/internal/(dashboard)/clients/actions";
import { guarded } from "@/components/internal/guarded";
import {
  DELIVERABLE_KINDS,
  plural,
  type DeliverableKind,
} from "@/lib/internal/clients/schema";
import { useAfterSave } from "@/components/internal/clients/use-after-save";
import { Select } from "@/components/internal/select";
import { useToast } from "@/components/internal/toast";
import { Card, buttonClass, inputClass } from "@/components/internal/ui";
import { cn } from "@/lib/utils";

const addFinishedTasks = guarded(addFinishedTasksAction);
const leaveOutTasks = guarded(leaveOutTasksAction);

export type TickTask = {
  id: string;
  title: string;
  /** "Arindam, 22 December". */
  who: string;
  kind: DeliverableKind;
  tick: boolean;
  withClient: boolean;
  link: string | null;
};

type Pick = {
  on: boolean;
  kind: DeliverableKind;
  withClient: boolean;
  link: string;
};

/** Shown before "Show all". */
const FIRST = 8;

const STAGES = [
  { value: "live", label: "Live" },
  { value: "client", label: "With the client" },
] as const;

/**
 * Finished tasks that carry this client's tag and aren't pieces yet. The
 * ones that look like work the client gets start ticked; meetings and
 * planning don't. Nothing is added until a client manager presses Add.
 */
export function FinishedTasks({
  clientId,
  tasks,
  canLeaveOut,
}: {
  clientId: string;
  /** Ticked ones first. */
  tasks: readonly TickTask[];
  /** The "looked at" mark is there to save. */
  canLeaveOut: boolean;
}) {
  const toast = useToast();
  const afterSave = useAfterSave();
  const [changed, setChanged] = useState<Record<string, Partial<Pick>>>({});
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const pickOf = (task: TickTask): Pick => ({
    on: task.tick,
    kind: task.kind,
    withClient: task.withClient,
    link: task.link ?? "",
    ...changed[task.id],
  });
  const set = (id: string, change: Partial<Pick>) =>
    setChanged((current) => ({
      ...current,
      [id]: { ...current[id], ...change },
    }));

  const ticked = tasks.filter((task) => pickOf(task).on);
  const rest = tasks.filter((task) => !pickOf(task).on);
  const noLink = ticked.filter(
    (task) => !pickOf(task).withClient && !pickOf(task).link.trim(),
  ).length;
  const shown = useMemo(
    () => (all ? tasks : tasks.slice(0, FIRST)),
    [all, tasks],
  );
  const hiddenTicked = ticked.filter((task) => !shown.includes(task)).length;

  const add = () => {
    setError(null);
    start(async () => {
      const result = await addFinishedTasks(
        clientId,
        ticked.map((task) => {
          const pick = pickOf(task);
          return {
            id: task.id,
            kind: pick.kind,
            withClient: pick.withClient,
            link: pick.link,
          };
        }),
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("success", result.message ?? "Added");
      if (result.warning) toast("error", result.warning);
      setChanged({});
      afterSave();
    });
  };

  const leaveOut = () => {
    setError(null);
    start(async () => {
      const result = await leaveOutTasks(
        clientId,
        rest.map((task) => task.id),
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("success", result.message ?? "Left out");
      afterSave();
    });
  };

  return (
    <Card className="h-fit">
      <div className="px-5 pb-3 pt-4">
        <h2 className="text-[14.5px] font-medium">
          {plural(tasks.length, "finished task")} to check
        </h2>
        <p className="mt-0.5 text-[12.5px] text-[var(--i-muted)]">
          Tick what the client should see, then add it to their plan.
        </p>
      </div>
      <fieldset disabled={busy} className="m-0 min-w-0 border-0 p-0">
        <ul className="divide-y divide-[var(--i-line)] border-y border-[var(--i-line)]">
          {shown.map((task) => {
            const pick = pickOf(task);
            const id = `finished-${task.id}`;
            return (
              <li key={task.id} className="px-5 py-2.5">
                <div className="flex items-start gap-3">
                  <input
                    id={id}
                    type="checkbox"
                    checked={pick.on}
                    onChange={(event) =>
                      set(task.id, { on: event.target.checked })
                    }
                    className="mt-0.5 size-4 shrink-0 accent-[var(--i-ink)]"
                  />
                  <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                    <span
                      className={cn(
                        "block text-[13.5px] leading-snug [overflow-wrap:anywhere]",
                        !pick.on && "text-[var(--i-ink-2)]",
                      )}
                    >
                      {task.title}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-[var(--i-muted)]">
                      {task.who}
                    </span>
                  </label>
                </div>
                {pick.on ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-7">
                    <Select<DeliverableKind>
                      size="sm"
                      aria-label={`Kind of piece: ${task.title}`}
                      value={pick.kind}
                      onChange={(kind) => set(task.id, { kind })}
                      options={DELIVERABLE_KINDS}
                      className="w-[7.75rem]"
                    />
                    <Select<"live" | "client">
                      size="sm"
                      aria-label={`Where it is: ${task.title}`}
                      value={pick.withClient ? "client" : "live"}
                      onChange={(stage) =>
                        set(task.id, { withClient: stage === "client" })
                      }
                      options={STAGES}
                      className="w-[8.25rem]"
                    />
                    {pick.withClient ? null : (
                      <input
                        type="url"
                        inputMode="url"
                        maxLength={1000}
                        aria-label={`Live link: ${task.title}`}
                        value={pick.link}
                        onChange={(event) =>
                          set(task.id, { link: event.target.value })
                        }
                        placeholder="Paste the live link"
                        className={cn(
                          inputClass("sm"),
                          "w-auto min-w-[8rem] flex-1 basis-32",
                        )}
                      />
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="space-y-2 px-5 py-3">
        {tasks.length > FIRST ? (
          <button
            type="button"
            onClick={() => setAll((current) => !current)}
            className="text-[12.5px] text-[var(--i-ink-2)] underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]"
          >
            {all
              ? "Show fewer"
              : `Show all ${tasks.length}${hiddenTicked ? ` (${hiddenTicked} more ticked)` : ""}`}
          </button>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="text-[12.5px] text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        ) : noLink ? (
          <p className="text-[12.5px] text-[var(--i-muted)]">
            {noLink === 1
              ? "1 has no live link yet: it's"
              : `${noLink} have no live link yet: they're`}{" "}
            saved as approved, and {noLink === 1 ? "counts" : "count"} as live
            once you add it.
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canLeaveOut && rest.length ? (
            <button
              type="button"
              disabled={busy}
              onClick={leaveOut}
              className={buttonClass("ghost", "sm")}
            >
              Leave out the other {rest.length}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy || !ticked.length}
            onClick={add}
            className={buttonClass("primary", "sm")}
          >
            {busy
              ? "Saving…"
              : ticked.length
                ? `Add ${plural(ticked.length, "piece")}`
                : "Add pieces"}
          </button>
        </div>
      </div>
    </Card>
  );
}
