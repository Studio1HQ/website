"use client";

import { useState, useTransition, type FormEvent } from "react";
import { wrapUpClient as wrapUpClientAction } from "@/app/internal/(dashboard)/clients/actions";
import { guarded } from "@/components/internal/guarded";
import { FormDialog } from "@/components/internal/clients/client-dialog-shell";
import { useAfterSave } from "@/components/internal/clients/use-after-save";
import { useToast } from "@/components/internal/toast";
import { buttonClass } from "@/components/internal/ui";

const wrapUpClient = guarded(wrapUpClientAction);

/** Closes a client's work: what's still open is listed first, then one press ends it. */
export function WrapUpDialog({
  clientId,
  name,
  left,
  main = false,
}: {
  clientId: string;
  name: string;
  /** What's still open, in words ("5 finished tasks to check"). */
  left: readonly string[];
  /** The page's main action (its work has ended). */
  main?: boolean;
}) {
  const toast = useToast();
  const afterSave = useAfterSave();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await wrapUpClient(clientId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast("success", result.message ?? "Wrapped up");
      setOpen(false);
      afterSave();
    });
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        setError(null);
        setOpen(next);
      }}
      trigger={
        <button
          type="button"
          className={buttonClass(main ? "primary" : "secondary")}
        >
          Wrap up
        </button>
      }
      title={`Wrap up ${name}`}
      description="Ends this client's work and moves them to past clients."
      width="sm"
      onSubmit={submit}
      busy={busy}
      error={error}
      submitLabel={left.length ? "Wrap up anyway" : "Wrap up"}
    >
      {left.length ? (
        <div className="text-[13.5px]">
          <p>Still open:</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[var(--i-ink-2)]">
            {left.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-[13.5px] text-[var(--i-ink-2)]">
        Their projects end and {name} moves to Past clients. The pieces and
        reports stay. You can set them back to Active any time.
      </p>
    </FormDialog>
  );
}
