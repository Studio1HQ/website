import { weekStart } from "@/lib/internal/clients/schema";
import {
  daysBetween,
  formatDay,
  todayKey,
} from "@/lib/internal/community/schema";
import { latestDone, waitingItems } from "@/lib/internal/inbound/lead-page";
import { oneLineText } from "@/lib/internal/inbound/rules";
import {
  LEAD_EVENT_KINDS,
  type AgentEvent,
} from "@/lib/internal/inbound/schema";
import { stageLabel } from "@/lib/internal/inbound/wording";

/**
 * The Monday pipeline review: which open leads have no next step, which
 * have waited a while on a founder, how many wait on one, and how many
 * drafts and files wait for approval. Worked out from what the dashboard
 * already has, with no model. Pure, so it is tested beside it; the GTM
 * Overview shows it live and app/api/cron/gtm-review posts it each Monday
 * (as one agent_posts row the worker sends to the private leads channel).
 *
 * The post carries company names only: no mail text, no amounts, no
 * people's emails. Each section is at most 8 lines of at most 200
 * characters, and the worker checks the sizes again.
 */

/** The stages a lead is still open at. */
export const OPEN_LEAD_STAGES = [
  "lead",
  "replied",
  "call_booked",
  "proposal",
] as const;

export const REVIEW_LIMITS = {
  /** Lines in one section of the post. */
  lines: 8,
  /** Characters in one line. */
  lineChars: 200,
  /** Characters of a company's name in a line. */
  nameChars: 80,
  /** How many of the oldest leads waiting on a founder are named. */
  oldest: 3,
  /** Days a finished run's questions wait before they count as "a while". */
  waitDays: 5,
} as const;

export const REVIEW_TITLES = {
  noNextStep: "No next step",
  waitingAWhile: "Waiting a while",
  waitingOnFounder: "Waiting on a founder",
  toApprove: "Drafts and files to approve",
} as const;

/** An open lead with its events (any order), as the review reads it. */
export type ReviewLead = {
  id: string;
  name: string;
  stage: string;
  created_at: string;
  follow_up_on: string | null;
  events: AgentEvent[];
};

/** One lead in a section: its line, and how many days it is about. */
export type ReviewItem = {
  id: string;
  name: string;
  line: string;
  days: number;
};

export type PipelineReview = {
  /** The Monday (IST) of the week the review is for, "YYYY-MM-DD". */
  monday: string;
  noNextStep: ReviewItem[];
  waitingAWhile: ReviewItem[];
  waitingOnFounder: { count: number; oldest: ReviewItem[] };
  /** Null where it couldn't be counted. */
  toApprove: { drafts: number | null; files: number | null };
};

export type ReviewPost = {
  title: string;
  sections: { title: string; lines: string[] }[];
};

/** The Monday (IST) of the week this moment falls in. */
export function mondayOf(now: Date): string {
  return weekStart(todayKey(now));
}

/**
 * A lead's own events: the lead kinds only, as the board, the lead page
 * and My day read them. A prospect kit run before the company moved to
 * Inbound waits on a founder to approve its first message, which is a
 * draft, not something the lead waits on.
 */
export function leadEvents<T extends Pick<AgentEvent, "kind">>(
  events: readonly T[],
): T[] {
  return events.filter((event) =>
    (LEAD_EVENT_KINDS as readonly string[]).includes(event.kind),
  );
}

/** The IST day of a timestamp, or "" when it isn't one. */
function dayOf(value: string | null | undefined): string {
  if (!value) return "";
  const time = Date.parse(value);
  return Number.isNaN(time) ? "" : todayKey(new Date(time));
}

/** Whole days from a timestamp to today (IST); 0 for today or anything unreadable. */
function daysSince(value: string | null | undefined, today: string): number {
  const day = dayOf(value);
  return day ? Math.max(0, daysBetween(day, today)) : 0;
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * A company's name as one plain line, never empty, with anything shaped
 * like an email address taken out (a name typed with someone's address in
 * it must not carry the address into the post).
 */
export function cleanName(name: string): string {
  const flat = oneLineText(name, REVIEW_LIMITS.nameChars * 2)
    .replace(/<?[^\s<>@]+@[^\s<>@]+>?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return oneLineText(flat, REVIEW_LIMITS.nameChars) || "Unnamed company";
}

/** A line cut to the post's limit. */
export function capLine(line: string): string {
  const flat = line.replace(/\s+/g, " ").trim();
  return flat.length <= REVIEW_LIMITS.lineChars
    ? flat
    : `${flat.slice(0, REVIEW_LIMITS.lineChars - 1).trimEnd()}…`;
}

/** "today", "yesterday", "12 days ago". */
function ago(days: number) {
  return days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

function newestActivity(lead: ReviewLead): string {
  let newest = lead.created_at;
  for (const event of lead.events) {
    const at = event.finished_at ?? event.created_at;
    if (at && (!newest || Date.parse(at) > Date.parse(newest))) newest = at;
  }
  return newest;
}

/**
 * The review for these leads (open ones are picked here) and approval
 * counts, as of `now`:
 *   - No next step: nothing queued or running, nothing waiting on a
 *     founder, no next item and no follow-up date;
 *   - Waiting a while: the newest finished run is 5 or more days old and
 *     still lists something under waiting;
 *   - Waiting on a founder: how many leads list something, and the oldest;
 *   - Drafts and files to approve: counts only.
 * "Waiting" is the lead page's own list (waitingItems): the newest
 * finished run's, unless the founders' answers to it are already on their way.
 */
export function pipelineReview(input: {
  leads: readonly ReviewLead[];
  drafts: number | null;
  files: number | null;
  now: Date;
}): PipelineReview {
  const today = todayKey(input.now);
  const open = input.leads.filter((lead) =>
    (OPEN_LEAD_STAGES as readonly string[]).includes(lead.stage),
  );
  const noNextStep: ReviewItem[] = [];
  const waitingAWhile: ReviewItem[] = [];
  const waiting: ReviewItem[] = [];

  for (const lead of open.map((item) => ({
    ...item,
    events: leadEvents(item.events),
  }))) {
    const name = cleanName(lead.name);
    const busy = lead.events.some(
      (event) => event.status === "queued" || event.status === "running",
    );
    const asks = waitingItems(lead.events);
    const done = latestDone(lead.events);
    const next = done?.next_items.filter((item) => item.trim()) ?? [];
    if (asks.length && done) {
      const days = daysSince(done.finished_at ?? done.created_at, today);
      waiting.push({
        id: lead.id,
        name,
        days,
        line: capLine(
          `${name}, waiting ${days === 0 ? "since today" : plural(days, "day")}`,
        ),
      });
      if (days >= REVIEW_LIMITS.waitDays)
        waitingAWhile.push({
          id: lead.id,
          name,
          days,
          line: capLine(
            `${name}: ${plural(asks.length, "thing")} waiting on a founder for ${plural(days, "day")}`,
          ),
        });
    }
    if (!busy && !asks.length && !next.length && !lead.follow_up_on) {
      const days = daysSince(newestActivity(lead), today);
      noNextStep.push({
        id: lead.id,
        name,
        days,
        line: capLine(
          `${name}, at ${stageLabel(lead.stage)}: nothing planned, last activity ${ago(days)}`,
        ),
      });
    }
  }

  const oldestFirst = (a: ReviewItem, b: ReviewItem) =>
    b.days - a.days || a.name.localeCompare(b.name);
  noNextStep.sort(oldestFirst);
  waitingAWhile.sort(oldestFirst);
  waiting.sort(oldestFirst);
  return {
    monday: weekStart(today),
    noNextStep,
    waitingAWhile,
    waitingOnFounder: {
      count: waiting.length,
      oldest: waiting.slice(0, REVIEW_LIMITS.oldest),
    },
    toApprove: { drafts: input.drafts, files: input.files },
  };
}

/** Nothing worth posting: no lead in any section and nothing to approve. */
export function reviewIsEmpty(review: PipelineReview): boolean {
  return (
    !review.noNextStep.length &&
    !review.waitingAWhile.length &&
    review.waitingOnFounder.count === 0 &&
    !review.toApprove.drafts &&
    !review.toApprove.files
  );
}

/** "Pipeline review, 30 Nov 2026". */
export function reviewTitle(monday: string): string {
  return `Pipeline review, ${formatDay(monday, "0000-00-00")}`;
}

/** A section's lines within the cap: the last line says how many more there are. */
export function cappedLines(
  lines: readonly string[],
  max: number = REVIEW_LIMITS.lines,
): string[] {
  const capped = lines.map(capLine);
  if (capped.length <= max) return capped;
  const shown = capped.slice(0, max - 1);
  return [...shown, `and ${capped.length - shown.length} more`];
}

/** The approval counts as lines; a count that couldn't be read says so. */
export function approvalLines(
  toApprove: PipelineReview["toApprove"],
): string[] {
  const { drafts, files } = toApprove;
  if (drafts === null && files === null)
    return ["Couldn't count what is waiting for approval."];
  const lines: string[] = [];
  if (drafts === null) lines.push("Drafts couldn't be counted.");
  else if (drafts) lines.push(`${plural(drafts, "draft")} to approve`);
  if (files === null) lines.push("Files couldn't be counted.");
  else if (files) lines.push(`${plural(files, "file")} to approve`);
  return lines;
}

/** The lines under "Waiting on a founder": the count, then the oldest few. */
export function founderLines(
  waitingOnFounder: PipelineReview["waitingOnFounder"],
): string[] {
  const { count, oldest } = waitingOnFounder;
  if (!count) return [];
  return [
    `${plural(count, "lead")} ${count === 1 ? "is" : "are"} waiting on a founder`,
    ...oldest.map((item) => item.line),
  ];
}

/**
 * The body of the agent_posts row: the title and the four sections, each
 * capped (a section with nothing in it says "None."). The worker cleans
 * every string and checks the sizes again.
 */
export function reviewPostBody(review: PipelineReview): ReviewPost {
  const section = (title: string, lines: string[]) => ({
    title,
    lines: lines.length ? cappedLines(lines) : ["None."],
  });
  return {
    title: reviewTitle(review.monday),
    sections: [
      section(
        REVIEW_TITLES.noNextStep,
        review.noNextStep.map((item) => item.line),
      ),
      section(
        REVIEW_TITLES.waitingAWhile,
        review.waitingAWhile.map((item) => item.line),
      ),
      section(
        REVIEW_TITLES.waitingOnFounder,
        founderLines(review.waitingOnFounder),
      ),
      section(REVIEW_TITLES.toApprove, approvalLines(review.toApprove)),
    ],
  };
}
