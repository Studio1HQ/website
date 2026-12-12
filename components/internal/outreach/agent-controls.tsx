"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  checkSignalsNow as checkSignalsNowAction,
  dismissSignalNow as dismissSignalNowAction,
  makeProspectKit as makeProspectKitAction,
  watchOrg as watchOrgAction,
} from "@/app/internal/(dashboard)/outreach/actions";
import { MagnifyingGlass, Sparkle, X } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import {
  FormDialog,
  LabelledField,
} from "@/components/internal/inbound/form-dialog";
import { useToast } from "@/components/internal/toast";
import { buttonClass, textareaClass } from "@/components/internal/ui";
import { cn } from "@/lib/utils";

const watchOrg = guarded(watchOrgAction);
const makeProspectKit = guarded(makeProspectKitAction);
const checkSignalsNow = guarded(checkSignalsNowAction);
const dismissSignalNow = guarded(dismissSignalNowAction);

/** The most "anything to focus on" takes; the server cuts at the same length. */
const KIT_ASK_MAX = 2_000;

/**
 * The company's place on the agent's watch list, as a switch. Taking it
 * off always works; putting it on is offered only when `canTurnOn` (a
 * prospect at an early stage, and room on the list), and `why` says why
 * not on hover.
 */
export function WatchSwitch({
  orgId,
  watched,
  canTurnOn,
  why,
}: {
  orgId: string;
  watched: boolean;
  canTurnOn: boolean;
  /** Why it can't be switched on now, if it can't. */
  why?: string;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const [shown, setShown] = useOptimistic(watched);
  const disabled = busy || (!shown && !canTurnOn);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={shown}
      disabled={disabled}
      title={!shown && !canTurnOn ? why : undefined}
      onClick={() =>
        start(async () => {
          const next = !shown;
          setShown(next);
          const result = await watchOrg(orgId, next);
          if (result.ok) toast("success", result.message ?? "Saved");
          else toast("error", result.message);
        })
      }
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--i-ring)] disabled:cursor-not-allowed disabled:opacity-60",
        shown
          ? "border-[var(--i-line-strong)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-sm)]"
          : "border-[var(--i-line)] text-[var(--i-ink-2)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-3.5 w-6 shrink-0 rounded-full transition-colors",
          shown ? "bg-[var(--i-accent)]" : "bg-[var(--i-line-strong)]",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 size-2.5 rounded-full bg-white shadow-[var(--i-shadow-sm)] transition-[left]",
            shown ? "left-3" : "left-0.5",
          )}
        />
      </span>
      Watch for signals
    </button>
  );
}

/** "Make a prospect kit": a small dialog with one optional box, what to focus on. */
export function ProspectKitButton({
  orgId,
  disabled = false,
  why,
}: {
  orgId: string;
  /** The agent is already busy for this company, or the company can't have one. */
  disabled?: boolean;
  why?: string;
}) {
  const [ask, setAsk] = useState("");
  const trigger = (
    <button
      type="button"
      disabled={disabled}
      title={disabled ? why : undefined}
      className={buttonClass("secondary", "sm")}
    >
      <Sparkle size={13} /> Make a prospect kit
    </button>
  );
  if (disabled) return trigger;
  return (
    <FormDialog
      trigger={trigger}
      title="Make a prospect kit"
      description="The agent writes a one-page PDF of what Studio1 would do for this company, and a first message for a founder to approve. Nothing is sent from here. It is one agent run."
      submitLabel="Ask the agent"
      onOpen={() => setAsk("")}
      submit={() => makeProspectKit(orgId, { ask })}
    >
      <LabelledField
        label="Anything to focus on (optional)"
        hint={`Up to ${KIT_ASK_MAX.toLocaleString("en-US")} characters. For example: lead with their docs, they just launched v2.`}
      >
        <textarea
          value={ask}
          onChange={(event) => setAsk(event.target.value)}
          rows={6}
          maxLength={KIT_ASK_MAX}
          className={textareaClass}
        />
      </LabelledField>
    </FormDialog>
  );
}

/** "Check for signals now", for a watched company (at most 2 a day; the server says when not). */
export function CheckNowButton({
  orgId,
  disabled = false,
  why,
}: {
  orgId: string;
  disabled?: boolean;
  why?: string;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy || disabled}
      title={disabled ? why : undefined}
      onClick={() =>
        start(async () => {
          const result = await checkSignalsNow(orgId);
          if (result.ok) toast("success", result.message ?? "Queued");
          else toast("error", result.message);
        })
      }
      className={buttonClass("ghost", "sm")}
    >
      <MagnifyingGlass size={13} />
      {busy ? "Asking…" : "Check for signals now"}
    </button>
  );
}

/** "Dismiss" on a signal: puts it away for everyone. */
export function DismissSignalButton({
  signalId,
  label,
}: {
  signalId: string;
  /** What it dismisses, for screen readers: "Dismiss Acme's hiring signal". */
  label: string;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      aria-label={label}
      onClick={() =>
        start(async () => {
          const result = await dismissSignalNow(signalId);
          if (!result.ok) toast("error", result.message);
        })
      }
      className={cn(buttonClass("ghost", "sm"), "h-7 px-2.5 text-[12.5px]")}
    >
      <X size={12} />
      {busy ? "Dismissing…" : "Dismiss"}
    </button>
  );
}
