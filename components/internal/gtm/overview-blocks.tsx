import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowSquareOut,
  CalendarBlank,
  CheckCircle,
  CircleNotch,
  Lightning,
  ListChecks,
  Tray,
} from "@/components/internal/icons";
import {
  Card,
  CardTitle,
  Notice,
  formatDate,
  relativeDate,
} from "@/components/internal/ui";
import {
  formatDay,
  relativeDay,
  todayKey,
} from "@/lib/internal/community/schema";
import type { GtmLoad } from "@/lib/internal/gtm/drafts";
import {
  SIGNAL_KIND_LABELS,
  type AgentNow,
  type DueFollowUp,
  type FreshSignal,
  type LastPost,
  type ThisWeek,
  type WaitingLead,
} from "@/lib/internal/gtm/overview";
import { GTM_MIGRATION_HINT } from "@/lib/internal/gtm/drafts-shared";
import {
  REVIEW_TITLES,
  approvalLines,
  type PipelineReview,
  type ReviewItem,
} from "@/lib/internal/gtm/review";
import { cn } from "@/lib/utils";

/**
 * The GTM Overview's blocks: one line per item, like My day, each list
 * scrolling inside its own card. Company names, the agent's questions and
 * signal lines come from outside, so they are plain text, never HTML.
 */

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** A card with a title and a list that scrolls inside it. */
function Block({
  title,
  icon,
  action,
  children,
  className,
}: {
  title: string;
  icon: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden", className)}
    >
      <CardTitle action={action}>
        {icon}
        {title}
      </CardTitle>
      <div className="internal-scroll-fade min-h-0 flex-1 overflow-y-auto pb-3 max-lg:max-h-[22rem]">
        {children}
      </div>
    </Card>
  );
}

/** One line of a block: a link with a quiet detail after it. */
function Row({
  href,
  children,
  detail,
  mark = false,
  title,
}: {
  href: string;
  children: ReactNode;
  detail?: ReactNode;
  /** A small accent dot: needs a founder, or a strong signal. */
  mark?: boolean;
  title?: string;
}) {
  return (
    <li>
      <Link
        href={href}
        title={title}
        className="group mx-2 flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-[7px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
      >
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            mark ? "bg-[var(--i-accent)]" : "bg-[var(--i-line-strong)]",
          )}
        />
        <span className="min-w-0 flex-1 truncate text-[13.5px]">
          {children}
          {detail ? (
            <span className="text-[var(--i-muted)]"> · {detail}</span>
          ) : null}
        </span>
        <ArrowRight
          size={13}
          className="shrink-0 text-[var(--i-faint)] transition-colors group-hover:text-[var(--i-ink)]"
        />
      </Link>
    </li>
  );
}

function Quiet({ children }: { children: ReactNode }) {
  return (
    <p className="px-5 py-2 text-[13px] text-[var(--i-muted)]">{children}</p>
  );
}

function Problem({ load }: { load: { missing: boolean; message: string } }) {
  return (
    <div className="px-5 py-1">
      <Notice tone={load.missing ? "warning" : "error"}>{load.message}</Notice>
    </div>
  );
}

/** "Agent is working · 2 queued · 1 failed in 7 days", one quiet line. */
export function AgentLine({
  agent,
  href,
}: {
  agent: AgentNow | null;
  href: string;
}) {
  if (!agent) return <Quiet>Agent status unavailable.</Quiet>;
  const parts = [
    agent.queued ? `${agent.queued} queued` : "nothing queued",
    agent.failed ? `${agent.failed} failed in 7 days` : null,
  ].filter(Boolean);
  return (
    <ul>
      <li>
        <Link
          href={href}
          className="group mx-2 flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-[7px] text-[13.5px] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
        >
          {agent.running ? (
            <CircleNotch
              size={13}
              aria-hidden
              className="shrink-0 text-[var(--i-ink-2)] motion-safe:animate-spin"
            />
          ) : (
            <span
              aria-hidden
              className="size-1.5 shrink-0 rounded-full bg-[var(--i-faint)]"
            />
          )}
          <span className="min-w-0 flex-1 truncate">
            {agent.running ? "Agent is working" : "Agent is idle"}
            <span
              className={
                agent.failed
                  ? "text-rose-700 dark:text-rose-300"
                  : "text-[var(--i-muted)]"
              }
            >
              {" "}
              · {parts.join(" · ")}
            </span>
          </span>
          <ArrowRight
            size={13}
            className="shrink-0 text-[var(--i-faint)] group-hover:text-[var(--i-ink)]"
          />
        </Link>
      </li>
    </ul>
  );
}

/* ------------------------------------------------------------ this week */

export function ThisWeekBlock({
  week,
  agent,
}: {
  week: GtmLoad<ThisWeek>;
  agent: AgentNow | null;
}) {
  return (
    <Block title="This week" icon={<CalendarBlank size={15} />}>
      {!week.ok ? (
        <Problem load={week} />
      ) : (
        <ul>
          <Row
            href="/inbound"
            detail={
              week.value.newLeads.call + week.value.newLeads.mail
                ? `${week.value.newLeads.call} by call, ${week.value.newLeads.mail} by mail`
                : undefined
            }
          >
            {plural(
              week.value.newLeads.call + week.value.newLeads.mail,
              "new lead",
            )}
          </Row>
          <Row href="/inbound">
            {plural(week.value.proposals, "proposal")} out
          </Row>
          <Row href="/inbound?lost=1">
            {week.value.won} won, {week.value.lost} lost
          </Row>
        </ul>
      )}
      <AgentLine agent={agent} href="/inbound" />
      <p className="px-5 pt-1 text-[12px] text-[var(--i-faint)]">
        Since Monday. The agent line covers the last 7 days.
      </p>
    </Block>
  );
}

/* --------------------------------------------------------- waiting on you */

export function WaitingBlock({
  approvals,
  held,
  waiting,
  followUps,
  error,
}: {
  /** The founders' counts; null for anyone else. */
  approvals: {
    drafts: number | null;
    files: number | null;
    missing: boolean;
  } | null;
  held: number;
  waiting: WaitingLead[];
  followUps: DueFollowUp[];
  /** The leads couldn't be read: what to say. */
  error: string | null;
}) {
  const today = todayKey();
  const drafts = approvals?.drafts ?? 0;
  const files = approvals?.files ?? 0;
  const count = drafts + files + held + waiting.length + followUps.length;
  return (
    <Block
      title="Waiting on you"
      icon={<Tray size={15} />}
      action={
        count ? (
          <span className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[12px] font-medium tabular-nums text-[var(--i-ink-2)] dark:bg-white/[0.08]">
            {count}
          </span>
        ) : null
      }
    >
      {count ? (
        <ul>
          {drafts ? (
            <Row href="/gtm/approvals" mark>
              {plural(drafts, "draft")} to approve
            </Row>
          ) : null}
          {files ? (
            <Row href="/gtm/approvals" mark>
              {plural(files, "file")} to approve
            </Row>
          ) : null}
          {held ? (
            <Row href="/inbound/review">
              {plural(held, "held mail")} to sort
            </Row>
          ) : null}
          {waiting.map((lead) => (
            <Row
              key={lead.id}
              href={`/inbound/${lead.id}`}
              mark
              title={lead.first}
              detail={
                lead.days
                  ? `waiting ${plural(lead.days, "day")}`
                  : "since today"
              }
            >
              <span className="font-medium">{lead.name}</span>: {lead.first}
              {lead.more ? `, and ${lead.more} more` : ""}
            </Row>
          ))}
          {followUps.map((lead) => (
            <Row
              key={`follow-${lead.id}`}
              href={`/inbound/${lead.id}`}
              detail={formatDay(lead.day, today)}
            >
              <span className="font-medium">{lead.name}</span>: follow-up due{" "}
              {lead.day <= today
                ? "now"
                : relativeDay(lead.day, today).toLowerCase()}
            </Row>
          ))}
        </ul>
      ) : !error ? (
        <div className="flex flex-col items-center gap-2 px-5 pb-4 pt-6 text-center">
          <CheckCircle
            size={20}
            weight="fill"
            className="text-emerald-600 dark:text-emerald-400"
          />
          <p className="text-[13px] text-[var(--i-muted)]">
            <span className="font-medium text-[var(--i-ink)]">All clear.</span>{" "}
            Nothing is waiting on you.
          </p>
        </div>
      ) : null}
      {error ? <Problem load={{ missing: false, message: error }} /> : null}
      {approvals?.missing ? (
        <Problem load={{ missing: true, message: GTM_MIGRATION_HINT }} />
      ) : null}
    </Block>
  );
}

/* --------------------------------------------------------- fresh signals */

export function SignalsBlock({
  load,
  agent,
}: {
  load: GtmLoad<FreshSignal[]>;
  agent?: AgentNow | null;
}) {
  return (
    <Block
      title="Fresh signals"
      icon={<Lightning size={15} />}
      action={
        load.ok && load.value.length ? (
          <span className="text-[12.5px] tabular-nums text-[var(--i-muted)]">
            {load.value.length}
          </span>
        ) : null
      }
    >
      {!load.ok ? (
        <Problem load={load} />
      ) : !load.value.length ? (
        <Quiet>
          No new signals in the last 7 days. Companies on the watch list are
          checked each day.
        </Quiet>
      ) : (
        <ul>
          {load.value.map((signal) => (
            // Two lines: the company and the kind, then what was found
            // (cut with an ellipsis only at its end), so the reason reads
            // without opening anything.
            <li
              key={signal.id}
              className="mx-2 flex min-w-0 items-start gap-2.5 rounded-lg px-3 py-[7px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
            >
              <span
                aria-label={signal.strong ? "Strong" : undefined}
                className={cn(
                  "mt-[7px] size-1.5 shrink-0 rounded-full",
                  signal.strong
                    ? "bg-[var(--i-accent)]"
                    : "bg-[var(--i-line-strong)]",
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="flex min-w-0 items-center gap-2 text-[13.5px]">
                  <span className="min-w-0 truncate">
                    <Link
                      href={`/outreach/${signal.org_id}`}
                      className="font-medium hover:text-[var(--i-accent-text)]"
                    >
                      {signal.company}
                    </Link>
                    <span className="text-[var(--i-muted)]">
                      {" "}
                      · {SIGNAL_KIND_LABELS[signal.kind] ?? "Other"}
                    </span>
                  </span>
                  <span
                    className="ml-auto shrink-0 text-[12px] text-[var(--i-faint)]"
                    title={formatDate(signal.created_at)}
                  >
                    {relativeDate(signal.created_at)}
                  </span>
                  {signal.source_url ? (
                    <a
                      href={signal.source_url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      aria-label={`Where it was found, for ${signal.company}`}
                      className="shrink-0 text-[var(--i-faint)] hover:text-[var(--i-ink)]"
                    >
                      <ArrowSquareOut size={13} />
                    </a>
                  ) : null}
                </p>
                <p
                  className="truncate text-[13px] text-[var(--i-ink-2)]"
                  title={signal.summary}
                >
                  {signal.summary}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {agent !== undefined ? (
        <AgentLine agent={agent} href="/outreach" />
      ) : null}
    </Block>
  );
}

/* -------------------------------------------------------- pipeline review */

function postLine(post: LastPost | null): string {
  if (!post) return "Shared in the leads channel each Monday";
  const day = formatDay(todayKey(new Date(post.created_at)));
  switch (post.status) {
    case "posted":
      return `Last shared in the leads channel on ${day}`;
    case "queued":
    case "posting":
      return `Going to the leads channel (${day})`;
    case "skipped":
      return `Not shared on ${day}: Slack isn't set up`;
    default:
      return `Sharing on ${day} failed`;
  }
}

function ReviewSection({
  title,
  items,
  count = items?.length ?? 0,
  lines,
  href,
}: {
  title: string;
  items?: ReviewItem[];
  /** How many there are in all, when only some are named. */
  count?: number;
  /** Plain lines instead of leads (the counts). */
  lines?: string[];
  href?: string;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col">
      <h3 className="flex items-center justify-between gap-2 px-3 text-[12.5px] text-[var(--i-muted)]">
        {title}
        {count ? (
          <span className="tabular-nums text-[var(--i-faint)]">{count}</span>
        ) : null}
      </h3>
      <ul className="mt-1 max-h-[12rem] min-h-0 overflow-y-auto lg:max-h-[6.75rem]">
        {items?.length ? (
          items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/inbound/${item.id}`}
                title={item.line}
                className="block truncate rounded-md px-3 py-1 text-[13px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
              >
                {item.line}
              </Link>
            </li>
          ))
        ) : lines?.length ? (
          lines.map((line, index) =>
            href ? (
              <li key={index}>
                <Link
                  href={href}
                  className="block truncate rounded-md px-3 py-1 text-[13px] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]"
                >
                  {line}
                </Link>
              </li>
            ) : (
              <li key={index} className="truncate px-3 py-1 text-[13px]">
                {line}
              </li>
            ),
          )
        ) : (
          <li className="px-3 py-1 text-[13px] text-[var(--i-faint)]">None</li>
        )}
      </ul>
    </div>
  );
}

/**
 * The pipeline review as it stands now: the same four sections the Monday
 * post carries (the approvals section for the founders only).
 */
export function ReviewCard({
  review,
  founder,
  lastPost,
  className,
}: {
  review: PipelineReview | null;
  founder: boolean;
  lastPost: LastPost | null;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-h-0 flex-col", className)}>
      <CardTitle
        action={
          <span className="truncate text-[12.5px] text-[var(--i-muted)]">
            {postLine(lastPost)}
          </span>
        }
      >
        <ListChecks size={15} />
        Pipeline review
      </CardTitle>
      {!review ? (
        <Quiet>
          The leads couldn&apos;t be read just now. Reload in a minute.
        </Quiet>
      ) : (
        <div
          className={cn(
            "grid gap-x-4 gap-y-4 px-2 pb-4 sm:grid-cols-2",
            founder ? "xl:grid-cols-4" : "xl:grid-cols-3",
          )}
        >
          <ReviewSection
            title={REVIEW_TITLES.noNextStep}
            items={review.noNextStep}
          />
          <ReviewSection
            title={REVIEW_TITLES.waitingAWhile}
            items={review.waitingAWhile}
          />
          <ReviewSection
            title={REVIEW_TITLES.waitingOnFounder}
            items={review.waitingOnFounder.oldest}
            count={review.waitingOnFounder.count}
          />
          {founder ? (
            <ReviewSection
              title={REVIEW_TITLES.toApprove}
              lines={approvalLines(review.toApprove)}
              href="/gtm/approvals"
            />
          ) : null}
        </div>
      )}
    </Card>
  );
}
