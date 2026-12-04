"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  approveFile as approveFileAction,
  askAgent as askAgentAction,
  retryEvent as retryEventAction,
  setFollowUp as setFollowUpAction,
} from "@/app/internal/(dashboard)/inbound/actions";
import {
  ArrowClockwise,
  CalendarBlank,
  CaretDown,
  ChatText,
  Globe,
  MagnifyingGlass,
  NotePencil,
  PaperPlaneTilt,
  Sparkle,
  Trophy,
  XCircle,
} from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import {
  FormDialog,
  LabelledField,
} from "@/components/internal/inbound/form-dialog";
import { useToast } from "@/components/internal/toast";
import {
  buttonClass,
  inputClass,
  menuContentClass,
  menuItemClass,
  textareaClass,
} from "@/components/internal/ui";
import { todayKey } from "@/lib/internal/community/schema";
import {
  defaultFollowUp,
  latestFollowUp,
  queueableEvents,
} from "@/lib/internal/inbound/rules";
import type { EventKind } from "@/lib/internal/inbound/schema";
import { cn } from "@/lib/utils";

const askAgent = guarded(askAgentAction);
const retryEvent = guarded(retryEventAction);
const approveFile = guarded(approveFileAction);
const setFollowUp = guarded(setFollowUpAction);

type Action = {
  kind: EventKind;
  label: string;
  title: string;
  description: string;
  submitLabel: string;
  icon: ReactNode;
  /** Mark lost: set apart at the foot of the menu, in red. */
  danger?: boolean;
  /** The one field this asks for, if any. */
  field?: {
    key: "notes" | "answers" | "reason" | "ask";
    label: string;
    hint?: string;
    multiline: boolean;
    /** The most it takes; the server cuts at the same length. */
    max?: number;
  };
  /** A follow-up date it carries: filled in with 5 days on, and can be cleared. */
  followUp?: boolean;
  founderOnly?: boolean;
};

const ACTIONS: Action[] = [
  {
    kind: "lead_created",
    label: "Run research again",
    title: "Run the research again",
    description:
      "The agent looks into this company again and rebuilds its brief. This replaces nothing: earlier files stay as older versions.",
    submitLabel: "Run it again",
    icon: <MagnifyingGlass size={14} />,
  },
  {
    kind: "refresh_profile",
    label: "Look the company up again",
    title: "Look the company up again",
    description:
      "The agent looks the company up again on the web. About, Funding and Why fit on this page are replaced by what it finds, even where they were already filled in. What they asked for stays as it is. If it finds nothing, nothing changes.",
    submitLabel: "Look it up again",
    icon: <Globe size={14} />,
  },
  {
    kind: "call_notes_added",
    label: "Add call notes",
    title: "Add call notes",
    description:
      "What was said on the call. The agent reads them and updates its brief and next steps.",
    submitLabel: "Send to the agent",
    icon: <NotePencil size={14} />,
    field: { key: "notes", label: "Call notes", multiline: true },
  },
  {
    kind: "founder_answers",
    label: "Answer the agent",
    title: "Answer the agent",
    description:
      "Prices, scope and anything else the agent is waiting on. Only the founders see this form.",
    submitLabel: "Send answers",
    icon: <ChatText size={14} />,
    field: {
      key: "answers",
      label: "Your answers",
      hint: "Write them as you would tell a colleague.",
      multiline: true,
    },
    founderOnly: true,
  },
  {
    kind: "ask",
    label: "Ask for something else",
    title: "Ask the agent",
    description:
      "Ask for a change or something new for this lead, in your own words. For example: on slide 4, lead with the ranking result. Each ask is one agent run.",
    submitLabel: "Send to the agent",
    icon: <Sparkle size={14} />,
    field: {
      key: "ask",
      label: "What should it do?",
      hint: "One ask at a time works best.",
      multiline: true,
      max: 2_000,
    },
  },
  {
    kind: "proposal_sent",
    label: "Mark proposal sent",
    title: "Mark the proposal as sent",
    description:
      "Use this once the proposal has gone to them. The lead moves to Proposal. Nothing is sent from here.",
    submitLabel: "Yes, it was sent",
    icon: <PaperPlaneTilt size={14} />,
    followUp: true,
  },
  {
    kind: "won",
    label: "Mark won",
    title: "Mark this lead as won",
    description:
      "They said yes. The lead moves to Won and can't be changed from here afterwards. Are you sure?",
    submitLabel: "Yes, mark it won",
    icon: <Trophy size={14} />,
  },
  {
    kind: "lost",
    label: "Mark lost",
    title: "Mark this lead as lost",
    description:
      "They said no, or went quiet. The lead moves to Lost and can't be changed from here afterwards. Are you sure?",
    submitLabel: "Yes, mark it lost",
    icon: <XCircle size={14} />,
    danger: true,
    field: {
      key: "reason",
      label: "Why was it lost?",
      hint: "A few words is enough.",
      multiline: false,
    },
  },
];

/** The first research reads without "again": it hasn't run before. */
function worded(action: Action, researched: boolean): Action {
  if (action.kind !== "lead_created" || researched) return action;
  return {
    ...action,
    label: "Run the research",
    title: "Run the research",
    description:
      "The agent looks into this company and writes its brief. You'll see it here when it's done.",
    submitLabel: "Run it",
  };
}

/** What a person may ask for at this stage, in menu order. */
function allowedActions(
  stage: string,
  isFounder: boolean,
  researched: boolean,
) {
  const allowed = queueableEvents(stage);
  return ACTIONS.filter(
    (action) =>
      allowed.includes(action.kind) && (!action.founderOnly || isFounder),
  ).map((action) => worded(action, researched));
}

function ActionDialog({
  orgId,
  action,
  trigger,
  open,
  onOpenChange,
}: {
  orgId: string;
  action: Action;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [value, setValue] = useState("");
  const [day, setDay] = useState(() => defaultFollowUp());
  const { field } = action;
  return (
    <FormDialog
      trigger={trigger}
      open={open}
      onOpenChange={onOpenChange}
      title={action.title}
      description={action.description}
      submitLabel={action.submitLabel}
      disabled={Boolean(field) && !value.trim()}
      onOpen={() => {
        setValue("");
        setDay(defaultFollowUp());
      }}
      submit={() =>
        askAgent(orgId, action.kind, {
          ...(field ? { [field.key]: value } : {}),
          ...(action.followUp && day ? { follow_up_on: day } : {}),
        })
      }
    >
      {action.followUp ? <FollowUpField value={day} onChange={setDay} /> : null}
      {field ? (
        <LabelledField label={field.label} hint={field.hint}>
          {field.multiline ? (
            <textarea
              value={value}
              onChange={(event) => setValue(event.target.value)}
              rows={8}
              maxLength={field.max ?? 10_000}
              required
              className={textareaClass}
            />
          ) : (
            <input
              value={value}
              onChange={(event) => setValue(event.target.value)}
              maxLength={500}
              required
              autoComplete="off"
              className={inputClass()}
            />
          )}
        </LabelledField>
      ) : null}
    </FormDialog>
  );
}

/**
 * The follow-up date: a day from today to 90 days on, and a way to have
 * none. Empty means no follow-up.
 */
function FollowUpField({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const today = todayKey();
  return (
    <LabelledField
      label="Follow up on"
      hint={
        value
          ? "If they haven't replied by then, the agent drafts a short follow-up for you to send."
          : "No follow-up. Pick a date to have the agent draft one."
      }
    >
      <span className="flex items-center gap-2">
        <input
          type="date"
          value={value}
          min={today}
          max={latestFollowUp(today)}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputClass(), "w-auto min-w-0 flex-1 sm:flex-none")}
        />
        {value ? (
          <button
            type="button"
            onClick={() => onChange("")}
            className={buttonClass("ghost", "sm")}
          >
            No follow-up
          </button>
        ) : null}
      </span>
    </LabelledField>
  );
}

/** Changes or clears the follow-up date of a lead already at Proposal. */
function FollowUpDialog({
  orgId,
  current,
  onOpenChange,
}: {
  orgId: string;
  current: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [day, setDay] = useState(() =>
    current && current >= todayKey() ? current : defaultFollowUp(),
  );
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={current ? "Change the follow-up date" : "Set a follow-up date"}
      description="Pick another day, or no follow-up at all. The lead stays at Proposal, and nothing is sent by itself."
      submitLabel={day ? "Save the date" : "Save, with no follow-up"}
      disabled={!day && !current}
      submit={() => setFollowUp(orgId, day)}
    >
      <FollowUpField value={day} onChange={setDay} />
    </FormDialog>
  );
}

/** The lead's one main button (see nextStep): opens that action's form. */
export function LeadMainAction({
  orgId,
  stage,
  kind,
  isFounder,
  researched,
}: {
  orgId: string;
  stage: string;
  kind: EventKind;
  isFounder: boolean;
  researched: boolean;
}) {
  const action = allowedActions(stage, isFounder, researched).find(
    (item) => item.kind === kind,
  );
  if (!action) return null;
  return (
    <ActionDialog
      orgId={orgId}
      action={action}
      trigger={
        <button type="button" className={buttonClass("accent", "sm")}>
          {action.label}
        </button>
      }
    />
  );
}

/**
 * Everything else this stage allows, behind one quiet button. Mark lost
 * sits apart at the foot. Each item opens the same form its button did.
 */
export function LeadMoreMenu({
  orgId,
  stage,
  isFounder,
  researched,
  except,
  followUpOn = null,
}: {
  orgId: string;
  stage: string;
  isFounder: boolean;
  researched: boolean;
  /** The main button's action, already on the page. */
  except?: EventKind | null;
  /** The lead's follow-up date, for the item that changes it at Proposal. */
  followUpOn?: string | null;
}) {
  // A new round each time, so the form opens empty.
  const [chosen, setChosen] = useState<{
    kind: EventKind | "follow_up";
    round: number;
  } | null>(null);
  const choose = (kind: EventKind | "follow_up") =>
    setChosen((last) => ({ kind, round: (last?.round ?? 0) + 1 }));
  const actions = allowedActions(stage, isFounder, researched).filter(
    (action) => action.kind !== except,
  );
  const datable = stage === "proposal";
  if (!actions.length && !datable) return null;
  const quiet = actions.filter((action) => !action.danger);
  const danger = actions.filter((action) => action.danger);
  // The follow-up date sits with "Mark proposal sent", before Mark won.
  const wonAt = quiet.findIndex((action) => action.kind === "won");
  const dateAt = wonAt === -1 ? quiet.length : wonAt;
  const open = chosen
    ? actions.find((action) => action.kind === chosen.kind)
    : undefined;
  const item = (action: Action) => (
    <Menu.Item
      key={action.kind}
      onSelect={() => choose(action.kind)}
      className={cn(
        menuItemClass,
        "[&>svg]:shrink-0",
        action.danger
          ? "text-rose-700 dark:text-rose-300"
          : "[&>svg]:text-[var(--i-muted)]",
      )}
    >
      {action.icon}
      {action.label}
    </Menu.Item>
  );
  return (
    <>
      <Menu.Root modal={false}>
        <Menu.Trigger className={buttonClass("secondary", "sm")}>
          More
          <CaretDown size={13} className="-mr-0.5 text-[var(--i-muted)]" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={6} className={menuContentClass}>
            {quiet.slice(0, dateAt).map(item)}
            {datable ? (
              <Menu.Item
                onSelect={() => choose("follow_up")}
                className={cn(
                  menuItemClass,
                  "[&>svg]:shrink-0 [&>svg]:text-[var(--i-muted)]",
                )}
              >
                <CalendarBlank size={14} />
                {followUpOn
                  ? "Change the follow-up date"
                  : "Set a follow-up date"}
              </Menu.Item>
            ) : null}
            {quiet.slice(dateAt).map(item)}
            {(quiet.length || datable) && danger.length ? (
              <Menu.Separator className="-mx-1 my-1 h-px bg-[var(--i-line)]" />
            ) : null}
            {danger.map(item)}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {open && chosen ? (
        <ActionDialog
          key={chosen.round}
          orgId={orgId}
          action={open}
          open
          onOpenChange={(next) => {
            if (!next) setChosen(null);
          }}
        />
      ) : chosen?.kind === "follow_up" ? (
        <FollowUpDialog
          key={chosen.round}
          orgId={orgId}
          current={followUpOn}
          onOpenChange={(next) => {
            if (!next) setChosen(null);
          }}
        />
      ) : null}
    </>
  );
}

export function RetryButton({
  orgId,
  eventId,
  main = false,
}: {
  orgId: string;
  eventId: string;
  /** The page's main button: solid rather than outlined. */
  main?: boolean;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() =>
        start(async () => {
          const result = await retryEvent(orgId, eventId);
          if (result.ok) toast("success", result.message ?? "Queued again");
          else toast("error", result.message);
        })
      }
      className={buttonClass(main ? "accent" : "secondary", "sm")}
    >
      <ArrowClockwise size={13} />
      {busy ? "Queuing…" : "Try again"}
    </button>
  );
}

/** A founder's "Approved to send" tick for one file. */
export function ApproveTick({
  fileId,
  approved,
}: {
  fileId: string;
  approved: boolean;
}) {
  const toast = useToast();
  const [busy, start] = useTransition();
  const [shown, setShown] = useOptimistic(approved);
  return (
    <label
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-[12.5px]",
        shown
          ? "font-medium text-[var(--i-ink)]"
          : "text-[var(--i-muted)] hover:text-[var(--i-ink)]",
      )}
    >
      <input
        type="checkbox"
        checked={shown}
        disabled={busy}
        onChange={(event) => {
          const next = event.target.checked;
          start(async () => {
            setShown(next);
            const result = await approveFile(fileId, next);
            if (!result.ok) toast("error", result.message);
          });
        }}
        className="size-4 accent-[var(--i-accent)]"
      />
      Approved to send
    </label>
  );
}
