"use client";

import { useState, useTransition } from "react";
import { renameTag as renameAction } from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";
import { MailDialog, num } from "@/components/internal/mail/dialog";
import type { TagOption } from "@/components/internal/mail/tag-picker";

const renameTag = guarded(renameAction);

function TagRow({ option }: { option: TagOption }) {
  const [value, setValue] = useState(option.tag);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const toast = useToast();
  const changed = value.trim() !== "" && value.trim() !== option.tag;

  const save = () =>
    startSaving(async () => {
      setError("");
      const result = await renameTag(option.tag, value);
      if (!result.ok) return setError(result.message);
      toast("success", result.message ?? "Renamed");
    });

  return (
    <li className="py-2">
      <div className="flex items-center gap-2">
        <input
          aria-label={`Rename ${option.tag}`}
          className={inputClass("sm")}
          value={value}
          maxLength={48}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && changed && !saving) save();
          }}
        />
        <span className="w-20 shrink-0 text-right text-[12px] tabular-nums text-[var(--i-muted)]">
          {num(option.contacts)} {option.contacts === 1 ? "person" : "people"}
        </span>
        <button
          type="button"
          disabled={!changed || saving}
          className={buttonClass("secondary", "sm")}
          onClick={save}
        >
          {saving ? "Saving…" : "Rename"}
        </button>
      </div>
      {error ? (
        <p
          role="alert"
          className="mt-1 text-[12px] text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function ManageTagsDialog({
  tags,
  onClose,
}: {
  tags: TagOption[];
  onClose: () => void;
}) {
  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title="Manage tags"
      description="Rename a tag for everyone who has it."
      footer={
        <button
          type="button"
          className={buttonClass("accent")}
          onClick={onClose}
        >
          Done
        </button>
      }
    >
      <p className="text-[12.5px] leading-relaxed text-[var(--i-muted)]">
        Renaming changes the tag on every person who has it. Campaigns that
        already use the old name keep it, so check their audience.
      </p>
      {tags.length === 0 ? (
        <p className="text-[13px] text-[var(--i-muted)]">
          No tags yet. They appear when you import people.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--i-line)]">
          {tags.map((option) => (
            <TagRow key={option.tag} option={option} />
          ))}
        </ul>
      )}
    </MailDialog>
  );
}
