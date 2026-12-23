"use client";

import {
  startTransition,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "@/components/internal/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  CalendarRange,
  CaretDown,
  CheckCircle,
  Plus,
  Prohibit,
  Sparkle,
  UsersThree,
  X,
} from "@/components/internal/icons";
import {
  StatusPicker,
  StatusPill,
  TonePill,
} from "@/components/internal/tasks/status-pill";
import {
  addTasks as addTasksAction,
  editTask as editTaskAction,
  leaveTask as leaveTaskAction,
  removeTask as removeTaskAction,
  setDeliverableDay as setDeliverableDayAction,
} from "@/app/internal/(dashboard)/tasks/actions";
import { cn } from "@/lib/utils";
import {
  buttonClass,
  inputClass,
  textareaClass,
} from "@/components/internal/ui";
import { DateField } from "@/components/internal/pickers";
import { Select } from "@/components/internal/select";
import {
  Label,
  Segmented,
  TeamDialog,
  useTeamAction,
} from "@/components/internal/team/kit";
import { forSelectOptions } from "@/components/internal/tasks/for-options";
import { TaskNote } from "@/components/internal/tasks/task-note";
import {
  PriorityMark,
  PriorityPicker,
} from "@/components/internal/tasks/priority";
import { WithPicker } from "@/components/internal/tasks/with-picker";
import {
  cardAnnouncements,
  dragHandlers,
  underPointer,
  useCardSensors,
} from "@/components/internal/tasks/drag";
import {
  addDays,
  cardOrder,
  daysApart,
  doneSpan,
  earliestCardDay,
  movedSpan,
  onDay,
  spanLabel,
  type CalendarCard,
  type Span,
} from "@/lib/internal/tasks/calendar";
import {
  DEFAULT_PRIORITY,
  MAX_RANGE_DAYS,
  NEW_TASK_STATUS,
  STUDIO_LINK,
  TASK_PRIORITIES,
  TASK_STATUSES,
  suggestLink,
  type LinkOption,
  type TaskPriority,
  type TaskStatus,
  type Teammate,
} from "@/lib/internal/tasks/shared";
import { guarded } from "@/components/internal/guarded";

// A save that never reached the server answers { ok: false } here, so the open form stays (guarded).
const addTasks = guarded(addTasksAction);
const editTask = guarded(editTaskAction);
const leaveTask = guarded(leaveTaskAction);
const removeTask = guarded(removeTaskAction);
const setDeliverableDay = guarded(setDeliverableDayAction);

/* The week calendar: a column per day, a card per task, the way the old
   tracker looked. Your own cards: "+ New task" on a day, click the pill to
   change the status, click the card to edit, drag it to another day (it
   lands there at once; the save follows). A task that runs over several
   days is one card across them, in a strip under the dates (above the
   days, on narrower screens); dragging it moves the whole run by as many
   days as it's dragged. Your open client deliverables drag too: the day they land on
   becomes their due date. On someone else's week, the same for whoever may
   give them tasks and change their cards (lib/internal/tasks/access.ts). */

const weekdayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  timeZone: "UTC",
});
const fullFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
/** "17 Nov" */
const shortDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function at(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

/** "- item", "• item", "1. item", "[x] item" → "item". */
function cleanPasted(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line.replace(/^\s*(?:[-*•–]|\d+[.)]|\[[ xX]?\])\s*/, "").trim(),
    )
    .filter(Boolean);
}

export function WeekCalendar({
  days,
  today,
  cards,
  tray,
  options,
  own,
  canAdd: mayAdd = own,
  person,
  who,
  team = [],
}: {
  days: string[];
  today: string;
  cards: CalendarCard[];
  tray: CalendarCard[];
  options: LinkOption[];
  /** The viewer's own week: they can add, edit and move cards. */
  own: boolean;
  /** May add cards to this week (own, or giving the person tasks). */
  canAdd?: boolean;
  /** Whose week it is, when it isn't the viewer's: new cards go to them. */
  person?: { email: string; name: string };
  /** Whose week it is (lowercase email), own or not. */
  who: string;
  /** Everyone active on the team list: who a task can be shared with. */
  team?: Teammate[];
}) {
  const { run } = useTeamAction();
  const sensors = useCardSensors();
  /** The card being dragged. */
  const [lifted, setLifted] = useState<CalendarCard | null>(null);
  /** The "No day yet" strip, folded away or open. */
  const [trayOpen, setTrayOpen] = useState(true);
  /**
   * Cards changed here and still saving: dropped on other days, or given a
   * status (Done can move a card too: to the day it was finished). They show
   * so at once; a failed save puts them back.
   */
  const [changed, change] = useOptimistic<
    Record<string, Change>,
    { key: string; change: Change }
  >({}, (state, next) => ({
    ...state,
    [next.key]: { ...state[next.key], ...next.change },
  }));
  /** The day a task over several days was picked up on, while it's dragged. */
  const picked = useRef<string | null>(null);
  const earliest = earliestCardDay(today);
  const first = days[0];
  const last = days[days.length - 1];
  const movable = [...cards, ...tray].some((card) => canMove(card, own));
  const isMoved = (card: CalendarCard) => Boolean(changed[keyOf(card)]?.days);

  /** A card as it is with its unsaved changes: a task over several days sits on its first day in the week. */
  const current = (card: CalendarCard): CalendarCard => {
    const { days: to, status } = changed[keyOf(card)] ?? {};
    let next = card;
    if (status && next.kind === "task") next = { ...next, status };
    if (to) {
      const start = to.from ?? to.to;
      next =
        next.kind === "task"
          ? {
              ...next,
              range: to.from ? { from: to.from, to: to.to } : null,
              day: start < first ? first : start,
            }
          : { ...next, day: to.to };
    }
    return next;
  };
  const inWeek = (card: CalendarCard) =>
    card.kind === "task" && card.range
      ? card.range.from <= last && card.range.to >= first
      : !!card.day && card.day >= first && card.day <= last;
  // A tray card moved onto a day (or ticked Done) leaves the tray for the week.
  const shown = [...cards, ...tray.filter(isMoved)]
    .map(current)
    .filter(inWeek)
    .sort(cardOrder);
  const waiting = tray.filter((card) => !isMoved(card)).map(current);
  /** Tasks over several days: one card across their days, in the strip. */
  const runs = shown.filter((card) => card.kind === "task" && card.range);
  const single = shown.filter((card) => !(card.kind === "task" && card.range));

  /** Where a card's days go when it's dropped on `day` (a run of days keeps its length). */
  const landing = (card: CalendarCard, day: string): Moved =>
    card.kind === "task"
      ? movedSpan(
          card.range,
          card.day,
          day,
          !!card.day && days.includes(card.day),
        )
      : { from: null, to: day };

  /** Whether a card may go on a day: the viewer may move it, no day is too far back, and done work can't be finished ahead. */
  const fits = (card: CalendarCard | null, day: string) => {
    if (!card || !canMove(card, own) || card.day === day) return false;
    const { from, to } = landing(card, day);
    return (
      (from ?? to) >= earliest &&
      !(card.kind === "task" && card.status === "done" && to > today)
    );
  };

  /**
   * The day a card is picked up on: for a task across several days side by
   * side, the day under the pointer (so it moves by as many days as it's
   * dragged); else its own day.
   */
  const pickedDay = (card: CalendarCard, event: Event | null) => {
    if (card.kind !== "task" || !card.range || !card.day || !event)
      return card.day;
    const point =
      "touches" in event
        ? (event as TouchEvent).touches[0]
        : (event as MouseEvent);
    if (!point) return card.day;
    const under = days.find((day) => {
      const rect = document
        .querySelector(`[data-day="${day}"]`)
        ?.getBoundingClientRect();
      return (
        rect &&
        point.clientX >= rect.left &&
        point.clientX <= rect.right &&
        point.clientY >= rect.top &&
        point.clientY <= rect.bottom
      );
    });
    return under && under >= card.day && under <= card.range.to
      ? under
      : card.day;
  };

  const drop = ({ active, over }: DragEndEvent) => {
    setLifted(null);
    const dragged = active.data.current?.card as CalendarCard | undefined;
    const card =
      dragged?.kind === "task"
        ? { ...dragged, day: picked.current ?? dragged.day }
        : dragged;
    picked.current = null;
    const day = typeof over?.id === "string" ? over.id : null;
    if (!card || !day || !fits(card, day)) return;
    const to = landing(card, day);
    run(() => {
      change({ key: keyOf(card), change: { days: to } });
      // A deliverable's day is its due date; a task's is the day it's on (its last, with its first, when it runs over several).
      return card.kind === "deliverable"
        ? setDeliverableDay(card.id, day, card.day ?? "")
        : // `from` goes even when it's null: a one-day card stays one day, even if
          // a first day is kept from before (a run marked done early). The server
          // writes nothing for it when the task had no first day anyway.
          editTask(card.id, { day: to.to, from: to.from });
    });
  };

  /** A status picked on a card shows at once; Done also puts it on the day it was finished, as the save will. */
  const setStatus = (card: CalendarCard, status: TaskStatus) => {
    if (card.kind !== "task") return;
    const finishing = status === "done" && card.status !== "done";
    run(() => {
      change({
        key: keyOf(card),
        change: {
          status,
          ...(finishing ? { days: doneSpan(card.range, card.day, today) } : {}),
        },
      });
      return editTask(card.id, { status });
    });
  };

  const titleOf = (id: string | number) =>
    [...shown, ...waiting].find((card) => dragId(card) === id)?.title;
  const announcements = cardAnnouncements(titleOf, (id) =>
    typeof id === "string" ? fullFormat.format(at(id)) : undefined,
  );

  const card = (item: CalendarCard, showDay = false, compact = false) => (
    <Card
      card={item}
      compact={compact}
      own={own}
      who={who}
      team={team}
      options={options}
      today={today}
      showDay={showDay}
      movable
      lifted={lifted}
      onStatus={(status) => setStatus(item, status)}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={underPointer}
      accessibility={{ announcements }}
      onDragStart={({ active, activatorEvent }) => {
        const dragged =
          (active.data.current?.card as CalendarCard | undefined) ?? null;
        picked.current = dragged && pickedDay(dragged, activatorEvent);
        setLifted(
          dragged?.kind === "task"
            ? { ...dragged, day: picked.current }
            : dragged,
        );
      }}
      onDragCancel={() => {
        picked.current = null;
        setLifted(null);
      }}
      onDragEnd={drop}
    >
      <div className="space-y-3">
        {waiting.length ? (
          <section
            aria-label="No day yet"
            className="rounded-xl bg-[var(--i-sunken)] ring-1 ring-[var(--i-line)]"
          >
            <button
              type="button"
              aria-expanded={trayOpen}
              onClick={() => setTrayOpen(!trayOpen)}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[12.5px]"
            >
              <CaretDown
                size={14}
                className={cn(
                  "shrink-0 text-[var(--i-muted)] transition-transform",
                  !trayOpen && "-rotate-90",
                )}
              />
              <span className="font-medium text-[var(--i-ink-2)]">
                No day yet, or from earlier
              </span>
              <span className="rounded-full bg-[var(--i-hover)] px-1.5 text-[11px] leading-[17px] tabular-nums text-[var(--i-muted)]">
                {waiting.length}
              </span>
              {movable && trayOpen ? (
                <span className="ml-auto text-[12px] text-[var(--i-faint)]">
                  Drag one onto a day
                </span>
              ) : null}
            </button>
            {trayOpen ? (
              // One row that scrolls sideways, so the week stays near the top:
              // the cards all one height, no bar under them, and the last one
              // in view fading out to say there are more.
              <ul className="internal-no-bar flex gap-2 overflow-x-auto px-2 pb-2.5 [mask-image:linear-gradient(to_right,black_calc(100%-56px),transparent)]">
                {waiting.map((item) => (
                  <li
                    key={keyOf(item)}
                    className="grid w-[250px] shrink-0 last:mr-12"
                  >
                    {card(item, true)}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {/* One panel for the week. Wide screens: seven columns, with the tasks
            over several days in a strip under the dates, each across its days.
            Narrower: a row per day (the columns would be too thin to read) and
            that strip as a row above them, never sideways scrolling. */}
        <div className="overflow-hidden rounded-xl bg-[var(--i-sunken)] ring-1 ring-[var(--i-line)]">
          <div className="xl:grid xl:grid-cols-7 xl:grid-rows-[auto_auto_1fr]">
            {runs.length ? (
              <section
                aria-label="Over several days"
                className="flex min-w-0 flex-col gap-1.5 p-2 sm:flex-row sm:gap-3 xl:relative xl:z-10 xl:col-[1/-1] xl:row-start-2 xl:block xl:p-0 xl:pb-1.5"
              >
                <h3 className="px-1.5 pt-1 text-[12px] text-[var(--i-muted)] sm:w-20 sm:shrink-0 xl:hidden">
                  Several days
                </h3>
                <ul className="grid min-w-0 flex-1 items-start gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:auto-rows-min xl:grid-flow-row-dense xl:grid-cols-7 xl:gap-x-0 xl:gap-y-1">
                  {runs.map((item) => {
                    const range = item.kind === "task" ? item.range : null;
                    const from = days.indexOf(item.day ?? first);
                    const to =
                      range && range.to < last
                        ? days.indexOf(range.to)
                        : days.length - 1;
                    return (
                      <li
                        key={keyOf(item)}
                        style={
                          {
                            "--start": from + 1,
                            "--span": to - from + 1,
                          } as CSSProperties
                        }
                        className="min-w-0 xl:mx-1.5 xl:[grid-column:var(--start)/span_var(--span)]"
                      >
                        {card(item, false, true)}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
            {days.map((day, index) => {
              const list = single.filter((item) => item.day === day);
              const canAdd = mayAdd && day >= earliest;
              return (
                <DayColumn
                  key={day}
                  day={day}
                  index={index}
                  below={runs.length > 0}
                  today={today}
                  lifted={lifted}
                  fits={fits(lifted, day)}
                >
                  {list.length ? (
                    <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-1">
                      {list.map((item) => (
                        <li key={dragId(item)}>{card(item)}</li>
                      ))}
                    </ul>
                  ) : null}
                  {/* The day's cards, then the slot for a new one under them.
                      With a mouse, on the wide week, the slot shows on today
                      and on the day being pointed at (or typed in), so seven
                      of them don't line up across the week. */}
                  {canAdd ? (
                    <div
                      className={cn(
                        "transition-opacity duration-150",
                        day !== today &&
                          "xl:[@media(hover:hover)]:opacity-0 xl:[@media(hover:hover)]:focus-within:opacity-100 xl:[@media(hover:hover)]:has-[textarea]:opacity-100 xl:[@media(hover:hover)]:group-hover/day:opacity-100",
                      )}
                    >
                      <AddCard
                        day={day}
                        today={today}
                        options={options}
                        person={person}
                        who={who}
                        team={team}
                      />
                    </div>
                  ) : null}
                  {!list.length &&
                  !canAdd &&
                  !runs.some((item) => onDay(item, day)) ? (
                    <p className="px-1.5 py-1 text-[12px] text-[var(--i-faint)]">
                      Nothing.
                    </p>
                  ) : null}
                </DayColumn>
              );
            })}
          </div>
        </div>
      </div>

      {/* The lifted card follows the pointer; its place stays faded until it's dropped. */}
      <DragOverlay dropAnimation={null}>
        {lifted ? <LiftedCard card={lifted} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

/**
 * A day of the week, and a place to drop cards while one is dragged. On wide
 * screens it's a column whose three rows line up with the others': the date,
 * the strip of tasks over several days (drawn across the columns), its cards.
 */
function DayColumn({
  day,
  index,
  below,
  today,
  lifted,
  fits,
  children,
}: {
  day: string;
  /** Its place in the week, from 0 (Monday). */
  index: number;
  /** The strip of tasks over several days sits above it, on narrower screens. */
  below: boolean;
  today: string;
  lifted: CalendarCard | null;
  /** The dragged card may land here. */
  fits: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: day });
  const isToday = day === today;
  const target = isOver && fits;
  return (
    <section
      ref={setNodeRef}
      data-day={day}
      aria-label={fullFormat.format(at(day))}
      aria-current={isToday ? "date" : undefined}
      style={{ "--column": index + 1 } as CSSProperties}
      className={cn(
        "group/day flex min-w-0 flex-col gap-1.5 border-[var(--i-line)] p-2 transition-[background-color,opacity,box-shadow] duration-150 sm:flex-row sm:gap-3",
        "xl:row-[1/4] xl:grid xl:min-h-[18rem] xl:gap-0 xl:p-0 xl:[grid-column:var(--column)] xl:[grid-template-rows:subgrid]",
        (index > 0 || below) && "border-t xl:border-t-0",
        index > 0 && "xl:border-l",
        isToday && !target && "bg-orange-50/60 dark:bg-orange-500/[0.05]",
        target &&
          "bg-[var(--i-accent-soft)] shadow-[inset_0_0_0_1px_var(--i-accent)]",
        // While a card is dragged, days it can't go on step back.
        lifted && !fits && lifted.day !== day && "opacity-45",
      )}
    >
      <h3 className="flex items-center gap-2 px-1.5 pt-1 sm:w-20 sm:shrink-0 sm:self-start xl:w-auto xl:self-auto xl:justify-between xl:px-3 xl:pb-1.5 xl:pt-2.5">
        <span
          className={cn(
            "text-[12px]",
            isToday
              ? "font-medium text-[var(--i-accent-text)]"
              : "text-[var(--i-muted)]",
          )}
        >
          {weekdayFormat.format(at(day))}
        </span>
        {/* Every date sits in the same round slot, so all the days line up. */}
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-[13px] font-medium tabular-nums",
            isToday && "bg-[var(--i-accent)] text-white",
          )}
        >
          {dateFormat.format(at(day))}
        </span>
      </h3>
      {/* Wide screens: as tall as the strip of tasks over several days, which is drawn over it. */}
      <div aria-hidden className="hidden xl:block" />
      <div className="min-w-0 flex-1 space-y-1.5 xl:px-1.5 xl:pb-1.5">
        {children}
      </div>
    </section>
  );
}

/**
 * "+ New task" at the bottom of a day: the task, an optional note for whoever
 * checks it, anyone it's shared with, more days for work that runs over
 * several (the day is the first), what it's for and its priority, then
 * Save, which closes the box. Enter in the task moves to the
 * note; ⌘/Ctrl+Enter saves from either. Pasting a list lines up one task per line. On My day
 * the box has a Day at the top, for work that belongs to another day (last
 * night's, entered after midnight).
 */
export function AddCard({
  day,
  today,
  options,
  open: startOpen = false,
  inline = false,
  person,
  who,
  team = [],
  onDayChange,
}: {
  day: string;
  today: string;
  options: LinkOption[];
  /**
   * Picking a day moves the whole list to it (My day), instead of only
   * choosing where the new tasks go: `day` is then the day being shown.
   */
  onDayChange?: (day: string) => void;
  /** Start with the box open, with a Day to pick at the top (My day). */
  open?: boolean;
  /** With open: one row (what, for, day, save), for a wide card. */
  inline?: boolean;
  /** Giving someone else tasks: they go on this person's week, Not started. */
  person?: { email: string; name: string };
  /** Whose the new tasks are (lowercase email): not offered as someone to share with. */
  who: string;
  /** Everyone active on the team list: who the tasks can be shared with. */
  team?: Teammate[];
}) {
  const { pending, run } = useTeamAction();
  const [open, setOpen] = useState(startOpen);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [noting, setNoting] = useState(false);
  /** A pasted list: one task per line, saved together. */
  const [list, setList] = useState<string[]>([]);
  const [link, setLink] = useState(STUDIO_LINK);
  const [picked, setPicked] = useState(false);
  const [priority, setPriority] = useState<TaskPriority>(DEFAULT_PRIORITY);
  /** What the new tasks save as: Not started unless another is picked (giving someone a task, always Not started). */
  const [status, setStatus] = useState<TaskStatus>(NEW_TASK_STATUS);
  /** Who the tasks are shared with: on their lists too. */
  const [sharedWith, setSharedWith] = useState<string[]>([]);
  /** Work that runs over several days: the last of them ("" for just the one). */
  const [until, setUntil] = useState("");
  /** The day the tasks go on: the box's own, unless another is picked. */
  const [ownDay, setOwnDay] = useState(day);
  const on = onDayChange ? day : ownDay;
  /** Where "Back to …" goes: today when the list follows the picked day. */
  const home = onDayChange ? today : day;
  const setOn = (next: string) => {
    // Work over several days whose first day moves onto or past its last keeps
    // its length (the last day moves with it), rather than quietly becoming one day.
    if (until && until <= next) setUntil(addDays(until, daysApart(on, next)));
    if (onDayChange) onDayChange(next);
    else setOwnDay(next);
  };
  const moved = on !== home;
  const panel = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const choices = useMemo(() => forSelectOptions(options), [options]);
  const suggestion =
    !picked && text.trim().length > 3 ? suggestLink(text, options) : null;
  const ahead = on > today;
  const spans = until > on;
  /** A last day picked that's no longer after the first (the day changed some other way, e.g. Back): Save waits for a fix. */
  const stale = until !== "" && !spans;
  /** Done is for work that's finished: not on a day (or a last day) still ahead. */
  const doneAhead = status === "done" && (spans ? until : on) > today;
  const saveAs =
    TASK_STATUSES.find((option) => option.value === status)?.label ??
    "Not started";
  const firstName = person ? person.name.split(/[\s@]/)[0] : "";
  const several = list.length > 0;
  const empty = !several && !text.trim() && !note.trim();

  const reset = () => {
    setText("");
    setNote("");
    setNoting(false);
    setList([]);
    setLink(STUDIO_LINK);
    setPicked(false);
    setPriority(DEFAULT_PRIORITY);
    setStatus(NEW_TASK_STATUS);
    setSharedWith([]);
    setUntil("");
  };

  const close = () => {
    reset();
    if (!onDayChange) setOwnDay(day);
    if (!startOpen) setOpen(false);
  };

  const save = () => {
    const items = several
      ? list.map((title) => ({ title, link, priority }))
      : [{ title: text.trim(), notes: note.trim(), link, priority }];
    if (!items.some((item) => item.title) || stale || doneAhead) return;
    run(
      () =>
        addTasks(on, items, {
          ...(person ? { email: person.email } : {}),
          status: person ? NEW_TASK_STATUS : status,
          ...(sharedWith.length ? { with: sharedWith } : {}),
          ...(spans ? { until } : {}),
        }),
      () => {
        // Saved: the box closes back to "+ New" (My day's box stays, empty, for the next one).
        // In the action's transition, so the box goes as the new card shows up.
        startTransition(() => {
          if (startOpen) {
            reset();
            box.current?.focus();
          } else close();
        });
      },
    );
  };

  const keys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      if (!startOpen) close();
      return;
    }
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      save();
    } else if (event.currentTarget === box.current) {
      event.preventDefault();
      if (!text.trim()) return;
      if (noteBox.current) noteBox.current.focus();
      else setNoting(true);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--i-line)] px-2 py-1.5 text-[12.5px] text-[var(--i-faint)] transition-colors hover:border-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
      >
        <Plus size={13} /> New task
      </button>
    );
  }

  const dayPicker = (
    <DateField
      value={on}
      onChange={(next) => setOn(next || home)}
      min={earliestCardDay(today)}
      required
      aria-label="Day these tasks are for"
      className={cn(
        "w-auto px-2 text-[12.5px]",
        inline ? "h-8" : "h-7",
        moved && "border-[var(--i-accent)] text-[var(--i-accent-text)]",
      )}
    />
  );

  const movedNote = moved ? (
    <>
      <span>
        {shortFormat.format(at(on))}, not{" "}
        {home === today ? "today" : shortFormat.format(at(home))}
      </span>
      <button
        type="button"
        onClick={() => setOn(home)}
        className="text-[var(--i-faint)] underline hover:text-[var(--i-ink)]"
      >
        Back to {home === today ? "today" : shortFormat.format(at(home))}
      </button>
    </>
  ) : null;

  const pastedList = (
    <div className="rounded-md bg-[var(--i-sunken)] px-2 py-1.5 text-[12px]">
      <p className="flex items-center justify-between gap-2 text-[var(--i-muted)]">
        {list.length} tasks
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setList([])}
          className="text-[var(--i-faint)] hover:text-[var(--i-ink)]"
        >
          Clear
        </button>
      </p>
      <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
        {list.map((title, index) => (
          <li key={index} className="truncate">
            {title}
          </li>
        ))}
      </ul>
    </div>
  );

  const textBox = (
    <input
      ref={box}
      autoFocus
      value={text}
      disabled={pending}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={keys}
      onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
        const pasted = event.clipboardData.getData("text");
        if (!/\r?\n/.test(pasted.trim())) return;
        event.preventDefault();
        setList(cleanPasted(pasted).slice(0, 30));
        setText("");
      }}
      maxLength={200}
      placeholder={
        person
          ? `A task for ${firstName}`
          : ahead
            ? "What's planned?"
            : "What did you do?"
      }
      title="Paste a list to add several at once."
      aria-label={`New task on ${fullFormat.format(at(on))}`}
      className={cn(
        inputClass("sm"),
        inline && "min-w-[12rem] flex-1 basis-52",
      )}
    />
  );

  const noteField = noting ? (
    <textarea
      ref={noteBox}
      autoFocus
      value={note}
      disabled={pending}
      onChange={(event) => setNote(event.target.value)}
      onKeyDown={keys}
      rows={inline ? 2 : 3}
      maxLength={4000}
      placeholder="Context for whoever checks it"
      aria-label="Note"
      className={cn(
        textareaClass,
        "resize-none px-2 py-1.5 text-[12.5px] leading-snug",
      )}
    />
  ) : (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => setNoting(true)}
      className="flex items-center gap-1 px-0.5 text-[11.5px] text-[var(--i-faint)] hover:text-[var(--i-ink)]"
    >
      <Plus size={11} /> Add a note
    </button>
  );

  const linkPicker = (
    <Select
      aria-label="For"
      size={inline ? "sm" : "xs"}
      value={link}
      onChange={(value) => {
        setLink(value);
        setPicked(true);
      }}
      options={choices}
      className={inline ? "w-full sm:w-48" : "w-full"}
    />
  );

  const peoplePicker = (
    <WithPicker
      team={team}
      value={sharedWith}
      onChange={setSharedWith}
      exclude={[who]}
      disabled={pending}
    />
  );

  // Work that runs over several days sits on each of them: nothing to move along day by day.
  const daysField = until ? (
    <span
      className={cn(
        "flex flex-wrap items-center gap-1 text-[11.5px]",
        stale ? "text-rose-600 dark:text-rose-400" : "text-[var(--i-muted)]",
      )}
      title={stale ? "Pick a last day after the first" : undefined}
    >
      <CalendarRange size={11} className="shrink-0 text-[var(--i-faint)]" />
      Until
      <DateField
        value={until}
        onChange={setUntil}
        min={addDays(on, 1)}
        max={addDays(on, MAX_RANGE_DAYS - 1)}
        disabled={pending}
        aria-label="Last day"
        className="h-7 w-auto px-2 text-[12px]"
      />
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setUntil("")}
        aria-label="Just this day"
        title="Just this day"
        className="rounded p-0.5 text-[var(--i-faint)] hover:text-[var(--i-ink)]"
      >
        <X size={12} />
      </button>
    </span>
  ) : (
    <button
      type="button"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => setUntil(addDays(on, 1))}
      title="For work that runs over several days: it shows on each of them"
      className="flex items-center gap-1 px-0.5 text-[11.5px] text-[var(--i-faint)] hover:text-[var(--i-ink)]"
    >
      <Plus size={11} /> More days
    </button>
  );

  const priorityPicker = (
    <PriorityPicker
      value={priority}
      onChange={setPriority}
      size={inline ? "sm" : "xs"}
      disabled={pending}
    />
  );

  // Giving someone a task: it's theirs to start, so no status to pick.
  const statusPicker = person ? null : (
    <span
      className="inline-flex shrink-0 items-center"
      title={doneAhead ? "Done work can't be on a day still ahead" : undefined}
    >
      <StatusPicker
        status={status}
        onChange={setStatus}
        label={`New task status: ${saveAs}`}
      />
    </span>
  );

  const suggestionChip =
    suggestion && suggestion.value !== link ? (
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          setLink(suggestion.value);
          setPicked(true);
          box.current?.focus();
        }}
        className={cn(
          "flex items-center gap-1 rounded-md bg-[var(--i-accent-soft)] px-2 py-1 text-left text-[11.5px] text-[var(--i-accent-text)]",
          inline ? "max-w-full" : "w-full",
        )}
      >
        <Sparkle size={11} weight="fill" className="shrink-0" />
        <span className="truncate">For {suggestion.label}?</span>
      </button>
    ) : null;

  const buttons = (
    <>
      {!startOpen || !empty || moved ? (
        <button
          type="button"
          onClick={close}
          className={cn(
            buttonClass("ghost", "sm"),
            !startOpen && "flex-1 px-1",
          )}
        >
          {startOpen ? "Clear" : "Cancel"}
        </button>
      ) : null}
      <button
        type="button"
        onClick={save}
        disabled={pending || stale || doneAhead || (!several && !text.trim())}
        title={
          stale
            ? "Pick a last day after the first"
            : doneAhead
              ? "Done work can't be on a day still ahead"
              : `Saves as ${saveAs}`
        }
        className={cn(
          buttonClass("primary", "sm"),
          !startOpen && "flex-1 px-1",
        )}
      >
        {pending ? "Saving…" : several ? `Save ${list.length}` : "Save"}
      </button>
    </>
  );

  // My day: one row (what, for, day, save); the note and hints open under it.
  if (inline) {
    return (
      <div ref={panel} className="space-y-1.5">
        {several ? pastedList : null}
        <div className="flex flex-wrap items-center gap-1.5">
          {several ? <span className="flex-1" /> : textBox}
          {linkPicker}
          {statusPicker}
          {priorityPicker}
          {dayPicker}
          {buttons}
        </div>
        {movedNote ? (
          <p className="flex flex-wrap items-center gap-x-2 px-0.5 text-[12px] text-[var(--i-muted)]">
            {movedNote}
          </p>
        ) : null}
        {several ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {peoplePicker}
            {daysField}
          </div>
        ) : noting ? (
          <>
            {noteField}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {peoplePicker}
              {daysField}
            </div>
          </>
        ) : text.trim() || sharedWith.length || until ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {noteField}
            {peoplePicker}
            {daysField}
          </div>
        ) : null}
        {suggestionChip}
      </div>
    );
  }

  return (
    <div
      ref={panel}
      onBlur={() => {
        // Clicking away from an empty box closes it; anything typed keeps it open.
        if (startOpen || !empty) return;
        setTimeout(() => {
          const focused = document.activeElement;
          // The For list and the people and priority menus open in a portal: still in the box.
          if (focused?.closest("[data-radix-popper-content-wrapper]")) return;
          if (!panel.current?.contains(focused)) setOpen(false);
        }, 150);
      }}
      className="space-y-1.5 rounded-lg bg-[var(--i-panel)] p-1.5 ring-1 ring-[var(--i-line)]"
    >
      {startOpen ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[var(--i-muted)]">
          <span>Day</span>
          {dayPicker}
          {movedNote}
        </div>
      ) : null}
      {several ? (
        <>
          {pastedList}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {peoplePicker}
            {daysField}
          </div>
        </>
      ) : (
        <>
          {textBox}
          {noting ? (
            <>
              {noteField}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {peoplePicker}
                {daysField}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {noteField}
              {peoplePicker}
              {daysField}
            </div>
          )}
        </>
      )}
      {linkPicker}
      {suggestionChip}
      <div className="flex items-center justify-between gap-1">
        {statusPicker ?? <span />}
        {priorityPicker}
      </div>
      <div className="flex items-center gap-1">{buttons}</div>
    </div>
  );
}

/** A card's id across kinds (a task and a deliverable may not share one). */
function keyOf(card: CalendarCard) {
  return `${card.kind}:${card.id}`;
}

/** One copy of a card: a task over several days has one on each, so the day tells them apart. */
function dragId(card: CalendarCard) {
  return `${keyOf(card)}@${card.day ?? "-"}`;
}

/** A card's days after a move: its last (`to`), and its first when it runs over several. */
type Moved = { from: string | null; to: string };

/** A card's unsaved change on the week: new days, a new status, or both. */
type Change = { days?: Moved; status?: TaskStatus };

/** Whether the viewer may edit, move or delete a card: the page says, else your own week's tasks. */
function canEdit(card: CalendarCard, own: boolean) {
  return card.kind === "task" && (card.editable ?? own);
}

/** Whether the viewer may drag a card to another day: tasks they may edit, and client deliverables the page marked. */
function canMove(card: CalendarCard, own: boolean) {
  return card.kind === "deliverable"
    ? card.editable === true
    : canEdit(card, own);
}

/**
 * The line under a card's title. Done cards keep just the tick by the title;
 * open ones show where they stand (yours: click to change). Top and Low
 * priority show (Medium is the default). Only client tags show (what syncs
 * to client pages); a Studio1 area shows when editing.
 */
function CardMeta({
  card,
  done,
  editable,
  onStatus,
}: {
  card: CalendarCard;
  done: boolean;
  editable: boolean;
  onStatus: (status: TaskStatus) => void;
}) {
  const taskStatus =
    card.kind === "task"
      ? TASK_STATUSES.find((option) => option.value === card.status)
      : undefined;
  const status = done ? null : card.kind === "task" && editable ? (
    <StatusPicker
      status={card.status}
      onChange={onStatus}
      label={`Status of ${card.title}`}
    />
  ) : (
    <span className="text-[11.5px] text-[var(--i-muted)]">
      {card.kind === "task" ? (
        <StatusPill status={card.status} small label={taskStatus?.label} />
      ) : (
        // A client piece or community task: the same pill as a task's, in its own colour.
        <TonePill tone={card.tone} label={card.status} small />
      )}
    </span>
  );
  const tag =
    card.tag && (card.kind !== "task" || card.client) ? (
      <span
        title={card.kind === "task" ? card.forLabel : card.tag}
        className={cn(
          "max-w-full truncate rounded px-1.5 py-0.5 text-[11px]",
          card.client
            ? "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300"
            : "bg-[var(--i-sunken)] text-[var(--i-muted)]",
        )}
      >
        {card.tag}
      </span>
    ) : null;
  const blocked =
    card.kind === "task" && card.blocked ? (
      <span title={card.reason} className="text-rose-600 dark:text-rose-300">
        <Prohibit size={13} />
      </span>
    ) : null;
  const priority =
    card.kind === "task" && card.priority !== "medium" ? (
      <PriorityMark priority={card.priority} />
    ) : null;
  if (!status && !tag && !blocked && !priority) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
      {priority}
      {status}
      {tag}
      {blocked}
    </div>
  );
}

/** The tick and title of a card. */
function CardTitle({ title, done }: { title: string; done: boolean }) {
  return (
    <>
      {done ? (
        <CheckCircle
          size={14}
          weight="fill"
          className="mt-px shrink-0 text-emerald-600 dark:text-emerald-400"
        />
      ) : null}
      <span className="line-clamp-3 min-w-0 break-words">{title}</span>
    </>
  );
}

/** The copy of a card that follows the pointer while it's dragged. */
function LiftedCard({ card }: { card: CalendarCard }) {
  const done = card.kind === "task" ? card.status === "done" : card.done;
  return (
    <article className="cursor-grabbing rounded-lg border border-[var(--i-line-strong)] bg-[var(--i-panel)] px-2.5 py-2 shadow-[0_12px_28px_-8px_rgb(0_0_0/0.3)] [transform:rotate(1.5deg)]">
      <p className="flex items-start gap-1.5 text-[13px] font-medium leading-snug">
        <CardTitle title={card.title} done={done} />
      </p>
      {card.kind === "task" && card.notes ? (
        <TaskNote text={card.notes} className="mt-1" />
      ) : null}
      <CardMeta card={card} done={done} editable={false} onStatus={() => {}} />
    </article>
  );
}

function Card({
  card: saved,
  own,
  who,
  team,
  options,
  today,
  showDay = false,
  movable = false,
  lifted = null,
  onStatus,
  className,
  compact = false,
}: {
  /** A slim one-line bar, for the strip of tasks over several days; the rest opens with the card. */
  compact?: boolean;
  card: CalendarCard;
  own: boolean;
  /** Whose week or day it's on (lowercase email). */
  who: string;
  team: Teammate[];
  options: LinkOption[];
  today: string;
  showDay?: boolean;
  /** On the week calendar: the viewer can drag it to another day. */
  movable?: boolean;
  /** The card being dragged: every copy of a task over several days fades with it. */
  lifted?: CalendarCard | null;
  /** A status picked on the card, when the page shows it (the week: Done can move the card); else the card shows it itself. */
  onStatus?: (status: TaskStatus) => void;
  /** Sizing from the list it's in (My day's rows stretch it to the row). */
  className?: string;
}) {
  const { run } = useTeamAction();
  /** A status picked on the card shows at once, while it saves. */
  const [card, showStatus] = useOptimistic(
    saved,
    (current, status: TaskStatus) =>
      current.kind === "task" ? { ...current, status } : current,
  );
  const [editing, setEditing] = useState(false);
  /** Bumped on each open: the editor starts again from the card, not a cancelled draft. */
  const [opened, setOpened] = useState(0);
  const editable = canEdit(card, own);
  const draggable = movable && canMove(card, own);
  const done = card.kind === "task" ? card.status === "done" : card.done;
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: dragId(card),
    data: { card },
    disabled: !draggable,
  });
  const range = card.kind === "task" ? card.range : null;
  /** In the tray: the day (or days) it was for, red once they're past and it's still owed. */
  const overdue =
    !!card.day &&
    card.day < today &&
    !done &&
    !(card.kind === "task" && card.status === "review");

  return (
    <article
      ref={setNodeRef}
      {...dragHandlers(listeners)}
      // Search results open the week at this card (FocusCard finds it by this).
      data-card={keyOf(card)}
      className={cn(
        "group rounded-lg border bg-[var(--i-panel)] shadow-[var(--i-shadow-sm)] transition-[border-color,opacity]",
        compact ? "flex items-center gap-2 px-2.5 py-1.5" : "px-2.5 py-2",
        card.kind === "task" && card.blocked
          ? "border-rose-200 dark:border-rose-500/30"
          : "border-[var(--i-line)]",
        (editable || draggable) && "hover:border-[var(--i-line-strong)]",
        // Hold to drag on a phone: no text selection or callout getting in the way.
        draggable &&
          "touch-manipulation select-none [-webkit-touch-callout:none] md:cursor-grab",
        (isDragging || (lifted && keyOf(lifted) === keyOf(card))) &&
          "opacity-40",
        className,
      )}
    >
      {editable ? (
        <button
          type="button"
          onClick={() => {
            setOpened((count) => count + 1);
            setEditing(true);
          }}
          className={cn(
            "flex w-full items-start gap-1.5 text-left text-[13px] font-medium leading-snug hover:text-[var(--i-accent-text)]",
            compact && "min-w-0 flex-1 [&_.line-clamp-3]:line-clamp-1",
            draggable && "md:cursor-grab",
          )}
        >
          <CardTitle title={card.title} done={done} />
        </button>
      ) : card.kind !== "task" && card.href ? (
        <Link
          href={card.href}
          className="flex items-start gap-1.5 text-[13px] font-medium leading-snug hover:text-[var(--i-accent-text)]"
        >
          <CardTitle title={card.title} done={done} />
        </Link>
      ) : (
        <p className="flex items-start gap-1.5 text-[13px] font-medium leading-snug">
          <CardTitle title={card.title} done={done} />
        </p>
      )}
      {compact ? (
        <>
          {card.kind === "task" ? (
            <span
              aria-label={
                TASK_STATUSES.find((option) => option.value === card.status)
                  ?.label
              }
              title={
                TASK_STATUSES.find((option) => option.value === card.status)
                  ?.label
              }
              className={cn(
                "size-2 shrink-0 rounded-full",
                card.status === "done"
                  ? "bg-emerald-500"
                  : card.status === "doing"
                    ? "bg-sky-500"
                    : card.status === "review"
                      ? "bg-violet-500"
                      : "bg-[var(--i-faint)]",
              )}
            />
          ) : null}
          {range ? (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-[var(--i-faint)]">
              <CalendarRange size={11} className="shrink-0" />
              {spanLabel(range)}
            </span>
          ) : null}
        </>
      ) : null}
      {!compact && card.kind === "task" && card.notes ? (
        <TaskNote text={card.notes} className="mt-1" />
      ) : null}
      {compact ? null : (
        <CardMeta
          card={card}
          done={done}
          editable={editable}
          onStatus={(status) =>
            onStatus
              ? onStatus(status)
              : run(() => {
                  showStatus(status);
                  return editTask(card.id, { status });
                })
          }
        />
      )}
      {/* One quiet line: the days it runs over, the day it was for, who gave it, who else is on it. */}
      {!compact &&
        (range ||
        (showDay && card.day) ||
        (card.kind === "task" && (card.from || card.withNames.length)) ? (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--i-faint)]">
            {range ? (
              <span
                title={`${done ? "Ran" : "Runs"} ${shortFormat.format(at(range.from))} to ${shortFormat.format(at(range.to))}`}
                className={cn(
                  "inline-flex items-center gap-1 tabular-nums",
                  showDay && overdue && "text-rose-600 dark:text-rose-400",
                )}
              >
                <CalendarRange size={11} className="shrink-0" />
                {spanLabel(range)}
              </span>
            ) : showDay && card.day ? (
              <span
                className={
                  overdue ? "text-rose-600 dark:text-rose-400" : undefined
                }
              >
                {card.day < today ? "Was for" : "For"}{" "}
                {shortDay.format(at(card.day))}
              </span>
            ) : null}
            {card.kind === "task" && card.from ? (
              <span>From {card.from}</span>
            ) : null}
            {card.kind === "task" && card.withNames.length ? (
              <span
                title="Shared: it's on each of their lists"
                className="inline-flex min-w-0 items-center gap-1"
              >
                <UsersThree size={11} className="shrink-0" />
                <span className="truncate">{card.withNames.join(", ")}</span>
              </span>
            ) : null}
          </p>
        ) : null)}
      {editable && card.kind === "task" ? (
        <EditCard
          key={opened}
          open={editing}
          onOpenChange={setEditing}
          card={card}
          options={options}
          today={today}
          team={team}
          // Shared with this person by someone else: they take themselves off rather than delete it for everyone.
          leaving={own && card.owner !== who}
        />
      ) : null}
    </article>
  );
}

function EditCard({
  open,
  onOpenChange,
  card,
  options,
  today,
  team,
  leaving,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  card: Extract<CalendarCard, { kind: "task" }>;
  options: LinkOption[];
  today: string;
  team: Teammate[];
  /** It's shared with the viewer: Delete takes them off instead. */
  leaving: boolean;
}) {
  const { pending, run } = useTeamAction();
  const start = () => ({
    title: card.title,
    notes: card.notes,
    link: card.link,
    status: card.status as TaskStatus,
    priority: card.priority,
    people: card.people,
    // The day it's on (the first, for a task over several days) and, for one over several, the last.
    day: card.range?.from ?? card.day ?? "",
    until: card.range?.to ?? "",
  });
  const [form, setForm] = useState(start);
  const [confirming, setConfirming] = useState(false);
  const choices = useMemo(
    () => forSelectOptions(options, { value: card.link, label: card.forLabel }),
    [options, card.link, card.forLabel],
  );

  const close = () => {
    setConfirming(false);
    onOpenChange(false);
  };

  const save = () => {
    const patch: Record<string, unknown> = {};
    if (form.title.trim() !== card.title) patch.title = form.title;
    if (form.notes.trim() !== card.notes) patch.notes = form.notes;
    if (form.link !== card.link) patch.link = form.link;
    if (form.status !== card.status) patch.status = form.status;
    if (form.priority !== card.priority) patch.priority = form.priority;
    if ([...form.people].sort().join() !== [...card.people].sort().join())
      patch.with = form.people;
    // `day` is the last day (the one it's due, or was finished), `from` the first when there are several.
    const was: Span | null = card.range;
    const last = was?.to ?? card.day;
    if (form.day && form.until > form.day) {
      if (form.until !== last) patch.day = form.until;
      if (form.day !== was?.from) patch.from = form.day;
    } else {
      if (form.day && form.day !== last) patch.day = form.day;
      if (was) patch.from = null;
    }
    if (!Object.keys(patch).length) return close();
    run(() => editTask(card.id, patch), close);
  };

  return (
    <TeamDialog
      open={open}
      onOpenChange={(next) => {
        if (next) setForm(start());
        onOpenChange(next);
      }}
      title="Edit task"
      footer={
        <>
          {leaving ? (
            <button
              type="button"
              className={buttonClass("ghost")}
              disabled={pending}
              onClick={() => run(() => leaveTask(card.id), close)}
            >
              Take me off
            </button>
          ) : confirming ? (
            <button
              type="button"
              className={buttonClass("danger")}
              disabled={pending}
              onClick={() => run(() => removeTask(card.id), close)}
            >
              {card.people.length ? "Delete it for everyone" : "Delete it"}
            </button>
          ) : (
            <button
              type="button"
              className={buttonClass("ghost")}
              onClick={() => setConfirming(true)}
            >
              Delete…
            </button>
          )}
          <span className="flex-1" />
          <button
            type="button"
            className={buttonClass("ghost")}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            className={buttonClass("primary")}
            disabled={pending || !form.title.trim()}
            onClick={save}
          >
            Save
          </button>
        </>
      }
    >
      {/* A done card sits on the day it was finished: change it here, even once that week is over.
          A task over several days has a first and a last (for a done one, the day it was finished). */}
      {form.until ? (
        <Label
          label={form.status === "done" ? "Worked on" : "Days"}
          hint={
            form.status === "done" ? "to the day it was finished" : undefined
          }
          group
        >
          <div className="flex flex-wrap items-center gap-2">
            <DateField
              value={form.day}
              onChange={(day) => setForm({ ...form, day })}
              min={earliestCardDay(today)}
              max={addDays(form.until, -1)}
              required
              aria-label="First day"
              className="w-auto"
            />
            <span className="text-[12.5px] text-[var(--i-muted)]">to</span>
            <DateField
              value={form.until}
              onChange={(until) => setForm({ ...form, until })}
              min={form.day ? addDays(form.day, 1) : earliestCardDay(today)}
              max={
                form.status === "done"
                  ? today
                  : form.day
                    ? addDays(form.day, MAX_RANGE_DAYS - 1)
                    : undefined
              }
              required
              aria-label={form.status === "done" ? "Finished on" : "Last day"}
              className="w-auto"
            />
            <button
              type="button"
              onClick={() => setForm({ ...form, until: "" })}
              className="text-[12px] text-[var(--i-faint)] underline hover:text-[var(--i-ink)]"
            >
              Just one day
            </button>
          </div>
        </Label>
      ) : (
        <Label label={form.status === "done" ? "Finished on" : "Day"} group>
          <div className="flex flex-wrap items-center gap-2">
            <DateField
              value={form.day}
              onChange={(day) => setForm({ ...form, day })}
              min={earliestCardDay(today)}
              max={form.status === "done" ? today : undefined}
              aria-label={form.status === "done" ? "Finished on" : "Day"}
              className="w-auto"
            />
            {form.day ? (
              <button
                type="button"
                // A done one ran up to the day it was finished: it started earlier. An open one runs on from its day.
                onClick={() =>
                  setForm(
                    form.status === "done"
                      ? { ...form, day: addDays(form.day, -1), until: form.day }
                      : { ...form, until: addDays(form.day, 1) },
                  )
                }
                className="inline-flex items-center gap-1 text-[12px] text-[var(--i-faint)] hover:text-[var(--i-ink)]"
              >
                <Plus size={11} /> More days
              </button>
            ) : null}
          </div>
        </Label>
      )}
      <Label label="Task">
        <input
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
          maxLength={200}
          className={inputClass()}
        />
      </Label>
      <Label label="Notes" hint="optional">
        <textarea
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
          rows={3}
          maxLength={4000}
          placeholder="Context for whoever checks it"
          className={textareaClass}
        />
      </Label>
      <Label label="For" group>
        <Select
          aria-label="For"
          value={form.link}
          onChange={(link) => setForm({ ...form, link })}
          options={choices}
          className="w-full"
        />
      </Label>
      <Label label="Status" group>
        <Segmented
          label="Status"
          value={form.status}
          onChange={(status) => setForm({ ...form, status })}
          options={TASK_STATUSES.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
      </Label>
      <Label label="Priority" group>
        <Segmented
          label="Priority"
          value={form.priority}
          onChange={(priority) => setForm({ ...form, priority })}
          options={TASK_PRIORITIES.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
      </Label>
      {team.length && !leaving ? (
        <Label label="With" hint="shared: on their lists too" group>
          <WithPicker
            team={team}
            value={form.people}
            onChange={(people) => setForm({ ...form, people })}
            exclude={[card.owner]}
            variant="field"
          />
        </Label>
      ) : null}
    </TeamDialog>
  );
}

/** One day's cards as a plain list with the add box open (My day). */
export function DayList({
  day,
  today,
  cards,
  options,
  who,
  team = [],
  followDay = false,
}: {
  /** The day shown, and where new tasks go. */
  day: string;
  today: string;
  cards: CalendarCard[];
  options: LinkOption[];
  /** Whose day it is (lowercase email). */
  who: string;
  /** Everyone active on the team list: who a task can be shared with. */
  team?: Teammate[];
  /**
   * Picking a day in the box shows that day's cards: it goes in the page's
   * URL as ?day= (gone again for today), and the page loads that day.
   */
  followDay?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [moving, startMoving] = useTransition();
  const showDay = (next: string) => {
    const params = new URLSearchParams(window.location.search);
    if (next === today) params.delete("day");
    else params.set("day", next);
    const query = params.toString();
    startMoving(() =>
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      }),
    );
  };
  // The box on top, the cards under it; in a card with a set height (My day
  // on a wide screen) the cards scroll on their own. Open cards come first,
  // each row as tall as its tallest card; done ones (a title line each) go
  // under them, so a done card never sits beside an open one.
  const open = cards.filter(
    (card) => !(card.kind === "task" ? card.status === "done" : card.done),
  );
  const finished = cards.filter((card) =>
    card.kind === "task" ? card.status === "done" : card.done,
  );
  const grid = (list: CalendarCard[]) => (
    <ul className="grid gap-1.5 sm:grid-cols-2">
      {list.map((card) => (
        <li key={`${card.kind}:${card.id}`} className="min-w-0">
          <Card
            card={card}
            own
            who={who}
            team={team}
            options={options}
            today={today}
            className="h-full"
          />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-[var(--i-line)] p-3">
        <AddCard
          day={day}
          today={today}
          options={options}
          open
          inline
          who={who}
          team={team}
          onDayChange={followDay ? showDay : undefined}
        />
      </div>
      <div
        aria-busy={moving || undefined}
        className={cn(
          "min-h-0 flex-1 overflow-y-auto p-3 transition-opacity",
          moving && "opacity-50",
        )}
      >
        {cards.length ? (
          <div className="space-y-4">
            {open.length ? grid(open) : null}
            {finished.length ? (
              <section>
                {open.length ? (
                  <h3 className="px-1 pb-1.5 text-[12px] font-medium text-[var(--i-faint)]">
                    Done{" "}
                    <span className="tabular-nums">· {finished.length}</span>
                  </h3>
                ) : null}
                {grid(finished)}
              </section>
            ) : null}
          </div>
        ) : (
          <p className="px-1 py-2 text-[12.5px] text-[var(--i-faint)]">
            {day === today
              ? "Nothing here yet. Add what you work on as you go."
              : `Nothing on ${shortFormat.format(at(day))}. Add what you worked on.`}
          </p>
        )}
      </div>
    </div>
  );
}
