"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { saveClient as saveClientAction } from "@/app/internal/(dashboard)/clients/actions";
import { guarded } from "@/components/internal/guarded";
import { addDays, todayKey } from "@/lib/internal/clients/schema";
import {
  FormDialog,
  FormField,
} from "@/components/internal/clients/client-dialog-shell";
import { useAfterSave } from "@/components/internal/clients/use-after-save";
import { DateField } from "@/components/internal/pickers";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";

const saveClient = guarded(saveClientAction);

/**
 * Pausing a client: the day they're due back and a line on why, both
 * optional. While paused they sit in their own group on the Clients page
 * with these words, and nobody is told there's no plan. Also edits a pause
 * that's already on.
 */
export function PauseDialog({
  clientId,
  name,
  until = null,
  note = "",
  paused = false,
  open: controlled,
  onOpenChange,
  trigger,
}: {
  clientId: string;
  name: string;
  until?: string | null;
  note?: string;
  /** Already paused: this changes the date and the note. */
  paused?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const toast = useToast();
  const afterSave = useAfterSave();
  const [values, setValues] = useState({ until: until ?? "", note });
  const [seen, setSeen] = useState(open);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  // Every opening starts again from what's saved.
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setValues({ until: until ?? "", note });
      setError(null);
    }
  }
  const setOpen = (next: boolean) => {
    if (controlled === undefined) setOwn(next);
    onOpenChange?.(next);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await saveClient(clientId, {
        status: "paused",
        paused_until: values.until,
        status_note: values.note,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("success", paused ? "Saved" : `${name} is paused`);
      if (result.warning) toast("error", result.warning);
      setOpen(false);
      afterSave();
    });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      trigger={trigger}
      title={paused ? `${name} is paused` : `Pause ${name}`}
      description="When they're due back, and why they're paused."
      width="sm"
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={paused ? "Save" : "Pause"}
    >
      <FormField
        id={`pause-until-${clientId}`}
        label="Back on"
        help="Leave it empty if you don't know yet."
      >
        <DateField
          id={`pause-until-${clientId}`}
          value={values.until}
          min={addDays(todayKey(), 1)}
          onChange={(next) =>
            setValues((current) => ({ ...current, until: next }))
          }
          placeholder="Not sure yet"
        />
      </FormField>
      <FormField
        id={`pause-note-${clientId}`}
        label="Why"
        help="Only client managers see this."
      >
        <input
          id={`pause-note-${clientId}`}
          type="text"
          maxLength={300}
          value={values.note}
          onChange={(event) =>
            setValues((current) => ({ ...current, note: event.target.value }))
          }
          placeholder="Paused for a month, starts again with the new release"
          className={inputClass()}
        />
      </FormField>
    </FormDialog>
  );
}

/** Puts a paused client back to work. */
export function ResumeButton({
  clientId,
  name,
}: {
  clientId: string;
  name: string;
}) {
  const toast = useToast();
  const afterSave = useAfterSave();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() =>
        start(async () => {
          const result = await saveClient(clientId, { status: "active" });
          if (!result.ok) {
            toast("error", result.message);
            return;
          }
          toast("success", `${name} is active again`);
          afterSave();
        })
      }
      className={buttonClass("secondary", "sm")}
    >
      {busy ? "Saving…" : "Start again"}
    </button>
  );
}
