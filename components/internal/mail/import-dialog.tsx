"use client";

import { useMemo, useState, useTransition } from "react";
import {
  importContacts as importAction,
  addFromSource as sourceAction,
} from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";
import { Select } from "@/components/internal/select";
import { buttonClass, textareaClass } from "@/components/internal/ui";
import {
  MailDialog,
  ProgressBar,
  labelClass,
  num,
} from "@/components/internal/mail/dialog";
import {
  TagMultiSelect,
  type TagOption,
} from "@/components/internal/mail/tag-picker";
import {
  IMPORT_CHUNK,
  MAIL_SOURCES,
  contactsFromRows,
  guessColumns,
  parseCsv,
  type ColumnMap,
  type MailSourceKey,
} from "@/lib/internal/mail/schema";
import { cn } from "@/lib/utils";

const importContacts = guarded(importAction);
const addFromSource = guarded(sourceAction);

type Totals = { added: number; updated: number; invalid: number };

function ResultText({ totals }: { totals: Totals }) {
  return (
    <div className="space-y-1 text-[13.5px] leading-relaxed">
      <p>
        <strong className="font-medium">{num(totals.added)}</strong> new{" "}
        {totals.added === 1 ? "person" : "people"},{" "}
        <strong className="font-medium">{num(totals.updated)}</strong> already
        in Mail (tags added)
        {totals.invalid ? (
          <>
            , <strong className="font-medium">{num(totals.invalid)}</strong>{" "}
            skipped
          </>
        ) : null}
        .
      </p>
      <p className="text-[12.5px] text-[var(--i-muted)]">
        Nobody is in Mail twice. Someone who was already there kept their row
        and got the tags.
      </p>
    </div>
  );
}

const COLUMN_FIELDS: {
  key: keyof ColumnMap;
  label: string;
  required?: boolean;
}[] = [
  { key: "email", label: "Email", required: true },
  { key: "name", label: "Name" },
  { key: "firstName", label: "First name" },
  { key: "lastName", label: "Last name" },
];

export function ImportDialog({
  tags,
  onClose,
}: {
  tags: TagOption[];
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState<ColumnMap>({
    email: null,
    name: null,
    firstName: null,
    lastName: null,
  });
  const [picked, setPicked] = useState<string[]>(() => [
    `Imported ${new Date().toLocaleString("en-GB", { month: "short", year: "numeric" })}`,
  ]);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [running, startRunning] = useTransition();

  const rows = useMemo(() => (text.trim() ? parseCsv(text) : []), [text]);
  const header = rows[0] ?? [];
  const preview = useMemo(
    () =>
      rows.length > 1 && map.email !== null
        ? contactsFromRows(rows, map)
        : null,
    [rows, map],
  );

  const load = (value: string) => {
    setText(value);
    setError("");
    const parsed = value.trim() ? parseCsv(value) : [];
    setMap(
      parsed.length
        ? guessColumns(parsed[0], parsed.slice(1, 21))
        : { email: null, name: null, firstName: null, lastName: null },
    );
  };

  const columnOptions = [
    { value: "", label: "Not in the file" },
    ...header.map((label, index) => ({
      value: String(index),
      label: label || `Column ${index + 1}`,
    })),
  ];

  const run = () => {
    if (!preview || preview.contacts.length === 0 || picked.length === 0)
      return;
    setError("");
    startRunning(async () => {
      const total: Totals = {
        added: 0,
        updated: 0,
        invalid: preview.invalid.length,
      };
      const { contacts } = preview;
      setProgress(0);
      for (let start = 0; start < contacts.length; start += IMPORT_CHUNK) {
        const result = await importContacts(
          contacts.slice(start, start + IMPORT_CHUNK),
          picked,
        );
        if (!result.ok) {
          setError(
            `${result.message}${start ? ` ${num(total.added + total.updated)} people were added before it stopped; importing again is safe, nobody is added twice.` : ""}`,
          );
          setProgress(null);
          return;
        }
        total.added += result.added;
        total.updated += result.updated;
        total.invalid += result.invalid;
        setProgress(Math.min(1, (start + IMPORT_CHUNK) / contacts.length));
      }
      setTotals(total);
    });
  };

  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title="Import people from a CSV"
      description="Add people from a spreadsheet. Nobody is added twice."
      width={600}
      locked={running}
      footer={
        totals ? (
          <button
            type="button"
            className={buttonClass("accent")}
            onClick={onClose}
          >
            Done
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={running}
              className={buttonClass("ghost")}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                running ||
                !preview ||
                preview.contacts.length === 0 ||
                picked.length === 0
              }
              className={buttonClass("accent")}
              onClick={run}
            >
              {running
                ? "Importing…"
                : preview
                  ? `Import ${num(preview.contacts.length)}`
                  : "Import"}
            </button>
          </>
        )
      }
    >
      {totals ? (
        <ResultText totals={totals} />
      ) : (
        <>
          <div>
            <label htmlFor="csv-file" className={labelClass}>
              CSV file
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv,.tsv,.txt"
              disabled={running}
              className="block w-full text-[13px] file:mr-3 file:rounded-full file:border file:border-[var(--i-line)] file:bg-[var(--i-panel)] file:px-3.5 file:py-1.5 file:text-[13px] file:text-[var(--i-ink)]"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setFileName(file.name);
                load(await file.text());
              }}
            />
            <label htmlFor="csv-text" className={cn(labelClass, "mt-3")}>
              Or paste it here {fileName ? `(from ${fileName})` : ""}
            </label>
            <textarea
              id="csv-text"
              className={cn(textareaClass, "font-mono text-[12px]")}
              rows={4}
              value={text}
              disabled={running}
              placeholder={"email,name\npriya@example.com,Priya Shah"}
              onChange={(event) => {
                setFileName("");
                load(event.target.value);
              }}
            />
            <p className="mt-1 text-[12px] text-[var(--i-muted)]">
              The first row names the columns. Anyone already in Mail keeps
              their row and just gets the tags below.
            </p>
          </div>

          {rows.length > 0 ? (
            <div className="space-y-2">
              <p className="text-[13px] font-medium">Which column is which</p>
              <div className="grid grid-cols-2 gap-3">
                {COLUMN_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label className={labelClass}>
                      {field.label}
                      {field.required ? " (required)" : ""}
                    </label>
                    <Select
                      size="sm"
                      aria-label={field.label}
                      disabled={running}
                      value={
                        map[field.key] === null ? "" : String(map[field.key])
                      }
                      onChange={(value) =>
                        setMap((current) => ({
                          ...current,
                          [field.key]: value === "" ? null : Number(value),
                        }))
                      }
                      options={columnOptions}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="csv-tags" className={labelClass}>
              Tags for everyone in this file (at least one)
            </label>
            <TagMultiSelect
              id="csv-tags"
              value={picked}
              onChange={setPicked}
              options={tags}
              allowNew
              disabled={running}
              placeholder="Add a tag"
            />
            <p className="mt-1 text-[12px] text-[var(--i-muted)]">
              Say where they came from, like &quot;HackSpire&apos;26&quot;.
              You&apos;ll send campaigns by tag.
            </p>
          </div>

          {rows.length > 0 && map.email === null ? (
            <p className="text-[12.5px] text-amber-800 dark:text-amber-200">
              Pick the column with email addresses.
            </p>
          ) : null}
          {preview ? (
            <div className="space-y-1.5 rounded-xl border border-[var(--i-line)] p-3 text-[13px]">
              <p>
                <strong className="font-medium">
                  {num(preview.contacts.length)}
                </strong>{" "}
                people · {num(preview.duplicates)} repeated rows in the file
                merged · {num(preview.invalid.length)} rows without a usable
                email
              </p>
              {preview.invalid.length ? (
                <ul className="space-y-0.5 text-[12px] text-[var(--i-muted)]">
                  {preview.invalid.slice(0, 5).map((row) => (
                    <li key={row.row}>
                      Row {row.row}: {row.value ? `"${row.value}"` : "empty"}
                    </li>
                  ))}
                  {preview.invalid.length > 5 ? (
                    <li>and {num(preview.invalid.length - 5)} more</li>
                  ) : null}
                </ul>
              ) : null}
            </div>
          ) : null}
          {progress !== null ? (
            <ProgressBar value={progress} label="Import progress" />
          ) : null}
          {error ? (
            <p
              role="alert"
              className="text-[12.5px] text-rose-700 dark:text-rose-300"
            >
              {error}
            </p>
          ) : null}
        </>
      )}
    </MailDialog>
  );
}

export function SourceDialog({ onClose }: { onClose: () => void }) {
  const [source, setSource] = useState<MailSourceKey>("waitlist");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [error, setError] = useState("");
  const [running, startRunning] = useTransition();

  const add = () =>
    startRunning(async () => {
      setError("");
      const result = await addFromSource(source);
      if (!result.ok) return setError(result.message);
      setTotals(result);
    });

  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title="Add from dashboard"
      description="Copy people from one of the dashboard's own lists into Mail."
      locked={running}
      footer={
        totals ? (
          <button
            type="button"
            className={buttonClass("accent")}
            onClick={onClose}
          >
            Done
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={running}
              className={buttonClass("ghost")}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={running}
              className={buttonClass("accent")}
              onClick={add}
            >
              {running ? "Adding…" : "Add them"}
            </button>
          </>
        )
      }
    >
      {totals ? (
        <ResultText totals={totals} />
      ) : (
        <>
          <p className="text-[13px] leading-relaxed text-[var(--i-muted)]">
            This copies the list as it is now. People who join later aren&apos;t
            added by themselves, and nobody is added twice.
          </p>
          <div role="radiogroup" aria-label="List" className="space-y-2">
            {(Object.keys(MAIL_SOURCES) as MailSourceKey[]).map((key) => (
              <label
                key={key}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-[13px]",
                  source === key
                    ? "border-[var(--i-line-strong)] bg-[var(--i-hover)]"
                    : "border-[var(--i-line)]",
                )}
              >
                <input
                  type="radio"
                  name="source"
                  checked={source === key}
                  onChange={() => setSource(key)}
                  className="mt-0.5 accent-[var(--i-accent)]"
                />
                <span>
                  <span className="block font-medium">
                    {MAIL_SOURCES[key].label}
                  </span>
                  <span className="block text-[12px] text-[var(--i-muted)]">
                    Adds the tag &quot;{MAIL_SOURCES[key].tag}&quot;
                  </span>
                </span>
              </label>
            ))}
          </div>
          {error ? (
            <p
              role="alert"
              className="text-[12.5px] text-rose-700 dark:text-rose-300"
            >
              {error}
            </p>
          ) : null}
        </>
      )}
    </MailDialog>
  );
}
