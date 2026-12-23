"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { DndContext, DragOverlay, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { CalendarBlank, DotsThree, PencilSimple, Plus, Trash } from "@/components/internal/icons";
import { DateField } from "@/components/internal/pickers";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { NoteText, buttonClass, inputClass, menuContentClass, menuItemClass } from "@/components/internal/ui";
import { Label, TeamDialog, useTeamAction } from "@/components/internal/team/kit";
import { cardAnnouncements, dragHandlers, underPointer, useCardSensors } from "@/components/internal/tasks/drag";
import {
  deleteFounderItem as deleteAction,
  moveFounderItem as moveAction,
  saveFounderItem as saveAction,
} from "@/app/internal/(dashboard)/founders/actions";
import { STAGES, dueToDiscuss, positionAtEnd, sortItems, type FounderItem, type Stage } from "@/lib/internal/founders/shared";
import { displayName } from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";

const saveItem = guarded(saveAction);
const moveItem = guarded(moveAction);
const deleteItem = guarded(deleteAction);

const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDay = (day: string) => dayLabel.format(new Date(`${day}T00:00:00Z`));

/** The column dot for each stage. */
const STAGE_DOT: Record<Stage, string> = {
  later: "bg-stone-400",
  discuss: "bg-amber-500",
  next: "bg-sky-500",
  done: "bg-emerald-500",
};

type Editing = { item: FounderItem | null; stage: Stage };

/**
 * Four columns (Someday, To discuss, Up next, Decided). Drag a card between
 * them, or move it from its menu. A card can carry a "bring it up on" date;
 * once that day comes it's flagged, so it gets talked about.
 */
export function FoundersBoard({ items, today }: { items: FounderItem[]; today: string }) {
  const router = useRouter();
  const toast = useToast();
  const [, start] = useTransition();
  const [shown, setShown] = useOptimistic(items, (current, moved: { id: string; stage: Stage; position: number }) =>
    current.map((item) => (item.id === moved.id ? { ...item, stage: moved.stage, position: moved.position } : item)),
  );
  const [editing, setEditing] = useState<Editing | null>(null);
  const [lifted, setLifted] = useState<FounderItem | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const sensors = useCardSensors();

  const tags = [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b));
  const visible = tag ? shown.filter((item) => item.tags.includes(tag)) : shown;
  const due = dueToDiscuss(items, today);

  const move = (item: FounderItem, stage: Stage) => {
    if (item.stage === stage) return;
    const position = positionAtEnd(shown, stage);
    start(async () => {
      setShown({ id: item.id, stage, position });
      const result = await moveItem(item.id, stage, position);
      if (!result.ok) toast("error", result.message);
      router.refresh();
    });
  };

  const drop = ({ active, over }: DragEndEvent) => {
    setLifted(null);
    const item = shown.find((entry) => entry.id === active.id);
    const stage = STAGES.find((entry) => entry.value === over?.id)?.value;
    if (item && stage) move(item, stage);
  };

  const announcements = cardAnnouncements(
    (id) => shown.find((item) => item.id === id)?.title,
    (id) => STAGES.find((stage) => stage.value === id)?.label,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {due ? (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-amber-500/15 px-3 text-[12.5px] font-medium text-amber-800 dark:text-amber-200">
              <CalendarBlank size={13} /> {due} to bring up
            </span>
          ) : null}
          {tags.length ? (
            <>
              <TagChip on={tag === null} onClick={() => setTag(null)}>
                All
              </TagChip>
              {tags.map((name) => (
                <TagChip key={name} on={tag === name} onClick={() => setTag(tag === name ? null : name)}>
                  {name}
                </TagChip>
              ))}
            </>
          ) : null}
        </div>
        <button type="button" className={buttonClass("primary")} onClick={() => setEditing({ item: null, stage: "later" })}>
          <Plus size={14} /> Add an idea
        </button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={underPointer}
        accessibility={{ announcements }}
        onDragStart={({ active }) => setLifted(shown.find((item) => item.id === active.id) ?? null)}
        onDragCancel={() => setLifted(null)}
        onDragEnd={drop}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((stage) => {
            const list = sortItems(visible.filter((item) => item.stage === stage.value));
            return (
              <Column key={stage.value} stage={stage} count={list.length} onAdd={() => setEditing({ item: null, stage: stage.value })}>
                {list.length ? (
                  <ul className="space-y-2">
                    {list.map((item) => (
                      <li key={item.id}>
                        <Card
                          item={item}
                          today={today}
                          faded={lifted?.id === item.id}
                          onOpen={() => setEditing({ item, stage: item.stage })}
                          onMove={(to) => move(item, to)}
                          onTag={setTag}
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 pb-2 text-[12.5px] text-[var(--i-faint)]">{stage.hint}.</p>
                )}
              </Column>
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {lifted ? (
            <article className="cursor-grabbing rounded-xl border border-[var(--i-line-strong)] bg-[var(--i-panel)] p-3 shadow-[0_12px_28px_-8px_rgb(0_0_0/0.3)] [transform:rotate(1.5deg)]">
              <p className="text-[13.5px] font-medium leading-snug">{lifted.title}</p>
            </article>
          ) : null}
        </DragOverlay>
      </DndContext>

      {editing ? (
        <ItemDialog
          key={editing.item?.id ?? `new-${editing.stage}`}
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function TagChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex h-7 max-w-[12rem] items-center truncate rounded-full border px-3 text-[12.5px] transition-colors",
        on
          ? "border-[var(--i-accent)] bg-[var(--i-accent-soft)] font-medium text-[var(--i-accent-text)]"
          : "border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink-2)] hover:bg-[var(--i-hover)]",
      )}
    >
      {children}
    </button>
  );
}

function Column({
  stage,
  count,
  onAdd,
  children,
}: {
  stage: (typeof STAGES)[number];
  count: number;
  onAdd: () => void;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.value });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${stage.label}: ${count}`}
      className={cn(
        "min-w-0 rounded-xl bg-[var(--i-sunken)] p-2 ring-1 ring-[var(--i-line)] transition-[background-color,box-shadow] duration-150",
        isOver && "bg-[var(--i-accent-soft)] ring-2 ring-[var(--i-accent)]",
      )}
    >
      <h2 className="flex items-center gap-2 px-1.5 pb-2.5 pt-1">
        <span aria-hidden className={cn("size-2 shrink-0 rounded-full", STAGE_DOT[stage.value])} />
        <span className="truncate text-[13px] font-medium">{stage.label}</span>
        <span className="text-[12.5px] tabular-nums text-[var(--i-faint)]">{count}</span>
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add to ${stage.label}`}
          className="ml-auto flex size-7 items-center justify-center rounded-md text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
        >
          <Plus size={14} />
        </button>
      </h2>
      {children}
    </section>
  );
}

function Card({
  item,
  today,
  faded,
  onOpen,
  onMove,
  onTag,
}: {
  item: FounderItem;
  today: string;
  faded: boolean;
  onOpen: () => void;
  onMove: (stage: Stage) => void;
  onTag: (tag: string) => void;
}) {
  const { setNodeRef, listeners, attributes } = useDraggable({ id: item.id });
  const due = item.stage !== "done" && item.discuss_on !== null && item.discuss_on <= today;
  return (
    <article
      ref={setNodeRef}
      {...attributes}
      {...dragHandlers(listeners)}
      className={cn(
        "group cursor-grab touch-manipulation rounded-xl border border-[var(--i-line)] bg-[var(--i-panel)] p-3 shadow-[var(--i-shadow-sm)] transition-[border-color,opacity] hover:border-[var(--i-line-strong)]",
        faded && "opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={onOpen}
          className="min-w-0 flex-1 text-left text-[13.5px] font-medium leading-snug [overflow-wrap:anywhere] hover:text-[var(--i-accent-text)]"
        >
          {item.title}
        </button>
        <Menu.Root>
          <Menu.Trigger asChild>
            <button
              type="button"
              aria-label={`More for ${item.title}`}
              className="-mr-1 -mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md text-[var(--i-faint)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
            >
              <DotsThree size={16} />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={4} className={menuContentClass}>
              <Menu.Item onSelect={onOpen} className={menuItemClass}>
                <PencilSimple size={14} /> Edit
              </Menu.Item>
              <Menu.Separator className="-mx-1 my-1 h-px bg-[var(--i-line)]" />
              {STAGES.filter((stage) => stage.value !== item.stage).map((stage) => (
                <Menu.Item key={stage.value} onSelect={() => onMove(stage.value)} className={menuItemClass}>
                  <span aria-hidden className={cn("size-2 rounded-full", STAGE_DOT[stage.value])} /> Move to {stage.label}
                </Menu.Item>
              ))}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
      {item.notes ? (
        <p className="mt-1 line-clamp-3 text-[12.5px] leading-relaxed text-[var(--i-ink-2)]">
          <NoteText value={item.notes} />
        </p>
      ) : null}
      {item.tags.length || item.discuss_on ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.discuss_on ? (
            <span
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11.5px] tabular-nums",
                due
                  ? "bg-amber-500/15 font-medium text-amber-800 dark:text-amber-200"
                  : "bg-black/[0.04] text-[var(--i-muted)] dark:bg-white/[0.06]",
              )}
            >
              <CalendarBlank size={12} /> {due ? "Bring up" : "On"} {fullDay(item.discuss_on)}
            </span>
          ) : null}
          {item.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onTag(tag)}
              className="inline-flex h-6 max-w-full items-center truncate rounded-full border border-[var(--i-line)] px-2 text-[11.5px] text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
            >
              {tag}
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-2 truncate text-[11px] text-[var(--i-faint)]">
        {displayName({ email: item.updated_by || item.created_by })} ·{" "}
        {new Date(item.updated_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
      </p>
    </article>
  );
}

function ItemDialog({ editing, onClose, onSaved }: { editing: Editing; onClose: () => void; onSaved: () => void }) {
  const { pending, run } = useTeamAction();
  const item = editing.item;
  const [title, setTitle] = useState(item?.title ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [stage, setStage] = useState<Stage>(item?.stage ?? editing.stage);
  const [tags, setTags] = useState(item?.tags.join(", ") ?? "");
  const [discussOn, setDiscussOn] = useState(item?.discuss_on ?? "");
  const [confirming, setConfirming] = useState(false);

  const save = () =>
    run(() => saveItem(item?.id ?? null, { title, notes, stage, tags, discuss_on: discussOn }), onSaved);

  return (
    <TeamDialog
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={item ? "Edit idea" : "Add an idea"}
      description="For later: what it is, why it matters, and when to talk about it."
      wide
      footer={
        <>
          {item ? (
            confirming ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => deleteItem(item.id), onSaved)}
                className={cn(buttonClass("danger"), "mr-auto")}
              >
                <Trash size={14} /> Delete for good
              </button>
            ) : (
              <button type="button" onClick={() => setConfirming(true)} className={cn(buttonClass("ghost"), "mr-auto")}>
                <Trash size={14} /> Delete
              </button>
            )
          ) : null}
          <button type="button" onClick={onClose} className={buttonClass("ghost")}>
            Cancel
          </button>
          <button type="button" disabled={pending || !title.trim()} onClick={save} className={buttonClass("primary")}>
            {pending ? "Saving…" : item ? "Save" : "Add"}
          </button>
        </>
      }
    >
      <Label label="Title">
        <input
          autoFocus
          value={title}
          maxLength={200}
          onChange={(event) => setTitle(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && title.trim()) save();
          }}
          placeholder="Open a Bengaluru office"
          className={inputClass()}
        />
      </Label>
      <Label label="Notes" hint="links work">
        <textarea
          value={notes}
          maxLength={8000}
          rows={6}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Why, rough numbers, open questions…"
          className={cn(inputClass(), "h-auto py-2 leading-relaxed")}
        />
      </Label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Label label="Column" group>
          <div className="flex flex-wrap gap-1.5">
            {STAGES.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={stage === option.value}
                onClick={() => setStage(option.value)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors",
                  stage === option.value
                    ? "border-[var(--i-accent)] bg-[var(--i-accent-soft)] font-medium text-[var(--i-accent-text)]"
                    : "border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink-2)] hover:bg-[var(--i-hover)]",
                )}
              >
                <span aria-hidden className={cn("size-2 rounded-full", STAGE_DOT[option.value])} />
                {option.label}
              </button>
            ))}
          </div>
        </Label>
        <Label label="Bring it up on" hint="optional">
          <DateField value={discussOn} onChange={setDiscussOn} aria-label="Bring it up on" placeholder="No date" />
        </Label>
      </div>
      <Label label="Tags" hint="comma separated">
        <input
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          placeholder="hiring, product, 2027"
          className={inputClass()}
        />
      </Label>
    </TeamDialog>
  );
}
