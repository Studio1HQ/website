"use client";

import { useState, useTransition, type FormEvent } from "react";
import { saveMilestone as saveMilestoneAction } from "@/app/internal/(dashboard)/clients/actions";
import { guarded } from "@/components/internal/guarded";
import { parseCount } from "@/lib/internal/clients/clean";
import { readingTitle } from "@/lib/internal/clients/numbers";
import { STARS, STARS_TARGET } from "@/lib/internal/clients/overview";
import { todayKey } from "@/lib/internal/clients/schema";
import {
  FormDialog,
  FormField,
  useDialogOpen,
} from "@/components/internal/clients/client-dialog-shell";
import { useAfterSave } from "@/components/internal/clients/use-after-save";
import { useToast } from "@/components/internal/toast";
import { buttonClass, inputClass } from "@/components/internal/ui";

const saveMilestone = guarded(saveMilestoneAction);

/** The repo's star count today and the number we're aiming for, kept as key numbers. */
export function StarsDialog({
  engagementId,
  now,
  target,
  label = "Add both",
}: {
  engagementId: string;
  now: number | null;
  target: number | null;
  label?: string;
}) {
  const toast = useToast();
  const afterSave = useAfterSave();
  const [values, setValues] = useState({ now: "", target: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [open, setOpen] = useDialogOpen(() => {
    setValues({
      now: now === null ? "" : String(now),
      target: target === null ? "" : String(target),
    });
    setError(null);
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const readings = [
      { metric: STARS, before: now, text: values.now },
      { metric: STARS_TARGET, before: target, text: values.target },
    ].map((item) => ({ ...item, value: parseCount(item.text) }));
    if (readings.some((item) => typeof item.value !== "number")) {
      setError("Add both as whole numbers, like 1200.");
      return;
    }
    const changed = readings.filter((item) => item.value !== item.before);
    if (!changed.length) {
      setOpen(false);
      return;
    }
    setError(null);
    start(async () => {
      for (const item of changed) {
        const result = await saveMilestone(null, {
          engagement_id: engagementId,
          happened_on: todayKey(),
          title: readingTitle(item.metric, item.value as number),
          metric: item.metric,
          value: String(item.value),
        });
        if (!result.ok) {
          setError(result.message);
          return;
        }
      }
      toast("success", "Saved");
      setOpen(false);
      afterSave();
    });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" className={buttonClass("secondary", "sm")}>
          {label}
        </button>
      }
      title="GitHub stars"
      description="The star count today and the target."
      width="sm"
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel="Save"
    >
      <FormField id="stars-now" label="Stars today" required>
        <input
          id="stars-now"
          type="text"
          inputMode="numeric"
          required
          value={values.now}
          onChange={(event) =>
            setValues((current) => ({ ...current, now: event.target.value }))
          }
          className={inputClass()}
        />
      </FormField>
      <FormField id="stars-target" label="Target" required>
        <input
          id="stars-target"
          type="text"
          inputMode="numeric"
          required
          value={values.target}
          onChange={(event) =>
            setValues((current) => ({ ...current, target: event.target.value }))
          }
          className={inputClass()}
        />
      </FormField>
    </FormDialog>
  );
}
