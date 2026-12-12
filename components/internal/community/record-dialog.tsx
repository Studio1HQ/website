"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { DateField, SuggestInput } from "@/components/internal/pickers";
import { TimeField } from "@/components/internal/team/time-field";
import * as Dialog from "@radix-ui/react-dialog";
import { FilePdf, Trash, X } from "@/components/internal/icons";
import {
  payerChoices,
  removeRecord as removeRecordAction,
  saveRecord as saveRecordAction,
  startBill as startBillAction,
} from "@/app/internal/(dashboard)/community/actions";
import { shrinkImage } from "@/components/internal/team/kit";
import {
  BILL_MAX_BYTES,
  BILL_MAX_LABEL,
  BILL_TYPES,
  type BillExtension,
  CHANNELS,
  CURRENCIES,
  DELETE_NOTES,
  ENTITIES,
  ownerName,
  type EntityKey,
  type FieldDef,
  type RefOptions,
} from "@/lib/internal/community/schema";
import { visibleFields } from "@/lib/internal/community/visibility";
import { cn } from "@/lib/utils";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import {
  buttonClass,
  inputClass,
  textareaClass,
} from "@/components/internal/ui";
import { Select } from "@/components/internal/select";

const removeRecord = guarded(removeRecordAction);
const saveRecord = guarded(saveRecordAction);
const startBill = guarded(startBillAction);

/** A bill's extension from its type or name; null when it's no PDF or image we take. */
function billExtension(file: Blob, name: string): BillExtension | null {
  const byType = (Object.keys(BILL_TYPES) as BillExtension[]).find((ext) => BILL_TYPES[ext] === file.type);
  if (byType) return byType;
  // Some phones and mail apps hand over a file with no type at all.
  const match = /\.(pdf|png|jpe?g|webp)$/i.exec(name)?.[1]?.toLowerCase();
  return match === "jpeg" ? "jpg" : ((match as BillExtension | undefined) ?? null);
}

/**
 * Puts a bill in storage with a one-off link (bills.ts on the server) and
 * says how the save should refer to it. Photos are shrunk first.
 */
async function uploadBill(
  file: File,
): Promise<{ ok: true; upload: { id: string; ext: BillExtension; name: string } } | { ok: false; message: string }> {
  const pdf = billExtension(file, file.name) === "pdf";
  const body = pdf ? file : await shrinkImage(file, 2000);
  const ext = billExtension(body, pdf ? file.name : body === file ? file.name : "bill.jpg");
  if (!ext) return { ok: false, message: "Add a PDF or a photo (PNG, JPEG or WebP) of the bill." };
  if (body.size > BILL_MAX_BYTES) return { ok: false, message: `The bill is too big. Keep it under ${BILL_MAX_LABEL}.` };
  const start = await startBill(ext);
  if (!start.ok) return start;
  try {
    const sent = await fetch(start.url, { method: "PUT", headers: { "content-type": BILL_TYPES[ext] }, body });
    if (!sent.ok) return { ok: false, message: "The bill didn't upload. Try again." };
  } catch {
    return { ok: false, message: "The bill didn't upload. Check your connection and try again." };
  }
  return { ok: true, upload: { id: start.id, ext, name: file.name } };
}

/**
 * The add and edit form for any community record, built from its field
 * list in schema.ts. Opens from its trigger, or is controlled with
 * open/onOpenChange (a task card, a table row).
 */

type Values = Record<string, string | boolean>;

function initialValue(field: FieldDef, value: unknown): string | boolean {
  if (field.type === "bool") return value === true;
  if (value === null || value === undefined) {
    if (field.type === "currency") return "INR";
    if (field.type === "select")
      return field.initial ?? field.options?.[0]?.value ?? "";
    return "";
  }
  if (Array.isArray(value)) return value.join(", ");
  if (field.type === "time" && typeof value === "string")
    return value.slice(0, 5);
  return String(value);
}

function visible(field: FieldDef, values: Values) {
  if (!field.showIf) return true;
  return field.showIf.values.includes(String(values[field.showIf.key] ?? ""));
}

export function RecordDialog({
  entity,
  record,
  defaults,
  hidden = [],
  refs = {},
  owners = [],
  trigger,
  open: controlledOpen,
  onOpenChange,
  goTo,
  canDelete = true,
  readOnly = false,
  title,
  onDeleted,
  deletedHref,
}: {
  entity: EntityKey;
  /** The record to edit; leave out to add a new one. */
  record?: { id: string } & Record<string, unknown>;
  /** Starting values for a new record, e.g. { event_id }. */
  defaults?: Record<string, unknown>;
  /** Fields the page fixes, not shown in the form. */
  hidden?: string[];
  refs?: RefOptions;
  owners?: string[];
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** After adding, open this path with the new id on the end. */
  goTo?: string;
  canDelete?: boolean;
  /**
   * Interns (the viewer access): the form shows but can't be saved, and
   * its money fields are left out.
   */
  readOnly?: boolean;
  title?: string;
  onDeleted?: () => void;
  /** After deleting, go here (a detail page's list). */
  deletedHref?: string;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = controlledOpen ?? ownOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(720px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          {/* Mounted only while open, so every opening starts from fresh values. */}
          <RecordForm
            key={record?.id ?? "new"}
            entity={entity}
            record={record}
            defaults={defaults}
            hidden={hidden}
            refs={refs}
            owners={owners}
            goTo={goTo}
            canDelete={canDelete}
            readOnly={readOnly}
            title={title}
            onDeleted={onDeleted}
            deletedHref={deletedHref}
            close={() => setOpen(false)}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function RecordForm({
  entity,
  record,
  defaults,
  hidden,
  refs,
  owners,
  goTo,
  canDelete,
  readOnly,
  title,
  onDeleted,
  deletedHref,
  close,
}: {
  entity: EntityKey;
  record?: { id: string } & Record<string, unknown>;
  defaults?: Record<string, unknown>;
  hidden: string[];
  refs: RefOptions;
  owners: string[];
  goTo?: string;
  canDelete: boolean;
  readOnly: boolean;
  title?: string;
  onDeleted?: () => void;
  deletedHref?: string;
  close: () => void;
}) {
  const def = ENTITIES[entity];
  // Read-only is how interns get this form: no money fields for them. (The
  // server has already taken the values out of the record.)
  const fields = useMemo(
    () => visibleFields(entity, readOnly ? "viewer" : "manager"),
    [entity, readOnly],
  );
  const router = useRouter();
  const toast = useToast();
  const [saving, startSaving] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const start = useMemo(() => {
    const source = { ...(defaults ?? {}), ...(record ?? {}) };
    const values: Values = {};
    for (const field of fields) {
      values[field.key] =
        !record && field.follows && source[field.key] === undefined
          ? field.follows.value(String(values[field.follows.key] ?? ""))
          : initialValue(field, source[field.key]);
    }
    return values;
  }, [fields, defaults, record]);
  const [values, setValues] = useState<Values>(start);
  // Fields set by hand, which stop following another field (FieldDef.follows).
  const setByHand = useRef(new Set<string>());
  // A file picked for a "file" field (a cost's bill), uploaded on save.
  const [picked, setPicked] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  // The People list, for a "payer" field (who paid a cost); read when the form opens.
  const wantsPayers = !readOnly && fields.some((field) => field.type === "payer");
  const [payers, setPayers] = useState<{ value: string; label: string }[] | null>(null);
  useEffect(() => {
    if (!wantsPayers) return;
    let live = true;
    payerChoices()
      .then((list) => live && setPayers(list))
      .catch(() => live && setPayers([]));
    return () => {
      live = false;
    };
  }, [wantsPayers]);

  useEffect(
    () => () => {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    },
    [],
  );

  const set = (key: string, value: string | boolean) => {
    setByHand.current.add(key);
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (!record) {
        for (const field of fields) {
          if (field.follows?.key === key && !setByHand.current.has(field.key))
            next[field.key] = field.follows.value(String(value));
        }
      }
      return next;
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      if (field.type === "file") {
        // Never sent as a path: "" clears a saved file, a new one goes up
        // first and is sent as bill_upload.
        if (start[field.key] && !values[field.key]) payload[field.key] = "";
        continue;
      }
      if (hidden.includes(field.key)) {
        // Fixed by the page: only sent when adding.
        if (!record && defaults && field.key in defaults)
          payload[field.key] = values[field.key];
        continue;
      }
      // A field hidden by another one's value is cleared.
      payload[field.key] = visible(field, values)
        ? values[field.key]
        : field.type === "bool"
          ? false
          : "";
    }
    setError(null);
    startSaving(async () => {
      if (picked) {
        setUploading(true);
        const sent = await uploadBill(picked);
        setUploading(false);
        if (!sent.ok) {
          setError(sent.message);
          return;
        }
        payload.bill_upload = sent.upload;
      }
      const result = await saveRecord(entity, record?.id ?? null, payload);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("success", result.message ?? "Saved");
      close();
      if (!record && goTo && result.id) router.push(`${goTo}${result.id}`);
    });
  };

  const remove = () => {
    if (!record) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      // Long enough to read what else gets deleted.
      confirmTimer.current = setTimeout(
        () => setConfirmDelete(false),
        DELETE_NOTES[entity] ? 8000 : 4000,
      );
      return;
    }
    startSaving(async () => {
      const result = await removeRecord(entity, record.id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast(
        "success",
        `${def.noun.charAt(0).toUpperCase()}${def.noun.slice(1)} deleted`,
      );
      close();
      if (onDeleted) onDeleted();
      else if (deletedHref) router.push(deletedHref);
    });
  };

  const heading = title ?? (record ? `Edit ${def.noun}` : `New ${def.noun}`);

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
        <Dialog.Title className="text-[15px] font-medium">
          {heading}
        </Dialog.Title>
        <Dialog.Description className="sr-only">
          {readOnly
            ? "You can read this but not change it."
            : `Fill in the ${def.noun}'s details and save.`}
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

      {/* A plain div scrolls; a fieldset as the scroll box doesn't in every browser. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <fieldset
          disabled={readOnly || saving}
          className="m-0 grid min-w-0 gap-x-4 gap-y-3.5 border-0 p-0 sm:grid-cols-2"
        >
          {fields
            .filter(
              (field) => !hidden.includes(field.key) && visible(field, values),
            )
            .map((field) => {
              const id = `community-${entity}-${field.key}`;
              const value = values[field.key];
              const label = (
                <label
                  htmlFor={id}
                  className="mb-1 block text-[12px] text-[var(--i-muted)]"
                >
                  {field.label}
                  {field.required ? (
                    <span className="text-[var(--i-accent-text)]"> *</span>
                  ) : null}
                </label>
              );
              const help = field.help ? (
                <p className="mt-1 text-[11.5px] leading-snug text-[var(--i-faint)]">
                  {field.help}
                </p>
              ) : null;
              const wrap = (control: ReactNode) => (
                <div
                  key={field.key}
                  className={cn(
                    "min-w-0",
                    (field.wide || field.type === "textarea") &&
                      "sm:col-span-2",
                  )}
                >
                  {label}
                  {control}
                  {help}
                </div>
              );
              const text = typeof value === "string" ? value : "";
              switch (field.type) {
                case "textarea":
                  return wrap(
                    <textarea
                      id={id}
                      value={text}
                      onChange={(event) => set(field.key, event.target.value)}
                      rows={field.key === "body" ? 4 : 3}
                      maxLength={field.max}
                      required={field.required}
                      placeholder={field.placeholder}
                      className={textareaClass}
                    />,
                  );
                case "select":
                case "currency": {
                  const list =
                    field.type === "currency"
                      ? CURRENCIES
                      : (field.options ?? []);
                  return wrap(
                    <Select
                      id={id}
                      value={text}
                      onChange={(next) => set(field.key, next)}
                      options={list}
                    />,
                  );
                }
                case "payer": {
                  const list = payers ?? [];
                  const known = !text || list.some((option) => option.value === text);
                  return wrap(
                    <Select
                      id={id}
                      value={text}
                      onChange={(next) => set(field.key, next)}
                      options={[
                        { value: "", label: "Studio1 (paid the vendor)" },
                        ...(known ? [] : [{ value: text, label: payers ? text : "Loading…" }]),
                        ...list,
                      ]}
                    />,
                  );
                }
                case "ref": {
                  const list = (refs[field.ref!] ?? []).filter(
                    (option) => option.value !== record?.id,
                  );
                  const known =
                    !text || list.some((option) => option.value === text);
                  // Blank submits "" (saved as null). Optional refs offer
                  // "None"; required ones show "Pick one" until picked, and
                  // the browser's required check stops a blank save.
                  return wrap(
                    <Select
                      id={id}
                      value={text}
                      onChange={(next) => set(field.key, next)}
                      required={field.required}
                      placeholder="Pick one"
                      options={[
                        ...(field.required
                          ? []
                          : [{ value: "", label: "None" }]),
                        ...(known ? [] : [{ value: text, label: "Current" }]),
                        ...list,
                      ]}
                    />,
                  );
                }
                case "bool":
                  return (
                    <label
                      key={field.key}
                      className="flex items-center gap-2 self-end pb-1.5 text-[13px]"
                    >
                      <input
                        type="checkbox"
                        checked={value === true}
                        onChange={(event) =>
                          set(field.key, event.target.checked)
                        }
                        className="size-4 accent-[var(--i-accent)]"
                      />
                      {field.label}
                    </label>
                  );
                case "date":
                  return wrap(
                    <DateField id={id} value={text} onChange={(next) => set(field.key, next)} required={field.required} />,
                  );
                case "time":
                  return wrap(<TimeField id={id} value={text} onChange={(next) => set(field.key, next)} />);
                case "file": {
                  const link =
                    typeof record?.receipt_url === "string" && record.receipt_url
                      ? record.receipt_url
                      : null;
                  return wrap(
                    <div className="grid gap-2">
                      {text && record && !picked ? (
                        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--i-line)] px-3 py-2 text-[13px]">
                          <FilePdf size={15} className="shrink-0 text-[var(--i-muted)]" />
                          <a
                            href={`/community/budget/bill/${record.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 flex-1 truncate font-medium hover:underline"
                          >
                            {typeof record.receipt_name === "string" && record.receipt_name
                              ? record.receipt_name
                              : "Open the bill"}
                          </a>
                          <button
                            type="button"
                            onClick={() => set(field.key, "")}
                            className={buttonClass("ghost", "sm")}
                          >
                            Remove
                          </button>
                        </div>
                      ) : null}
                      {!text && link && !picked ? (
                        <p className="text-[12.5px] text-[var(--i-muted)]">
                          Saved as a link:{" "}
                          <a href={link} target="_blank" rel="noopener noreferrer" className="underline">
                            open it
                          </a>
                          . Add the file to keep it here.
                        </p>
                      ) : null}
                      {picked ? (
                        <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[var(--i-line)] px-3 py-2 text-[13px]">
                          <FilePdf size={15} className="shrink-0 text-[var(--i-muted)]" />
                          <span className="min-w-0 flex-1 truncate">{picked.name}</span>
                          <button
                            type="button"
                            onClick={() => setPicked(null)}
                            className={buttonClass("ghost", "sm")}
                          >
                            Remove
                          </button>
                        </div>
                      ) : (
                        <input
                          id={id}
                          type="file"
                          accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
                          onChange={(event) => setPicked(event.target.files?.[0] ?? null)}
                          className="block w-full text-[12.5px] text-[var(--i-muted)] file:mr-3 file:h-8 file:rounded-lg file:border file:border-[var(--i-line)] file:bg-[var(--i-panel)] file:px-3 file:text-[12.5px] file:font-medium file:text-[var(--i-ink)] hover:file:bg-[var(--i-hover)]"
                        />
                      )}
                    </div>,
                  );
                }
                case "owner":
                case "channel":
                case "text": {
                  const suggestions =
                    field.type === "owner"
                      ? owners.map((email) => ({
                          value: email,
                          label: ownerName(email),
                        }))
                      : field.type === "channel"
                        ? Object.values(CHANNELS).map((label) => ({
                            value: label,
                            label,
                          }))
                        : (field.suggestions ?? []).map((item) => ({
                            value: item,
                            label: item,
                          }));
                  return wrap(
                    <>
                      <SuggestInput
                        id={id}
                        type="text"
                        value={text}
                        onChange={(next) => set(field.key, next)}
                        options={suggestions}
                        maxLength={field.max ?? 200}
                        required={field.required}
                        placeholder={field.placeholder}
                      />
                    </>,
                  );
                }
                default:
                  return wrap(
                    <input
                      id={id}
                      type={field.type === "email" ? "email" : "text"}
                      inputMode={
                        field.type === "int"
                          ? "numeric"
                          : field.type === "money"
                            ? "decimal"
                            : field.type === "url"
                              ? "url"
                              : undefined
                      }
                      value={text}
                      onChange={(event) => set(field.key, event.target.value)}
                      required={field.required}
                      placeholder={
                        field.placeholder ??
                        (field.type === "money"
                          ? "25000"
                          : field.type === "url"
                            ? "https://"
                            : undefined)
                      }
                      className={cn(
                        inputClass(),
                        (field.type === "int" || field.type === "money") &&
                          "tabular-nums",
                      )}
                    />,
                  );
              }
            })}
        </fieldset>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--i-line)] bg-[var(--i-panel)] px-5 py-3">
        <div className="min-w-0 flex-1">
          {error ? (
            <p
              role="alert"
              className="text-[12.5px] text-rose-700 dark:text-rose-300"
            >
              {error}
            </p>
          ) : record && canDelete && !readOnly ? (
            <>
              <button
                type="button"
                onClick={remove}
                disabled={saving}
                className={buttonClass(
                  confirmDelete ? "danger" : "ghost",
                  "sm",
                )}
              >
                <Trash size={14} />{" "}
                {confirmDelete ? "Click again to delete" : "Delete"}
              </button>
              {/* What else goes with it, before the second click. */}
              {confirmDelete && DELETE_NOTES[entity] ? (
                <p
                  role="alert"
                  className="mt-1.5 text-[12px] leading-snug text-rose-700 dark:text-rose-300"
                >
                  {DELETE_NOTES[entity]}
                </p>
              ) : null}
            </>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Dialog.Close asChild>
            <button type="button" className={buttonClass("ghost")}>
              {readOnly ? "Close" : "Cancel"}
            </button>
          </Dialog.Close>
          {readOnly ? null : (
            <button
              type="submit"
              disabled={saving}
              className={buttonClass("accent")}
            >
              {uploading ? "Uploading the bill…" : saving ? "Saving…" : record ? "Save" : `Add ${def.noun}`}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
