"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, X } from "@/components/internal/icons";
import { useToast } from "@/components/internal/toast";
import { buttonClass, textareaClass } from "@/components/internal/ui";

/**
 * A reminder for the client about what's waiting on them, written and ready
 * to change. It's only copied: the dashboard never sends it.
 */
export function ReminderDialog({ name, text }: { name: string; text: string }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(text);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("success", "Copied. Paste it into Slack or an email.");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast("error", "Couldn't copy. Select the text and copy it.");
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setValue(text);
        setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <button type="button" className={buttonClass("secondary", "sm")}>
          Write a reminder
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] w-[min(560px,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <Dialog.Title className="min-w-0 truncate text-[15px] font-medium">
              Reminder for {name}
            </Dialog.Title>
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
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            <Dialog.Description className="mb-2 text-[12.5px] text-[var(--i-muted)]">
              Change anything, then copy it into Slack or an email. Nothing is
              sent from here.
            </Dialog.Description>
            <textarea
              aria-label={`Reminder for ${name}`}
              rows={14}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              className={textareaClass}
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--i-line)] px-5 py-3">
            <button
              type="button"
              onClick={copy}
              className={buttonClass("primary")}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />} Copy
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
