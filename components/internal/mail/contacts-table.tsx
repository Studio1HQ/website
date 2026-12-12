"use client";

import { useState, useTransition } from "react";
import {
  deleteContacts as deleteAction,
  tagContacts as tagAction,
} from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { TagChip, buttonClass } from "@/components/internal/ui";
import { MailDialog, labelClass, num } from "@/components/internal/mail/dialog";
import {
  TagMultiSelect,
  type TagOption,
} from "@/components/internal/mail/tag-picker";

const deleteContacts = guarded(deleteAction);
const tagContacts = guarded(tagAction);

export type ContactRow = {
  id: string;
  email: string;
  name: string | null;
  tags: string[];
  /** Preformatted on the server. */
  added: string;
};

function TagChange({
  mode,
  ids,
  options,
  onClose,
  onDone,
}: {
  mode: "add" | "remove";
  ids: string[];
  options: TagOption[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const toast = useToast();
  const apply = () =>
    startSaving(async () => {
      setError("");
      const result = await (mode === "add"
        ? tagContacts(ids, picked, [])
        : tagContacts(ids, [], picked));
      if (!result.ok) return setError(result.message);
      toast("success", result.message ?? "Updated");
      onDone();
    });
  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={mode === "add" ? "Add tags" : "Remove tags"}
      description={`${mode === "add" ? "Add tags to" : "Remove tags from"} the selected people.`}
      width={440}
      footer={
        <>
          <button
            type="button"
            className={buttonClass("ghost")}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || picked.length === 0}
            className={buttonClass("accent")}
            onClick={apply}
          >
            {saving ? "Saving…" : mode === "add" ? "Add" : "Remove"}
          </button>
        </>
      }
    >
      <div>
        <label htmlFor="tag-change" className={labelClass}>
          {mode === "add" ? "Tags to add" : "Tags to remove"} ({num(ids.length)}{" "}
          {ids.length === 1 ? "person" : "people"})
        </label>
        <TagMultiSelect
          id="tag-change"
          value={picked}
          onChange={setPicked}
          options={options}
          allowNew={mode === "add"}
          placeholder="Pick tags"
        />
      </div>
      {error ? (
        <p
          role="alert"
          className="text-[12.5px] text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}
    </MailDialog>
  );
}

export function ContactsTable({
  rows,
  canEdit,
  allTags,
}: {
  rows: ContactRow[];
  canEdit: boolean;
  allTags: TagOption[];
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"add" | "remove" | "delete" | null>(
    null,
  );
  const [error, setError] = useState("");
  const [deleting, startDeleting] = useTransition();
  const toast = useToast();

  const ids = [...selected];
  const allOn = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const chosen = rows.filter((row) => selected.has(row.id));
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const clear = () => {
    setSelected(new Set());
    setDialog(null);
  };

  const removeOptions = allTags.filter((option) =>
    chosen.some((row) => row.tags.includes(option.tag)),
  );

  const remove = () =>
    startDeleting(async () => {
      setError("");
      const result = await deleteContacts(ids);
      if (!result.ok) return setError(result.message);
      toast("success", result.message ?? "Removed");
      clear();
    });

  return (
    <>
      {canEdit && selected.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--i-line)] bg-[var(--i-sunken)] px-5 py-2">
          <span className="text-[13px] font-medium">
            {num(selected.size)} selected
          </span>
          <button
            type="button"
            className={buttonClass("secondary", "sm")}
            onClick={() => setDialog("add")}
          >
            Add tag
          </button>
          <button
            type="button"
            className={buttonClass("secondary", "sm")}
            onClick={() => setDialog("remove")}
          >
            Remove tag
          </button>
          <button
            type="button"
            className={buttonClass("danger", "sm")}
            onClick={() => setDialog("delete")}
          >
            Delete
          </button>
          <button
            type="button"
            className={`${buttonClass("ghost", "sm")} ml-auto`}
            onClick={clear}
          >
            Clear
          </button>
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-[var(--i-line)] text-[12px] text-[var(--i-muted)] [&>th]:whitespace-nowrap [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
              {canEdit ? (
                <th className="w-10">
                  <input
                    type="checkbox"
                    aria-label="Select everyone on this page"
                    checked={allOn}
                    onChange={() =>
                      setSelected(
                        allOn ? new Set() : new Set(rows.map((row) => row.id)),
                      )
                    }
                    className="size-4 accent-[var(--i-accent)]"
                  />
                </th>
              ) : null}
              <th>Person</th>
              <th>Tags</th>
              <th>Added</th>
            </tr>
          </thead>
          <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-4 [&>tr>td]:py-2.5 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
            {rows.map((row) => (
              <tr
                key={row.id}
                className="align-middle hover:bg-[var(--i-hover)]"
              >
                {canEdit ? (
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.email}`}
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                      className="size-4 accent-[var(--i-accent)]"
                    />
                  </td>
                ) : null}
                <td className="max-w-[20rem]">
                  <span className="block truncate font-medium">
                    {row.name || row.email}
                  </span>
                  {row.name ? (
                    <span className="block truncate text-[12px] text-[var(--i-muted)]">
                      {row.email}
                    </span>
                  ) : null}
                </td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {row.tags.map((tag) => (
                      <TagChip key={tag} tag={tag} />
                    ))}
                  </div>
                </td>
                <td className="whitespace-nowrap text-[var(--i-muted)]">
                  {row.added}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialog === "add" || dialog === "remove" ? (
        <TagChange
          mode={dialog}
          ids={ids}
          options={dialog === "add" ? allTags : removeOptions}
          onClose={() => setDialog(null)}
          onDone={clear}
        />
      ) : null}
      <MailDialog
        open={dialog === "delete"}
        onOpenChange={(next) => !next && setDialog(null)}
        title={`Delete ${num(selected.size)} ${selected.size === 1 ? "person" : "people"}?`}
        width={440}
        footer={
          <>
            <button
              type="button"
              className={buttonClass("ghost")}
              onClick={() => setDialog(null)}
            >
              Keep them
            </button>
            <button
              type="button"
              disabled={deleting}
              className={buttonClass("danger")}
              onClick={remove}
            >
              {deleting ? "Deleting…" : "Delete for good"}
            </button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-[var(--i-ink-2)]">
          They are removed from Mail permanently and won&apos;t get future
          campaigns. This can&apos;t be undone. Emails already sent stay in the
          log.
        </p>
        {error ? (
          <p
            role="alert"
            className="text-[12.5px] text-rose-700 dark:text-rose-300"
          >
            {error}
          </p>
        ) : null}
      </MailDialog>
    </>
  );
}
