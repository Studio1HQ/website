"use client";

import { useMemo, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { CaretDown, Check, Plus, X } from "@/components/internal/icons";
import { TagChip, inputClass } from "@/components/internal/ui";
import { cleanMailTag } from "@/lib/internal/mail/schema";
import { cn } from "@/lib/utils";
import { num } from "@/components/internal/mail/dialog";

export type TagOption = { tag: string; contacts: number };

/**
 * Pick any number of tags: chips for what's chosen, a popover to search the
 * existing tags (with how many people have each) and, with `allowNew`, to
 * type a new one.
 */
export function TagMultiSelect({
  value,
  onChange,
  options,
  placeholder = "Pick tags",
  allowNew = false,
  id,
  disabled,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  options: TagOption[];
  placeholder?: string;
  allowNew?: boolean;
  id?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const all = useMemo(() => {
    const known = new Set(options.map((option) => option.tag));
    return [
      ...options,
      ...value
        .filter((tag) => !known.has(tag))
        .map((tag) => ({ tag, contacts: 0 })),
    ];
  }, [options, value]);
  const shown = all.filter((option) => option.tag.toLowerCase().includes(term));
  const created = allowNew ? cleanMailTag(query) : null;
  const canCreate =
    created !== null &&
    !all.some((option) => option.tag.toLowerCase() === created.toLowerCase());

  const toggle = (tag: string) =>
    onChange(
      value.includes(tag)
        ? value.filter((item) => item !== tag)
        : [...value, tag],
    );

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          className={cn(
            inputClass(),
            "flex h-auto min-h-9 w-full flex-wrap items-center gap-1 py-1.5 pr-2.5 text-left data-[state=open]:border-[var(--i-line-strong)]",
          )}
        >
          {value.length === 0 ? (
            <span className="text-[var(--i-faint)]">{placeholder}</span>
          ) : null}
          {value.map((tag) => (
            <TagChip key={tag} tag={tag} />
          ))}
          <CaretDown
            size={12}
            weight="bold"
            className="ml-auto shrink-0 text-[var(--i-muted)]"
          />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="internal-pop z-[60] w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]"
        >
          <div className="border-b border-[var(--i-line)] p-1.5">
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (canCreate && created) {
                    toggle(created);
                    setQuery("");
                  } else if (shown.length === 1) toggle(shown[0].tag);
                }
              }}
              placeholder={allowNew ? "Find or type a new tag…" : "Find a tag…"}
              aria-label="Find a tag"
              className="h-8 w-full rounded-md bg-transparent px-2 text-[13px] outline-none placeholder:text-[var(--i-faint)]"
            />
          </div>
          <div
            role="listbox"
            aria-multiselectable
            aria-label="Tags"
            className="max-h-64 overflow-y-auto p-1"
          >
            {shown.length === 0 && !canCreate ? (
              <p className="px-2 py-3 text-center text-[12.5px] text-[var(--i-muted)]">
                No tags found.
              </p>
            ) : null}
            {shown.map((option) => {
              const on = value.includes(option.tag);
              return (
                <button
                  key={option.tag}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => toggle(option.tag)}
                  className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-[var(--i-hover)]"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded border",
                      on
                        ? "border-[var(--i-ink)] bg-[var(--i-ink)] text-[var(--i-panel)]"
                        : "border-[var(--i-line-strong)]",
                    )}
                  >
                    {on ? <Check size={11} weight="bold" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.tag}</span>
                  {option.contacts ? (
                    <span className="text-[11.5px] tabular-nums text-[var(--i-faint)]">
                      {num(option.contacts)}
                    </span>
                  ) : null}
                </button>
              );
            })}
            {canCreate && created ? (
              <button
                type="button"
                onClick={() => {
                  toggle(created);
                  setQuery("");
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-[var(--i-hover)]"
              >
                <Plus size={14} className="text-[var(--i-muted)]" />
                <span className="truncate">
                  Add <span className="font-medium">“{created}”</span>
                </span>
              </button>
            ) : null}
          </div>
          {value.length ? (
            <div className="border-t border-[var(--i-line)] p-1">
              <button
                type="button"
                onClick={() => onChange([])}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={12} /> Clear
              </button>
            </div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
