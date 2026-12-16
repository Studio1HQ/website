"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type DragEvent,
} from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Select } from "@/components/internal/select";
import {
  DownloadSimple,
  Plus,
  Trash,
  UploadSimple,
  Warning,
  X,
} from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";
import {
  importCosts as importCostsAction,
  payerChoices,
} from "@/app/internal/(dashboard)/community/actions";
import {
  COLUMN_LABELS,
  EMPTY_DRAFT,
  MAX_COST_ROWS,
  costsFromCsv,
  draftProblem,
  draftValues,
  needsBillFirst,
  type CostDraft,
} from "@/lib/internal/community/cost-import";
import { MAX_CSV_BYTES, byteLength } from "@/lib/internal/community/csv";
import {
  COST_TYPES,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  costTypeFor,
} from "@/lib/internal/community/schema";
import { cn } from "@/lib/utils";

const importCosts = guarded(importCostsAction);

const TEMPLATE = [
  "Item,Quantity,Unit price,Amount,Category,Status,Paid to,Paid by,Date,Due on,Tags,Notes",
  "Pizza for 80,10,450,,Food,Paid,Domino's,,05/12/2026,,day 1,",
  "Cab to venue,,,800,Travel,Pending,,Indrajit,06/12/2026,,travel,",
  "Stickers,500,4,,Swag,Estimate,StickerMule,,,20/12/2026,,",
].join("\n");

type Row = CostDraft & { key: number; error?: string };

let nextKey = 1;
const withKeys = (drafts: CostDraft[]): Row[] =>
  drafts.map((draft) => ({ ...draft, key: nextKey++ }));

/**
 * Adds an event's costs from a spreadsheet: drop a CSV (or paste cells
 * from Excel or Sheets), check and fix the rows it read, then add them all.
 */
export function CostImport({
  eventId,
  currency,
}: {
  eventId: string;
  currency: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [columns, setColumns] = useState<
    { header: string; as: keyof typeof COLUMN_LABELS | null }[]
  >([]);
  const [notice, setNotice] = useState("");
  const [readError, setReadError] = useState("");
  const [payers, setPayers] = useState<
    { value: string; label: string }[] | null
  >(null);
  const [saving, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || payers) return;
    let live = true;
    payerChoices()
      .then((list) => live && setPayers(list))
      .catch(() => live && setPayers([]));
    return () => {
      live = false;
    };
  }, [open, payers]);

  const reset = () => {
    setText("");
    setFileName("");
    setRows(null);
    setColumns([]);
    setNotice("");
    setReadError("");
  };

  const read = (source: string) => {
    if (byteLength(source) > MAX_CSV_BYTES) {
      setReadError("That file is too big. Split it into smaller files.");
      return;
    }
    const result = costsFromCsv(source, payers ?? []);
    if (!result.ok) {
      setReadError(result.message);
      return;
    }
    setReadError("");
    setRows(withKeys(result.drafts));
    setColumns(result.columns);
    setNotice(
      [
        result.unknownPayers.length
          ? `Not on the People list, so "Paid by" is blank for: ${result.unknownPayers.join(", ")}.`
          : "",
        result.skipped
          ? `Skipped ${result.skipped} blank or total ${result.skipped === 1 ? "row" : "rows"}.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    );
  };

  const takeFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_CSV_BYTES) {
      setReadError("That file is too big. Split it into smaller files.");
      return;
    }
    if (/\.xlsx?$/i.test(file.name)) {
      setReadError(
        "That's an Excel file. In Excel or Sheets, use File → Download → CSV, then drop the CSV here.",
      );
      return;
    }
    const content = await file.text();
    setFileName(file.name);
    setText(content);
    read(content);
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void takeFile(event.dataTransfer.files?.[0]);
  };

  const update = (key: number, patch: Partial<CostDraft>) =>
    setRows((current) =>
      (current ?? []).map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch, error: undefined };
        // A new category brings its usual cost type, as in the form.
        if (patch.category && !patch.cost_type)
          next.cost_type = costTypeFor(patch.category);
        return next;
      }),
    );

  const problems = useMemo(
    () => new Map((rows ?? []).map((row) => [row.key, draftProblem(row)])),
    [rows],
  );
  const blocking = [...problems.values()].filter(Boolean).length;
  const held = (rows ?? []).filter(needsBillFirst).length;
  const totals = useMemo(() => {
    let expected = 0;
    let final = 0;
    for (const row of rows ?? []) {
      expected += Number(row.expected_amount.replace(/[,₹\s]/g, "")) || 0;
      final += Number(row.amount.replace(/[,₹\s]/g, "")) || 0;
    }
    return { expected, final };
  }, [rows]);

  const submit = () => {
    if (!rows?.length || blocking) return;
    start(async () => {
      const result = await importCosts(
        eventId,
        rows.map((row) => ({ ...draftValues(row), currency })),
      );
      const failed = "failed" in result ? (result.failed ?? []) : [];
      if (!result.ok && !failed.length) {
        toast("error", result.message ?? "Couldn't add the costs.");
        return;
      }
      if (failed.length) {
        // Keep only the rows that didn't go in, with why.
        const byRow = new Map(failed.map((item) => [item.row, item.message]));
        setRows(
          rows.flatMap((row, index) =>
            byRow.has(index + 1)
              ? [{ ...row, error: byRow.get(index + 1) }]
              : [],
          ),
        );
        toast("error", result.message ?? `${failed.length} costs need fixing.`);
        router.refresh();
        return;
      }
      toast("success", result.message ?? "Costs added");
      router.refresh();
      setOpen(false);
      reset();
    });
  };

  const money = (value: number) =>
    `${currency === "INR" ? "₹" : `${currency} `}${Math.round(value).toLocaleString("en-IN")}`;
  const cell =
    "h-8 w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 text-[12.5px] hover:border-[var(--i-line)] focus:border-[var(--i-line-strong)] focus:bg-[var(--i-panel)] focus:outline-none";

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next && !saving) reset();
      }}
    >
      <Dialog.Trigger asChild>
        <button type="button" className={buttonClass("ghost", "sm")}>
          <UploadSimple size={13} /> Import CSV
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            "internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]",
            rows
              ? "w-[min(1180px,calc(100vw-1.5rem))]"
              : "w-[min(600px,calc(100vw-1.5rem))]",
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <div className="min-w-0">
              <Dialog.Title className="text-[15px] font-medium">
                Import costs
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 truncate text-[12.5px] text-[var(--i-muted)]">
                {rows
                  ? `${rows.length} ${rows.length === 1 ? "cost" : "costs"}${fileName ? ` from ${fileName}` : ""}. Check them, fix anything, then add.`
                  : "From a CSV, or cells copied from Excel or Google Sheets."}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
              >
                <X size={16} />
              </button>
            </Dialog.Close>
          </div>

          {!rows ? (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInput.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInput.current?.click();
                  }
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={drop}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors",
                  dragging
                    ? "border-[var(--i-accent)] bg-[var(--i-hover)]"
                    : "border-[var(--i-line-strong)] hover:bg-[var(--i-hover)]",
                )}
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-[var(--i-hover)] text-[var(--i-muted)]">
                  <UploadSimple size={18} />
                </span>
                <span className="text-[13.5px] font-medium">
                  Drop a CSV here, or choose a file
                </span>
                <span className="text-[12px] text-[var(--i-muted)]">
                  Columns are found by name: Item, Quantity, Unit price, Amount,
                  Category, Status, Paid to, Paid by, Date, Tags.
                </span>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                  className="sr-only"
                  onChange={(event) => {
                    void takeFile(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </div>
              <div>
                <label
                  htmlFor="cost-import-paste"
                  className="mb-1.5 block text-[12.5px] font-medium"
                >
                  Or paste the rows
                </label>
                <textarea
                  id="cost-import-paste"
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setFileName("");
                  }}
                  rows={6}
                  placeholder={
                    "Item\tQty\tRate\tPaid by\nPizza\t10\t450\t\nCab to venue\t1\t800\tIndrajit"
                  }
                  className={cn(
                    inputClass,
                    "h-auto py-2 font-mono text-[12px]",
                  )}
                />
              </div>
              {readError ? (
                <p className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2 text-[12.5px] text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">
                  <Warning size={14} className="mt-0.5 shrink-0" />
                  <span className="[overflow-wrap:anywhere]">{readError}</span>
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <a
                  href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
                  download="event-costs-template.csv"
                  className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--i-muted)] underline-offset-2 hover:text-[var(--i-ink)] hover:underline"
                >
                  <DownloadSimple size={13} /> Download a template
                </a>
                <button
                  type="button"
                  disabled={!text.trim()}
                  onClick={() => read(text)}
                  className={buttonClass("accent")}
                >
                  Read rows
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2 border-b border-[var(--i-line)] px-5 py-3">
                <div className="flex flex-wrap gap-1.5">
                  {columns.map((column, index) => (
                    <span
                      key={`${column.header}-${index}`}
                      title={
                        column.as
                          ? `Read as ${COLUMN_LABELS[column.as]}`
                          : "Ignored"
                      }
                      className={cn(
                        "inline-flex max-w-full items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px]",
                        column.as
                          ? "border-[var(--i-line)] text-[var(--i-ink)]"
                          : "border-dashed border-[var(--i-line)] text-[var(--i-faint)] line-through",
                      )}
                    >
                      <span className="truncate">
                        {column.header || "(blank)"}
                      </span>
                      {column.as ? (
                        <span className="shrink-0 text-[var(--i-muted)]">
                          → {COLUMN_LABELS[column.as]}
                        </span>
                      ) : null}
                    </span>
                  ))}
                </div>
                {notice ? (
                  <p className="text-[12px] text-[var(--i-muted)] [overflow-wrap:anywhere]">
                    {notice}
                  </p>
                ) : null}
                {held ? (
                  <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    <Warning size={13} className="mt-0.5 shrink-0" />
                    <span>
                      {held} {held === 1 ? "cost was" : "costs were"} paid by a
                      teammate and still to pay. They go in as Planned: a
                      teammate is only repaid against a bill, so attach each
                      bill on the cost, then mark it To pay.
                    </span>
                  </p>
                ) : null}
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full min-w-[1080px] border-separate border-spacing-0 text-[12.5px]">
                  <thead className="sticky top-0 z-10 bg-[var(--i-panel)]">
                    <tr className="text-left text-[11.5px] text-[var(--i-muted)]">
                      {[
                        ["Item", "w-[22%] pl-5"],
                        ["Qty", "w-14"],
                        ["Category", "w-32"],
                        ["Type", "w-24"],
                        ["Expected", "w-24 text-right"],
                        ["Final", "w-24 text-right"],
                        ["Status", "w-28"],
                        ["Paid to", "w-32"],
                        ["Paid by", "w-36"],
                        ["Date", "w-28"],
                        ["Tags", "w-32"],
                        ["", "w-10 pr-3"],
                      ].map(([label, className], index) => (
                        <th
                          key={index}
                          className={cn(
                            "border-b border-[var(--i-line)] px-1 py-2 font-medium",
                            className,
                          )}
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const problem = row.error || problems.get(row.key);
                      return (
                        <tr key={row.key} className="align-top">
                          <td className="border-b border-[var(--i-line)] py-1 pl-4 pr-1">
                            <input
                              aria-label="Item"
                              value={row.description}
                              onChange={(event) =>
                                update(row.key, {
                                  description: event.target.value,
                                })
                              }
                              className={cn(
                                cell,
                                problem &&
                                  "border-rose-300 dark:border-rose-500/50",
                              )}
                            />
                            {problem ? (
                              <span className="block px-2 pt-0.5 text-[11.5px] text-rose-700 [overflow-wrap:anywhere] dark:text-rose-300">
                                {problem}
                              </span>
                            ) : needsBillFirst(row) ? (
                              <span className="block px-2 pt-0.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                                Goes in as Planned until its bill is attached
                              </span>
                            ) : null}
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Quantity"
                              inputMode="numeric"
                              value={row.quantity}
                              onChange={(event) =>
                                update(row.key, {
                                  quantity: event.target.value,
                                })
                              }
                              className={cn(cell, "tabular-nums")}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <Select
                              size="xs"
                              aria-label="Category"
                              value={row.category}
                              onChange={(value) =>
                                update(row.key, { category: value })
                              }
                              options={EXPENSE_CATEGORIES}
                              className="w-full"
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <Select
                              size="xs"
                              aria-label="Fixed or variable"
                              value={row.cost_type}
                              onChange={(value) =>
                                update(row.key, { cost_type: value })
                              }
                              options={COST_TYPES}
                              className="w-full"
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Expected"
                              inputMode="decimal"
                              value={row.expected_amount}
                              onChange={(event) =>
                                update(row.key, {
                                  expected_amount: event.target.value,
                                })
                              }
                              className={cn(cell, "text-right tabular-nums")}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Final"
                              inputMode="decimal"
                              value={row.amount}
                              onChange={(event) =>
                                update(row.key, { amount: event.target.value })
                              }
                              className={cn(cell, "text-right tabular-nums")}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <Select
                              size="xs"
                              aria-label="Status"
                              value={row.status}
                              onChange={(value) =>
                                update(row.key, { status: value })
                              }
                              options={EXPENSE_STATUSES}
                              className="w-full"
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Paid to"
                              value={row.vendor}
                              onChange={(event) =>
                                update(row.key, { vendor: event.target.value })
                              }
                              className={cell}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <Select
                              size="xs"
                              aria-label="Paid by"
                              value={row.paid_by}
                              onChange={(value) =>
                                update(row.key, { paid_by: value })
                              }
                              options={[
                                { value: "", label: "Studio1" },
                                ...(payers ?? []),
                              ]}
                              className="w-full"
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Date"
                              type="date"
                              value={
                                row.status === "planned"
                                  ? row.due_on
                                  : row.paid_on || row.due_on
                              }
                              onChange={(event) =>
                                update(
                                  row.key,
                                  row.status === "planned"
                                    ? { due_on: event.target.value }
                                    : { paid_on: event.target.value },
                                )
                              }
                              className={cn(cell, "tabular-nums")}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] px-1 py-1">
                            <input
                              aria-label="Tags"
                              value={row.tags}
                              placeholder="day 1, food"
                              onChange={(event) =>
                                update(row.key, { tags: event.target.value })
                              }
                              className={cell}
                            />
                          </td>
                          <td className="border-b border-[var(--i-line)] py-1 pl-1 pr-3">
                            <button
                              type="button"
                              aria-label={`Remove ${row.description || "row"}`}
                              onClick={() =>
                                setRows(
                                  rows.filter((item) => item.key !== row.key),
                                )
                              }
                              className="flex size-8 items-center justify-center rounded-md text-[var(--i-faint)] hover:bg-[var(--i-hover)] hover:text-rose-600"
                            >
                              <Trash size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {rows.length < MAX_COST_ROWS ? (
                  <button
                    type="button"
                    onClick={() =>
                      setRows([...rows, ...withKeys([{ ...EMPTY_DRAFT }])])
                    }
                    className="ml-4 mt-2 mb-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
                  >
                    <Plus size={13} /> Add a row
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--i-line)] px-5 py-3">
                <p className="text-[12.5px] text-[var(--i-muted)]">
                  <span className="tabular-nums">{money(totals.expected)}</span>{" "}
                  expected ·{" "}
                  <span className="tabular-nums">{money(totals.final)}</span>{" "}
                  final
                  {blocking ? (
                    <span className="text-rose-700 dark:text-rose-300">
                      {" "}
                      · {blocking} {blocking === 1 ? "row needs" : "rows need"}{" "}
                      fixing
                    </span>
                  ) : null}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={reset}
                    disabled={saving}
                    className={buttonClass("ghost")}
                  >
                    Start over
                  </button>
                  <button
                    type="button"
                    onClick={submit}
                    disabled={saving || !rows.length || blocking > 0}
                    className={buttonClass("accent")}
                  >
                    {saving
                      ? "Adding…"
                      : `Add ${rows.length} ${rows.length === 1 ? "cost" : "costs"}`}
                  </button>
                </div>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
