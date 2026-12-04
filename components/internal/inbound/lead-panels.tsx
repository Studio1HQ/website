import type { ReactNode } from "react";
import {
  Article,
  CalendarBlank,
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  EnvelopeSimple,
  FilePdf,
  FileText,
  Files,
  Globe,
  Hourglass,
  Minus,
  Phone,
  Presentation,
  UserCircle,
  X,
  XCircle,
} from "@/components/internal/icons";
import { Pill } from "@/components/internal/community/ui";
import { FIT_TONES, STAGE_TONES } from "@/components/internal/inbound/tones";
import {
  formatDay,
  relativeDay,
  todayKey,
} from "@/lib/internal/community/schema";
import {
  ApproveTick,
  LeadMainAction,
  RetryButton,
} from "@/components/internal/inbound/lead-controls";
import {
  Card,
  CardTitle,
  ExternalLink,
  Notice,
  formatDate,
  relativeDate,
} from "@/components/internal/ui";
import {
  askedFor,
  cameInBy,
  canRetry,
  columnName,
  aboutParts,
  fitParts,
  githubShort,
  hostOf,
  leadWhyFit,
  inFlight,
  isMarkdownFile,
  isRunNotes,
  latestDone,
  mailtoHref,
  runState,
  runSummary,
  sortedFiles,
  waitingItems,
  wasResearched,
  type FileGroup,
  type LeadStep,
  type RunTone,
} from "@/lib/internal/inbound/lead-page";
import type {
  AgentEvent,
  AgentFile,
  BoardColumn,
  FileKind,
  FitLevel,
  LeadContact,
  LeadOrg,
} from "@/lib/internal/inbound/schema";
import {
  eventKindLabel,
  failureText,
  fileKindLabel,
  fileSize,
  httpUrl,
  queuedBy,
  shortError,
  usdLabel,
} from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

/**
 * The lead page's panels. Everything here comes from outside (websites, mail,
 * the agent), so it is written as plain text, never as HTML or markdown.
 */

function Count({ n }: { n: number }) {
  return n ? (
    <span className="font-normal tabular-nums text-[var(--i-faint)]">{n}</span>
  ) : null;
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h3 className="text-[12px] text-[var(--i-muted)]">{label}</h3>
      <div className="mt-1 text-[13.5px] leading-relaxed text-[var(--i-ink)]">
        {children}
      </div>
    </div>
  );
}

function Plain({ value, className }: { value: string; className?: string }) {
  return (
    <p className={cn("whitespace-pre-wrap break-words", className)}>{value}</p>
  );
}

/** A fold with a turning caret, for reports and older versions. */
function Fold({
  label,
  openLabel,
  children,
  className,
}: {
  label: string;
  openLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details className={cn("group/fold", className)}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-[12.5px] text-[var(--i-muted)] hover:text-[var(--i-ink)] [&::-webkit-details-marker]:hidden">
        <CaretRight
          size={12}
          className="shrink-0 transition-transform group-open/fold:rotate-90"
        />
        {openLabel ? (
          <>
            <span className="group-open/fold:hidden">{label}</span>
            <span className="hidden group-open/fold:inline">{openLabel}</span>
          </>
        ) : (
          label
        )}
      </summary>
      {children}
    </details>
  );
}

/* ---------------------------------------------------------------- header */

/** The fit the research gave, coloured by how good it is. */
function FitBadge({
  level,
  label,
  title,
}: {
  level: FitLevel;
  label: string;
  title?: string;
}) {
  return (
    <span title={title || undefined} className="inline-flex shrink-0">
      <Pill tone={FIT_TONES[level]}>{label}</Pill>
    </span>
  );
}

function Fact({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 [&>svg]:shrink-0 [&>svg]:text-[var(--i-faint)]">
      {icon}
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
        {children}
      </span>
    </span>
  );
}

/**
 * Under the name: where the lead sits on the board (the board's own column
 * name), its fit, how it reached us, who to talk to and its website.
 */
export function LeadFacts({
  org,
  column,
  contact,
}: {
  org: LeadOrg;
  column: BoardColumn;
  contact: LeadContact | undefined;
}) {
  const fit = fitParts(org.why_fit).fit;
  const website = httpUrl(org.website);
  const came = cameInBy(org.source);
  const mail = contact ? mailtoHref(contact.email) : null;
  const who = contact
    ? [
        contact.name ? (
          <span key="name" className="text-[var(--i-ink)]">
            {contact.name}
          </span>
        ) : null,
        contact.title ? <span key="title">{contact.title}</span> : null,
        contact.email ? (
          mail ? (
            <a
              key="mail"
              href={mail}
              className="truncate underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)] hover:decoration-[var(--i-accent)]"
            >
              {contact.email}
            </a>
          ) : (
            <span key="mail" className="break-all">
              {contact.email}
            </span>
          )
        ) : null,
      ].filter(Boolean)
    : [];
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[var(--i-muted)]">
      <span className="flex items-center gap-1.5">
        <Pill tone={STAGE_TONES[column]}>{columnName(column)}</Pill>
        {fit ? (
          <FitBadge level={fit.level} label={fit.label} title={fit.reasons} />
        ) : null}
      </span>
      {came ? (
        <Fact
          icon={
            org.source === "inbound_email" ? (
              <EnvelopeSimple size={14} />
            ) : (
              <Phone size={14} />
            )
          }
        >
          {came}
        </Fact>
      ) : null}
      {who.length ? (
        <Fact icon={<UserCircle size={14} />}>
          {who.map((part, index) => (
            <span
              key={index}
              className="inline-flex min-w-0 items-center gap-1.5"
            >
              {index ? <span aria-hidden>·</span> : null}
              {part}
            </span>
          ))}
        </Fact>
      ) : null}
      {website ? (
        <Fact icon={<Globe size={14} />}>
          <ExternalLink href={website} className="text-[13px]" />
        </Fact>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ next */

function ItemList({
  items,
  className,
}: {
  items: string[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "list-disc space-y-1 pl-4 text-[var(--i-ink-2)] marker:text-[var(--i-faint)]",
        className,
      )}
    >
      {items.map((item, index) => (
        <li key={index} className="whitespace-pre-wrap break-words pl-0.5">
          {item}
        </li>
      ))}
    </ul>
  );
}

/** What waits on a person: numbered, one row each, so long items stay easy to read. */
function WaitingList({ items }: { items: string[] }) {
  return (
    <ol className="divide-y divide-[var(--i-line)]">
      {items.map((item, index) => (
        <li key={index} className="flex gap-3 py-2.5 first:pt-1.5 last:pb-0">
          <span
            aria-hidden
            className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--i-accent-soft)] text-[11px] font-medium tabular-nums text-[var(--i-accent-text)]"
          >
            {index + 1}
          </span>
          <span className="min-w-0 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[var(--i-ink)]">
            {item}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** A small grey heading over a part of a card. */
function Label({ children }: { children: ReactNode }) {
  return <h3 className="text-[12px] text-[var(--i-muted)]">{children}</h3>;
}

function StatusLine({
  icon,
  tone,
  children,
}: {
  icon: ReactNode;
  tone: "failed" | "plain";
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 text-[13.5px] leading-snug [&>svg]:mt-0.5 [&>svg]:shrink-0",
        tone === "failed"
          ? "text-rose-700 dark:text-rose-300"
          : "text-[var(--i-ink-2)]",
      )}
    >
      {icon}
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/**
 * What needs a person now, with the one button for it (see nextStep):
 * what the agent is waiting on, a run that failed, or what comes next.
 * What the agent already did is in the timeline.
 */
export function LeadNext({
  org,
  events,
  step,
  isFounder,
  followUpOn = null,
}: {
  org: LeadOrg;
  events: AgentEvent[];
  step: LeadStep;
  isFounder: boolean;
  /** The proposal's follow-up date still to come (see pendingFollowUp). */
  followUpOn?: string | null;
}) {
  const done = latestDone(events);
  const busy = inFlight(events);
  const waiting = waitingItems(events);
  const then = done?.next_items ?? [];
  const failed = step?.type === "retry" ? step.event : null;
  const action =
    step?.type === "retry" ? (
      <RetryButton orgId={org.id} eventId={step.event.id} main />
    ) : step?.type === "ask" ? (
      <LeadMainAction
        orgId={org.id}
        stage={org.stage}
        kind={step.kind}
        isFounder={isFounder}
        researched={wasResearched(events)}
      />
    ) : null;
  const quiet =
    org.stage === "won"
      ? "Won. Nothing is waiting on anyone."
      : org.stage === "lost"
        ? "Lost. Nothing is waiting on anyone."
        : !events.length
          ? "The agent hasn't looked at this lead yet."
          : !done
            ? "The agent hasn't finished anything for this lead yet."
            : "Nothing is waiting on you.";
  return (
    <Card
      className={cn(
        waiting.length
          ? "border-orange-200 dark:border-orange-500/30"
          : failed
            ? "border-rose-200 dark:border-rose-500/30"
            : null,
      )}
    >
      <CardTitle action={action}>
        {waiting.length ? (
          <span
            aria-hidden
            className="size-2 rounded-full bg-[var(--i-accent)]"
          />
        ) : null}
        Next
      </CardTitle>
      <div className="space-y-4 px-5 pb-5 pt-0.5">
        {failed ? (
          <StatusLine icon={<XCircle size={15} />} tone="failed">
            <span className="font-medium">{eventKindLabel(failed.kind)}</span>{" "}
            failed:{" "}
            {shortError(failureText(failed.error), 200).replace(/\.$/, "") ||
              "it stopped without saying why"}
            .
          </StatusLine>
        ) : busy ? (
          <StatusLine
            icon={
              busy.status === "running" ? (
                <CircleNotch size={15} className="animate-spin" />
              ) : (
                <Clock size={15} />
              )
            }
            tone="plain"
          >
            {busy.status === "running"
              ? "The agent is working on"
              : "Waiting for the agent to start"}{" "}
            “{eventKindLabel(busy.kind)}”.
          </StatusLine>
        ) : null}
        {followUpOn ? <FollowUpLine day={followUpOn} /> : null}
        {waiting.length ? (
          <div>
            <Label>Waiting on you · {waiting.length}</Label>
            <WaitingList items={waiting} />
            {!isFounder ? (
              <p className="mt-2.5 text-[12.5px] text-[var(--i-muted)]">
                Only the founders can answer. Ask one of them.
              </p>
            ) : null}
          </div>
        ) : null}
        {then.length ? (
          <div
            className={cn(
              waiting.length && "border-t border-[var(--i-line)] pt-3.5",
            )}
          >
            <Label>{waiting.length ? "After that" : "Then"}</Label>
            <ItemList
              items={then}
              className="mt-1.5 text-[13px] leading-relaxed"
            />
          </div>
        ) : null}
        {waiting.length || then.length ? null : !failed && !busy ? (
          <p className="text-[13px] text-[var(--i-muted)]">{quiet}</p>
        ) : null}
      </div>
    </Card>
  );
}

/** The follow-up date of a lead at Proposal, plainly. */
function FollowUpLine({ day }: { day: string }) {
  const today = todayKey();
  const when = relativeDay(day, today);
  return (
    <p
      className="flex items-center gap-2 text-[13.5px] leading-snug text-[var(--i-ink-2)] [&>svg]:shrink-0 [&>svg]:text-[var(--i-muted)]"
      title="If they haven't replied by then, the agent drafts a short follow-up for a founder to send."
    >
      <CalendarBlank size={15} />
      <span className="min-w-0">
        Follow-up on {formatDay(day, today)}
        {when ? (
          <span className="text-[var(--i-muted)]">
            {" "}
            · {day <= today ? "due now" : when}
          </span>
        ) : null}
      </span>
    </p>
  );
}

/* ----------------------------------------------------------------- files */

const FILE_ICONS: Record<FileKind, typeof FileText> = {
  deck_pdf: FilePdf,
  deck_pptx: Presentation,
  proposal: Article,
  // A prospect's one-pager (contract: file kind one_pager); never a lead's.
  one_pager: FilePdf,
  brief: FileText,
  outline: Files,
  other: FileText,
};

function FileIcon({ kind }: { kind: FileKind }) {
  const Icon = FILE_ICONS[kind] ?? FileText;
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--i-sunken)] text-[var(--i-muted)] ring-1 ring-inset ring-[var(--i-line)]">
      <Icon size={16} />
    </span>
  );
}

function Approval({
  file,
  isFounder,
}: {
  file: AgentFile;
  isFounder: boolean;
}) {
  if (isFounder)
    return <ApproveTick fileId={file.id} approved={file.approved_to_send} />;
  return file.approved_to_send ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-emerald-700 dark:text-emerald-300">
      <CheckCircle size={14} />
      Approved to send
    </span>
  ) : null;
}

/**
 * One version on one row: its name (opens it) over its kind, size and age,
 * with what can be done with it at the right edge.
 */
function FileLine({
  file,
  isFounder,
  muted = false,
}: {
  file: AgentFile;
  isFounder: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
      <div className="min-w-0">
        {/* Markdown opens as a page on the research view; any other file is
            a plain link: the route signs a short-lived address at the click. */}
        <a
          href={
            isMarkdownFile(file)
              ? `/inbound/${file.org_id}/research?${isRunNotes(file) ? "run" : "doc"}=${file.id}`
              : `/inbound/files/${file.id}`
          }
          {...(isMarkdownFile(file)
            ? {}
            : { target: "_blank", rel: "noopener noreferrer" })}
          title={file.name}
          className={cn(
            "block min-w-0 truncate text-[13.5px] font-medium underline decoration-transparent underline-offset-[3px] hover:decoration-[var(--i-accent)]",
            muted ? "text-[var(--i-muted)]" : "text-[var(--i-ink)]",
          )}
        >
          {file.name}
        </a>
        <p className="mt-0.5 text-[12px] text-[var(--i-muted)]">
          {fileKindLabel(file.kind)} · {fileSize(file.bytes)} ·{" "}
          <span title={formatDate(file.created_at)}>
            {relativeDate(file.created_at)}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        {file.open_url ? (
          <ExternalLink href={file.open_url} className="text-[12.5px]">
            Open in Google Slides
          </ExternalLink>
        ) : null}
        <Approval file={file} isFounder={isFounder} />
      </div>
    </div>
  );
}

function FileItem({
  group,
  isFounder,
}: {
  group: FileGroup;
  isFounder: boolean;
}) {
  const [current, ...older] = group.versions;
  return (
    <div className="flex min-w-0 items-start gap-3">
      <FileIcon kind={current.kind} />
      <div className="min-w-0 flex-1 pt-px">
        <FileLine file={current} isFounder={isFounder} />
        {older.length ? (
          <Fold
            label={
              older.length === 1
                ? "1 earlier version"
                : `${older.length} earlier versions`
            }
            className="mt-1.5"
          >
            <div className="mt-2 space-y-2.5 border-l border-[var(--i-line)] pl-3">
              {older.map((file) => (
                <FileLine
                  key={file.id}
                  file={file}
                  isFounder={isFounder}
                  muted
                />
              ))}
            </div>
          </Fold>
        ) : null}
      </div>
    </div>
  );
}

function FileRows({
  groups,
  isFounder,
}: {
  groups: FileGroup[];
  isFounder: boolean;
}) {
  return (
    <ul className="divide-y divide-[var(--i-line)]">
      {groups.map((group) => (
        <li key={group.name} className="min-w-0 py-3 first:pt-1 last:pb-1">
          <FileItem group={group} isFounder={isFounder} />
        </li>
      ))}
    </ul>
  );
}

/**
 * What the agent made: decks and briefs first (what people open and send),
 * the agent's own working files folded under them.
 */
export function LeadFiles({
  files,
  isFounder,
}: {
  files: AgentFile[];
  isFounder: boolean;
}) {
  const sorted = sortedFiles(files);
  // Only working files so far: show them, there's nothing to put first.
  const shown = sorted.main.length ? sorted.main : sorted.working;
  const folded = sorted.main.length ? sorted.working : [];
  return (
    <Card>
      <CardTitle>
        Files <Count n={shown.length + folded.length} />
      </CardTitle>
      <div className="px-5 pb-4 pt-0.5">
        {shown.length ? (
          <FileRows groups={shown} isFounder={isFounder} />
        ) : (
          <p className="pb-1 text-[13px] text-[var(--i-muted)]">
            No files yet. The agent adds its brief and decks here when it makes
            them.
          </p>
        )}
        {folded.length ? (
          <Fold
            label={`Working files · ${folded.length}`}
            className="mt-3 border-t border-[var(--i-line)] pt-3"
          >
            <div className="mt-2">
              <FileRows groups={folded} isFounder={isFounder} />
            </div>
          </Fold>
        ) : null}
      </div>
    </Card>
  );
}

/* -------------------------------------------------------------- timeline */

const RUN_MARK: Record<RunTone, { className: string; icon: ReactNode }> = {
  done: {
    className:
      "bg-[var(--i-sunken)] text-[var(--i-ink-2)] ring-[var(--i-line-strong)]",
    icon: <Check size={12} weight="bold" />,
  },
  waiting: {
    className:
      "bg-[var(--i-accent-soft)] text-[var(--i-accent-text)] ring-orange-300 dark:ring-orange-500/40",
    icon: <Hourglass size={12} />,
  },
  working: {
    className:
      "bg-[var(--i-panel)] text-[var(--i-ink)] ring-[var(--i-line-strong)]",
    icon: <CircleNotch size={12} className="animate-spin" />,
  },
  queued: {
    className: "bg-[var(--i-panel)] text-[var(--i-muted)] ring-[var(--i-line)]",
    icon: <Clock size={12} />,
  },
  failed: {
    className:
      "bg-rose-50 text-rose-600 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/30",
    icon: <X size={12} weight="bold" />,
  },
  cancelled: {
    className: "bg-[var(--i-panel)] text-[var(--i-faint)] ring-[var(--i-line)]",
    icon: <Minus size={12} />,
  },
};

const RUN_TEXT: Record<RunTone, string> = {
  done: "text-[var(--i-muted)]",
  waiting: "font-medium text-[var(--i-accent-text)]",
  working: "text-[var(--i-ink)]",
  queued: "text-[var(--i-muted)]",
  failed: "text-rose-700 dark:text-rose-300",
  cancelled: "text-[var(--i-faint)]",
};

/** A step on the rail: its mark, and the line down to the next one. */
function Step({
  mark,
  markClass,
  last = false,
  children,
}: {
  mark: ReactNode;
  markClass: string;
  last?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={cn("relative pl-9", !last && "pb-5")}>
      {!last ? (
        <span
          aria-hidden
          className="absolute bottom-0 left-3 top-7 w-px -translate-x-1/2 bg-[var(--i-line)]"
        />
      ) : null}
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-0 flex size-6 items-center justify-center rounded-full ring-1 ring-inset",
          markClass,
        )}
      >
        {mark}
      </span>
      {children}
    </li>
  );
}

function StepHead({
  title,
  meta,
  when,
}: {
  title: ReactNode;
  meta?: string;
  when: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 pt-0.5">
      <p className="text-[13.5px]">{title}</p>
      <p className="text-[12px] text-[var(--i-muted)]" title={formatDate(when)}>
        {meta ? `${meta} · ` : ""}
        {relativeDate(when)}
      </p>
    </div>
  );
}

/**
 * Each run of the agent, newest first, on a rail: what it was, its state,
 * who or what asked for it and when, its result in one line and the full
 * report folded. The rail ends where the lead came in.
 */
export function LeadTimeline({
  org,
  events,
  isFounder,
  retryElsewhere,
  spent,
  spentPartial = false,
}: {
  org: LeadOrg;
  events: AgentEvent[];
  isFounder: boolean;
  /** The failed run whose Try again is already the page's main button. */
  retryElsewhere: string | null;
  /**
   * What the agent has spent on this lead, in known dollars (null: nothing
   * recorded). Founders only: the page leaves it out for everyone else.
   */
  spent?: number | null;
  /** More usage than was read: the amount is a floor. */
  spentPartial?: boolean;
}) {
  const waiting = waitingItems(events);
  const waitingId = waiting.length ? (latestDone(events)?.id ?? null) : null;
  const came = cameInBy(org.source);
  const today = todayKey();
  return (
    <Card>
      <CardTitle
        action={
          spent === undefined ? null : (
            <span
              className="text-[12.5px] font-normal text-[var(--i-muted)]"
              title="Known cost at list prices. Only the founders see this."
            >
              Spent on this lead:{" "}
              {spent === null
                ? "nothing recorded yet"
                : `${spentPartial ? "at least" : "about"} ${usdLabel(spent)}`}
            </span>
          )
        }
      >
        Timeline <Count n={events.length} />
      </CardTitle>
      <div className="px-5 pb-5 pt-1">
        <ol>
          {events.map((event) => {
            const state = runState(event, waitingId);
            const summary = runSummary(event);
            const failed = event.status === "failed";
            return (
              <Step
                key={event.id}
                mark={RUN_MARK[state.tone].icon}
                markClass={RUN_MARK[state.tone].className}
              >
                <StepHead
                  title={
                    <>
                      <span className="font-medium">
                        {eventKindLabel(event.kind)}
                      </span>
                      <span className={RUN_TEXT[state.tone]}>
                        {" "}
                        · {state.label}
                      </span>
                    </>
                  }
                  meta={queuedBy(event.created_by)}
                  when={event.created_at}
                />
                {event.kind === "proposal_sent" &&
                event.payload.follow_up_on ? (
                  <p className="mt-0.5 text-[12.5px] text-[var(--i-muted)]">
                    Follow-up set for{" "}
                    {formatDay(event.payload.follow_up_on, today)}
                  </p>
                ) : event.kind === "follow_up_due" && event.payload.due_on ? (
                  <p className="mt-0.5 text-[12.5px] text-[var(--i-muted)]">
                    Due on {formatDay(event.payload.due_on, today)}, with no
                    reply since the proposal
                  </p>
                ) : null}
                {event.kind === "ask" && event.payload.ask ? (
                  <Plain
                    value={event.payload.ask}
                    className="mt-1 line-clamp-3 border-l-2 border-[var(--i-line-strong)] pl-2.5 text-[13px] leading-relaxed text-[var(--i-muted)]"
                  />
                ) : null}
                {failed ? (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-[13px] text-rose-700 dark:text-rose-300">
                      {shortError(failureText(event.error), 200) ||
                        "It stopped without saying why."}
                    </p>
                    {event.id !== retryElsewhere &&
                    canRetry(event, org.stage, isFounder) ? (
                      <RetryButton orgId={org.id} eventId={event.id} />
                    ) : null}
                  </div>
                ) : null}
                {summary.items.length ? (
                  <ItemList
                    items={summary.items}
                    className="mt-1.5 text-[13px] leading-relaxed"
                  />
                ) : summary.line ? (
                  <Plain
                    value={summary.line}
                    className="mt-1 text-[13px] leading-relaxed text-[var(--i-ink-2)]"
                  />
                ) : null}
                {summary.fold ? (
                  <Fold
                    label="Show the full report"
                    openLabel="Hide the report"
                    className="mt-1.5"
                  >
                    <Plain
                      value={summary.fold}
                      className="mt-2 rounded-lg bg-[var(--i-sunken)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--i-ink-2)]"
                    />
                  </Fold>
                ) : null}
              </Step>
            );
          })}
          <Step
            last
            mark={
              org.source === "inbound_email" ? (
                <EnvelopeSimple size={12} />
              ) : (
                <Phone size={12} />
              )
            }
            markClass="bg-[var(--i-panel)] text-[var(--i-muted)] ring-[var(--i-line)]"
          >
            <StepHead
              title={
                <span className="text-[var(--i-ink-2)]">
                  {came || "Came in"}
                </span>
              }
              when={org.created_at}
            />
            {!events.length ? (
              <p className="mt-1 text-[13px] text-[var(--i-muted)]">
                Nothing has been asked of the agent yet.
              </p>
            ) : null}
          </Step>
        </ol>
      </div>
    </Card>
  );
}

/* --------------------------------------------------------------- company */

/**
 * What is known about the company, for reference: what they asked for, why
 * they fit, what they do and their funding. A link to a client comes first.
 */
export function LeadProfile({ org }: { org: LeadOrg }) {
  const asked = askedFor(org.interest, org.source);
  const why = leadWhyFit(org.why_fit);
  const about = aboutParts(org.about);
  const funding = org.funding.trim();
  const conflict = org.conflict.trim();
  const github = githubShort(why.github);
  const facts: [string, string][] = [
    ["Funding", funding],
    ["Team size", about.teamSize],
    ["Industry", about.industry],
    ["GitHub", github],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const checked = why.checkedOn ? formatDay(why.checkedOn) : "—";
  const empty =
    !conflict &&
    !asked.subject &&
    !asked.body &&
    !why.fit &&
    !why.rest &&
    !about.text &&
    !facts.length &&
    !why.sources.length;
  const shownSources = why.sources.slice(0, 6);
  const moreSources = why.sources.slice(6);
  const sourceLink = (url: string) => (
    <a
      key={url}
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="underline-offset-2 hover:underline"
    >
      {hostOf(url)}
    </a>
  );
  const joined = (urls: string[]) =>
    urls.map((url, index) => (
      <span key={url}>
        {index ? <span aria-hidden> · </span> : null}
        {sourceLink(url)}
      </span>
    ));
  return (
    <Card>
      <CardTitle>Company</CardTitle>
      <div className="space-y-4 px-5 pb-5 pt-0.5">
        {conflict ? (
          <Notice tone="warning">
            <span className="font-medium">Close to a client.</span>{" "}
            <span className="whitespace-pre-wrap break-words">{conflict}</span>
          </Notice>
        ) : null}
        {asked.subject || asked.body ? (
          <Group label="What they asked for">
            <div className="border-l-2 border-[var(--i-accent)] pl-3">
              {asked.subject ? (
                <Plain value={asked.subject} className="font-medium" />
              ) : null}
              {asked.body ? (
                <Plain
                  value={asked.body}
                  className={cn(
                    "text-[var(--i-ink-2)]",
                    asked.subject && "mt-0.5",
                  )}
                />
              ) : null}
            </div>
          </Group>
        ) : null}
        {about.text ? (
          <Group label="What they do">
            <Plain value={about.text} className="text-[var(--i-ink-2)]" />
          </Group>
        ) : null}
        {facts.length ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-[var(--i-muted)]">{label}</dt>
                <dd
                  className="min-w-0 break-words text-[var(--i-ink)]"
                  title={label === "GitHub" ? why.github : undefined}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
        {why.fit || why.rest ? (
          <Group label="Why they fit">
            {why.fit ? (
              <div className="flex items-start gap-2">
                <span className="mt-px">
                  <FitBadge level={why.fit.level} label={why.fit.label} />
                </span>
                {why.fit.reasons ? (
                  <span className="min-w-0 break-words text-[var(--i-ink-2)]">
                    {why.fit.reasons}
                  </span>
                ) : null}
              </div>
            ) : null}
            {why.rest ? (
              <Plain
                value={why.rest}
                className={cn("text-[var(--i-ink-2)]", why.fit && "mt-1.5")}
              />
            ) : null}
          </Group>
        ) : null}
        {shownSources.length || checked !== "—" ? (
          <div className="space-y-1 border-t border-[var(--i-line)] pt-3 text-[12px] text-[var(--i-muted)]">
            {shownSources.length ? (
              <p className="break-words">Sources: {joined(shownSources)}</p>
            ) : null}
            {moreSources.length ? (
              <details>
                <summary className="cursor-pointer">
                  +{moreSources.length} more
                </summary>
                <p className="mt-1 break-words">{joined(moreSources)}</p>
              </details>
            ) : null}
            {checked !== "—" ? (
              <p>Looked up on {checked} from public sources</p>
            ) : null}
          </div>
        ) : null}
        {empty ? (
          <p className="text-[13px] text-[var(--i-muted)]">
            Nothing is known about this company yet. The agent fills this in
            when it researches the lead.
          </p>
        ) : null}
      </div>
    </Card>
  );
}
