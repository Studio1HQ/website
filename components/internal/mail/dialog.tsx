"use client";

import type { ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@/components/internal/icons";
import { cn } from "@/lib/utils";

/** The dashboard's standard dialog frame: title, scrolling body, footer row. */
export function MailDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 520,
  locked = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  /** Can't be closed (while emails are going out). */
  locked?: boolean;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) =>
        locked && !next ? undefined : onOpenChange(next)
      }
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
        <Dialog.Content
          style={{ width: `min(${width}px, calc(100vw - 1.5rem))` }}
          onInteractOutside={(event) => locked && event.preventDefault()}
          onEscapeKeyDown={(event) => locked && event.preventDefault()}
          className="internal-pop internal-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[calc(92dvh/var(--s1-zoom,1))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-pop)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[var(--i-line)] px-5 py-3.5">
            <Dialog.Title className="text-[15px] font-medium">
              {title}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              {description ?? title}
            </Dialog.Description>
            {locked ? null : (
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="flex size-8 items-center justify-center rounded-lg text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]"
                >
                  <X size={16} />
                </button>
              </Dialog.Close>
            )}
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {children}
          </div>
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--i-line)] px-5 py-3">
              {footer}
            </div>
          ) : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const labelClass = "mb-1 block text-[12px] text-[var(--i-muted)]";

export function ProgressBar({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  const percent = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={label ?? "Progress"}
        className="h-2 overflow-hidden rounded-full bg-[var(--i-sunken)]"
      >
        <div
          className={cn(
            "h-full rounded-full bg-[var(--i-ink)] transition-[width] duration-300",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export const num = (value: number) => value.toLocaleString("en-IN");
