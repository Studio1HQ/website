import type { ReactNode } from "react";
import {
  CaretRight,
  CheckCircle,
  CircleNotch,
  Clock,
  FilePdf,
  FileText,
  Lightning,
  XCircle,
} from "@/components/internal/icons";
import { ApproveTick } from "@/components/internal/inbound/lead-controls";
import {
  CheckNowButton,
  ProspectKitButton,
  WatchSwitch,
} from "@/components/internal/outreach/agent-controls";
import {
  Card,
  CardTitle,
  ExternalLink,
  Notice,
  formatDate,
  relativeDate,
} from "@/components/internal/ui";
import { fitLabel } from "@/lib/internal/gtm/fit";
import { signalKindLabel, type AgentSignal } from "@/lib/internal/gtm/signals";
import { prospectAgentState } from "@/lib/internal/gtm/watch";
import { groupFiles, runSummary } from "@/lib/internal/inbound/lead-page";
import {
  GTM_MIGRATION_HINT,
  type AgentEvent,
  type AgentFile,
  type CompanyFit,
} from "@/lib/internal/inbound/schema";
import {
  eventKindLabel,
  failureText,
  fileKindLabel,
  fileSize,
  queuedBy,
  shortError,
} from "@/lib/internal/inbound/wording";
import type { Part } from "@/lib/internal/gtm/prospects";
import { cn } from "@/lib/utils";

/**
 * The Agent panel on a prospect's Outreach page: how well the company
 * fits and why to talk now, the watch switch, what the agent is doing or
 * did last (with its report's three lists) and the files it made. One
 * card; what's long scrolls inside it. Everything the agent wrote came
 * from outside material, so it is plain text, never HTML or Markdown, and
 * a link is a link only when it is https (checked when the row was read).
 */

function Section({
  label,
  action,
  children,
}: {
  label: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 border-t border-[var(--i-line)] pt-3 first:border-t-0 first:pt-0">
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 className="text-[12px] text-[var(--i-muted)]">{label}</h3>
        {action}
      </div>
      <div className="mt-1 text-[13px] leading-relaxed text-[var(--i-ink)]">
        {children}
      </div>
    </section>
  );
}

function Items({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-2">
      <p className="text-[12px] text-[var(--i-muted)]">{label}</p>
      <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[var(--i-ink-2)] marker:text-[var(--i-faint)]">
        {items.map((item, index) => (
          <li key={index} className="whitespace-pre-wrap break-words">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Hint({ children }: { children: ReactNode }) {
  return <p className="text-[12.5px] text-[var(--i-muted)]">{children}</p>;
}

/** What the agent is doing now, or did last, for this company. */
function Work({ events }: { events: AgentEvent[] }) {
  const { now, last } = prospectAgentState(events);
  if (!now && !last)
    return (
      <Hint>The agent hasn&apos;t done anything for this company yet.</Hint>
    );
  const summary = last ? runSummary(last) : null;
  return (
    <div className="space-y-1.5">
      {now ? (
        <p className="flex items-start gap-2 text-[13px] text-[var(--i-ink-2)] [&>svg]:mt-0.5 [&>svg]:shrink-0">
          {now.status === "running" ? (
            <CircleNotch size={14} className="motion-safe:animate-spin" />
          ) : (
            <Clock size={14} />
          )}
          <span className="min-w-0">
            {now.status === "running" ? "Working on" : "Waiting to start"}{" "}
            <span className="font-medium text-[var(--i-ink)]">
              {eventKindLabel(now.kind)}
            </span>
            <span className="text-[var(--i-muted)]">
              {" "}
              · {queuedBy(now.created_by)}
            </span>
          </span>
        </p>
      ) : null}
      {last ? (
        <div>
          <p
            className={cn(
              "flex items-start gap-2 text-[13px] [&>svg]:mt-0.5 [&>svg]:shrink-0",
              last.status === "failed"
                ? "text-rose-700 dark:text-rose-300"
                : "text-[var(--i-ink-2)]",
            )}
          >
            {last.status === "failed" ? (
              <XCircle size={14} />
            ) : (
              <CheckCircle size={14} className="text-[var(--i-muted)]" />
            )}
            <span className="min-w-0 break-words">
              <span className="font-medium">{eventKindLabel(last.kind)}</span>
              {last.status === "failed"
                ? `: ${shortError(failureText(last.error), 200) || "it stopped without saying why"}`
                : last.status === "cancelled"
                  ? ", cancelled"
                  : ""}
              <span
                className="text-[var(--i-muted)]"
                title={formatDate(last.finished_at ?? last.created_at)}
              >
                {" "}
                · {relativeDate(last.finished_at ?? last.created_at)}
              </span>
            </span>
          </p>
          {last.status === "done" && summary?.line ? (
            <p className="mt-1 whitespace-pre-wrap break-words text-[13px] text-[var(--i-ink-2)]">
              {summary.line}
            </p>
          ) : null}
          {last.status === "done" && summary?.fold ? (
            <details className="group/fold mt-1">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-[12.5px] text-[var(--i-muted)] hover:text-[var(--i-ink)] [&::-webkit-details-marker]:hidden">
                <CaretRight
                  size={12}
                  className="shrink-0 transition-transform group-open/fold:rotate-90"
                />
                The whole report
              </summary>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[var(--i-ink-2)]">
                {summary.fold}
              </p>
            </details>
          ) : null}
          {last.status === "done" ? (
            <>
              <Items label="Done" items={last.done_items} />
              <Items label="Waiting on you" items={last.waiting_items} />
              <Items label="Next" items={last.next_items} />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The files the agent made, newest version of each, opened through the signed-link route. */
function FileList({
  files,
  isFounder,
}: {
  files: AgentFile[];
  isFounder: boolean;
}) {
  if (!files.length)
    return <Hint>No files yet. A prospect kit adds its one-pager here.</Hint>;
  const groups = groupFiles(files).sort(
    (a, b) =>
      Number(b.versions[0].kind === "one_pager") -
      Number(a.versions[0].kind === "one_pager"),
  );
  return (
    <ul className="space-y-2.5">
      {groups.map(({ name, versions }) => {
        const file = versions[0];
        const Icon = file.kind === "one_pager" ? FilePdf : FileText;
        return (
          <li key={name} className="flex min-w-0 gap-2.5">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--i-sunken)] text-[var(--i-muted)] ring-1 ring-inset ring-[var(--i-line)]">
              <Icon size={15} />
            </span>
            <div className="min-w-0 flex-1">
              {/* A plain link: the route signs a short-lived address at the click. */}
              <a
                href={`/outreach/files/${file.id}`}
                target="_blank"
                rel="noopener noreferrer"
                title={file.name}
                className="block truncate text-[13px] font-medium text-[var(--i-ink)] underline decoration-transparent underline-offset-[3px] hover:decoration-[var(--i-accent)]"
              >
                {file.name}
              </a>
              <p className="text-[12px] text-[var(--i-muted)]">
                {fileKindLabel(file.kind)} · {fileSize(file.bytes)} ·{" "}
                <span title={formatDate(file.created_at)}>
                  {relativeDate(file.created_at)}
                </span>
                {versions.length > 1 ? ` · ${versions.length} versions` : ""}
              </p>
              <div className="mt-1">
                {isFounder ? (
                  <ApproveTick
                    fileId={file.id}
                    approved={file.approved_to_send}
                  />
                ) : file.approved_to_send ? (
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--i-ink-2)]">
                    <CheckCircle size={13} /> Approved to send
                  </span>
                ) : null}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function AgentPanel({
  orgId,
  fit,
  whyNow,
  events,
  files,
  blocked,
  watch,
  isFounder,
  className,
}: {
  orgId: string;
  /** Why the agent can't be asked anything for this company now (its stage), or null. */
  blocked: string | null;
  fit: Part<CompanyFit | null>;
  /** The newest signal nobody dismissed, or null; a failed part when signals can't be read. */
  whyNow: Part<AgentSignal | null>;
  events: Part<AgentEvent[]>;
  files: Part<AgentFile[]>;
  watch: {
    /** Whether the column is there (the migration ran). */
    ready: boolean;
    on: boolean;
    /** Why it can't be switched on now, or null when it can. */
    problem: string | null;
    /** Days between the daily job's checks, and whether that job queues checks at all. */
    everyDays: number;
    dailyOn: boolean;
    /** When the last signal check was queued, if ever. */
    lastCheck: string | null;
  };
  isFounder: boolean;
  className?: string;
}) {
  const busy =
    events.ok &&
    events.value.some(
      (event) => event.status === "queued" || event.status === "running",
    );
  // The GTM migration not run: one hint at the top, and the parts say so briefly.
  const notThere =
    !watch.ready || (!fit.ok && fit.missing) || (!whyNow.ok && whyNow.missing);
  const failed = (part: { ok: false; missing: boolean; message: string }) =>
    part.missing ? "Not there yet." : part.message;
  // Why the buttons are off, if they are: the stage first, then a run in hand.
  const why = blocked
    ? blocked
    : notThere
      ? "This needs the GTM migration first."
      : !events.ok
        ? events.message
        : busy
          ? "The agent already has something queued or running for this company."
          : null;
  return (
    <Card className={cn("flex min-h-0 flex-col", className)}>
      <CardTitle
        action={
          <ProspectKitButton
            orgId={orgId}
            disabled={Boolean(why)}
            why={why ?? undefined}
          />
        }
      >
        Agent
      </CardTitle>
      <div className="internal-scroll internal-scroll-fade min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-5 pt-1">
        {notThere ? <Notice tone="warning">{GTM_MIGRATION_HINT}</Notice> : null}
        <Section label="Fit">
          {!fit.ok ? (
            <Hint>{failed(fit)}</Hint>
          ) : fit.value ? (
            <>
              <p className="font-medium">{fitLabel(fit.value.level)}</p>
              {fit.value.reasons.length ? (
                <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[var(--i-ink-2)] marker:text-[var(--i-faint)]">
                  {fit.value.reasons.map((reason, index) => (
                    <li key={index} className="break-words">
                      {reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            <Hint>
              No fit yet. The agent adds one when it looks the company up.
            </Hint>
          )}
        </Section>

        <Section label="Why now">
          {!whyNow.ok ? (
            <Hint>{failed(whyNow)}</Hint>
          ) : whyNow.value ? (
            <div>
              <p className="flex items-start gap-1.5 break-words [&>svg]:mt-1 [&>svg]:shrink-0">
                <Lightning
                  size={13}
                  aria-hidden
                  weight={
                    whyNow.value.strength === "strong" ? "fill" : "regular"
                  }
                  className="text-[var(--i-muted)]"
                />
                <span className="min-w-0">{whyNow.value.summary}</span>
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--i-muted)]">
                <span>
                  {signalKindLabel(whyNow.value.kind)}
                  {whyNow.value.strength === "strong" ? ", strong" : ""}
                </span>
                <span aria-hidden>·</span>
                <span title={formatDate(whyNow.value.created_at)}>
                  {relativeDate(whyNow.value.created_at)}
                </span>
                {whyNow.value.source_url ? (
                  <>
                    <span aria-hidden>·</span>
                    <ExternalLink
                      href={whyNow.value.source_url}
                      className="text-[12px]"
                    >
                      Source
                    </ExternalLink>
                  </>
                ) : null}
              </p>
            </div>
          ) : (
            <Hint>No signal yet.</Hint>
          )}
        </Section>

        <Section
          label="Watch"
          action={
            watch.ready && watch.on ? (
              <CheckNowButton
                orgId={orgId}
                disabled={Boolean(why)}
                why={why ?? undefined}
              />
            ) : null
          }
        >
          {!watch.ready ? (
            <Hint>Not there yet.</Hint>
          ) : (
            <div className="space-y-1.5">
              <WatchSwitch
                orgId={orgId}
                watched={watch.on}
                canTurnOn={!watch.problem}
                why={watch.problem ?? undefined}
              />
              <Hint>
                {watch.on
                  ? watch.dailyOn
                    ? `The agent checks it every ${watch.everyDays === 1 ? "day" : `${watch.everyDays} days`}.`
                    : "The daily check is off in Settings. New roles still show up, and you can ask for a check here."
                  : "Watched companies are checked for funding, launches, new roles and more."}
                {watch.lastCheck
                  ? ` Last checked ${relativeDate(watch.lastCheck)}.`
                  : ""}
              </Hint>
            </div>
          )}
        </Section>

        <Section label="What the agent did">
          {events.ok ? (
            <Work events={events.value} />
          ) : (
            <Hint>{failed(events)}</Hint>
          )}
        </Section>

        <Section label="Files">
          {files.ok ? (
            <FileList files={files.value} isFounder={isFounder} />
          ) : (
            <Hint>{failed(files)}</Hint>
          )}
        </Section>
      </div>
    </Card>
  );
}
