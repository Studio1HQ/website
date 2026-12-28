/**
 * The Clients page and a client's own page, worked out from the rows: which
 * group a client is in, how its month is going, which finished tasks look
 * like pieces for the client, and the reminder to send them. Pure, for the
 * pages and the tests.
 */

import { istDay } from "@/lib/internal/tasks/report";
import {
  addDays,
  daysBetween,
  shiftMonth,
  monthOf,
  type ClientAccount,
  type Deliverable,
  type DeliverableKind,
  type Engagement,
} from "@/lib/internal/clients/schema";

/* --------------------------------------------------------------- groups */

/**
 * running   there's work on now
 * starting  the work starts later, or nothing is set up yet
 * wrapUp    every project's last day has passed, but the client is still active
 * paused · past (ended or archived) · talking (a prospect)
 */
export type ClientGroup =
  "running" | "starting" | "wrapUp" | "paused" | "past" | "talking";

type Dates = Pick<Engagement, "status" | "starts_on" | "ends_on">;

/** Still to do: not ended, and its last day isn't behind us. */
export function isOpenEngagement(engagement: Dates, today: string) {
  return (
    engagement.status !== "ended" &&
    !(engagement.ends_on && engagement.ends_on < today)
  );
}

function hasBegun(engagement: Dates, today: string) {
  return (
    engagement.status !== "planned" &&
    (!engagement.starts_on || engagement.starts_on <= today)
  );
}

export function clientGroup(
  client: Pick<ClientAccount, "status" | "archived_at">,
  engagements: readonly Dates[],
  today: string,
): ClientGroup {
  if (client.archived_at || client.status === "ended") return "past";
  if (client.status === "paused") return "paused";
  if (client.status === "prospect") return "talking";
  const open = engagements.filter((item) => isOpenEngagement(item, today));
  if (open.some((item) => hasBegun(item, today))) return "running";
  if (open.length || !engagements.length) return "starting";
  return "wrapUp";
}

/** One piece of work with an end (a launch, a campaign), not a month that repeats. */
export function isOneOff(engagements: readonly Pick<Engagement, "type">[]) {
  return (
    engagements.length > 0 &&
    engagements.every(
      (item) => item.type === "campaign" || item.type === "launch_content",
    )
  );
}

/* ------------------------------------------------------- finished tasks */

/** A finished task with a client's tag, as the Clients pages read it. */
export type FinishedTask = {
  id: string;
  title: string;
  email: string;
  done_on: string;
  engagement_id: string;
  /** The piece it was added as (or was part of). */
  deliverable_id: string | null;
  /** A manager said it isn't a piece. */
  checked: boolean;
  /** The first link in its notes: often the live post. */
  link: string | null;
};

/** The first day tasks are offered as pieces: when this began. */
export const CHECK_START = "2026-12-01";

/** Tasks finished since the 1st of last month are offered, so a new month doesn't hide the old one's. */
export function checkFrom(today: string) {
  const from = `${shiftMonth(monthOf(today), -1)}-01`;
  return from > CHECK_START ? from : CHECK_START;
}

/** Not a piece yet, and nobody has said it isn't one. */
export function toCheck<
  T extends Pick<FinishedTask, "deliverable_id" | "checked" | "done_on">,
>(tasks: readonly T[], today: string) {
  const from = checkFrom(today);
  return tasks.filter(
    (task) => !task.deliverable_id && !task.checked && task.done_on >= from,
  );
}

/**
 * Talking, planning and chasing: work, but nothing the client gets. Any of
 * these words leaves a task unticked.
 */
const NOT_A_PIECE =
  /\b(sync|meeting|call|plan|planned|planning|went (?:over|through)|reviewed|review and|and review|follow(?:ed)?[- ]?ups?|followed up|asked|agreed|pitched|for editing|briefed|shared|updated|invoice|payment|reminder|check|schedule|coordinat\w*|assignment|new project|wrap(?:ped)?[- ]up|tracker|outline|script|comments?|proposal|signups|test)\b/i;

/** What a title is about. The earliest match in the title wins. */
const KINDS: readonly [DeliverableKind, RegExp][] = [
  ["cookbook_pr", /\bcookbook\b[^,.]*\bpr\b|\bpr\b[^,.]*\bcookbook\b/i],
  ["cookbook", /\b(?:cookbook|recipe)s?\b/i],
  ["talk", /\b(?:showed|spoke|presented|talk|workshop|devfest|meetup)\b/i],
  ["reddit_post", /\breddit\b/i],
  ["case_study", /\bcase stud(?:y|ies)\b/i],
  ["republish", /\b(?:republish\w*|cross-?post\w*|distribut\w*)\b/i],
  ["video", /\b(?:demo )?(?:videos?|clips?|reels?|shorts)\b/i],
  ["blog", /\b(?:blogs?|articles?|write-?ups?)\b/i],
  ["demo", /\b(?:demos?|sample app|build an?|built an?)\b/i],
  ["launch_post", /\b(?:hn launch|product hunt|launch post)\b/i],
  ["social_post", /\b(?:posted|tweeted|x posts?|linkedin posts?|posts?)\b/i],
  ["audit", /\baudit\b/i],
];

/** What kind of piece a finished task looks like, and whether to tick it for them. */
export function guessPiece(title: string): {
  kind: DeliverableKind;
  tick: boolean;
  withClient: boolean;
} {
  let kind: DeliverableKind = "other";
  let first = Number.POSITIVE_INFINITY;
  for (const [candidate, pattern] of KINDS) {
    const at = title.search(pattern);
    if (at >= 0 && at < first) {
      first = at;
      kind = candidate;
    }
  }
  // "Sent the final video for review": the client has it now.
  const withClient =
    /\bsent\b.*\bfor (?:review|approval)\b/i.test(title) ||
    /\b(?:opened|raised)\b.*\bpr\b/i.test(title);
  return {
    kind,
    tick: kind !== "other" && (withClient || !NOT_A_PIECE.test(title)),
    withClient,
  };
}

/**
 * Two tasks with the same live link are one piece (one person wrote the
 * post, another posted it): only the first stays ticked.
 */
export function untickRepeats<T extends { tick: boolean; link: string | null }>(
  items: readonly T[],
): T[] {
  const seen = new Set<string>();
  return items.map((item) => {
    if (!item.tick || !item.link) return item;
    const key = item.link
      .toLowerCase()
      .replace(/[?#].*$/, "")
      .replace(/\/+$/, "");
    // A video's address is in its query (youtube.com/watch?v=…).
    const id = /[?&]v=([\w-]+)/.exec(item.link)?.[1] ?? "";
    if (seen.has(key + id)) return { ...item, tick: false };
    seen.add(key + id);
    return item;
  });
}

/** The first web link in a task's notes. */
export function linkIn(notes: string | null | undefined) {
  return (
    notes?.match(/https?:\/\/[^\s<>()"']+/i)?.[0].replace(/[.,;:!?]+$/, "") ??
    null
  );
}

/* ------------------------------------------------------------ last work */

/** The last day anything was finished for them: a tagged task or a piece that went live. */
export function lastWork(
  tasks: readonly Pick<FinishedTask, "done_on">[],
  pieces: readonly Pick<Deliverable, "published_at">[],
) {
  return (
    [
      ...tasks.map((task) => task.done_on),
      ...pieces.map((piece) => istDay(piece.published_at) ?? ""),
    ]
      .filter(Boolean)
      .sort()
      .at(-1) ?? null
  );
}

/** Nothing finished for this many days gets said in the accent colour. */
export const QUIET_DAYS = 10;

export function daysAgo(day: string, today: string) {
  const days = daysBetween(day, today);
  return {
    days,
    text: days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`,
    quiet: days > QUIET_DAYS,
  };
}

/** "1 to 31 Jan 2027", "5 Dec to 10 Jan 2027": the month and year once where they're the same. */
export function dayRange(
  from: string,
  to: string,
  day: (value: string) => string,
) {
  if (from.slice(0, 7) === to.slice(0, 7))
    return `${Number(from.slice(8))} to ${day(to)}`;
  return `${day(from)} to ${day(to)}`;
}

/* --------------------------------------------------------------- paused */

/** Where a pause stands: "back on 28 Jan", or that the day has come. */
export function pauseState(
  client: Pick<ClientAccount, "paused_until">,
  today: string,
) {
  const until = client.paused_until ?? null;
  return { until, due: Boolean(until && until <= today) };
}

/* ------------------------------------------------------------- reminder */

export type ReminderPiece = {
  title: string;
  since: string;
  link: string | null;
};

/** A message to send the client about what's waiting on them. Nobody sends it but you. */
export function reminderText(options: {
  contact: string;
  from: string;
  pieces: readonly ReminderPiece[];
  today: string;
  day: (value: string) => string;
}) {
  const { pieces, today, day } = options;
  const first = options.contact.trim().split(/\s+/)[0];
  const one = pieces.length === 1;
  return [
    `Hi ${first || "there"},`,
    "",
    one
      ? "One piece is waiting on you:"
      : `${pieces.length} pieces are waiting on you:`,
    ...pieces.map(
      (piece) =>
        `- ${piece.title}, since ${day(piece.since)}${piece.link ? `: ${piece.link}` : ""}`,
    ),
    "",
    `Could you take a look by ${day(addDays(today, 3))}? If something needs changing, just tell us what and we'll fix it.`,
    "",
    `Thanks,`,
    options.from,
  ].join("\n");
}

/* ------------------------------------------------------- getting ready */

export type ReadyStep = {
  key: "dates" | "contact" | "owner" | "plan" | "stars" | "links";
  label: string;
  done: boolean;
};

/** What to have in place before the first day. */
export function readySteps(input: {
  client: Pick<ClientAccount, "contact_name" | "contact_email">;
  engagement: Pick<
    Engagement,
    "type" | "starts_on" | "ends_on" | "owner"
  > | null;
  /** The first month has its numbers. */
  planned: boolean;
  /** "January". */
  month: string;
  stars: boolean;
  links: number;
}): ReadyStep[] {
  const { client, engagement } = input;
  return [
    {
      key: "dates",
      label: "Dates agreed",
      done: Boolean(engagement?.starts_on),
    },
    {
      key: "contact",
      label: "Contact added",
      done: Boolean(client.contact_name || client.contact_email),
    },
    {
      key: "owner",
      label: "Someone runs it",
      done: Boolean(engagement?.owner),
    },
    { key: "plan", label: `Plan for ${input.month}`, done: input.planned },
    // Growth work is judged by stars, so the count on day one matters.
    ...(engagement?.type === "github_growth"
      ? [
          {
            key: "stars" as const,
            label: "Star count today, and the target",
            done: input.stars,
          },
        ]
      : []),
    { key: "links", label: "Repo, Slack and doc links", done: input.links > 0 },
  ];
}

/** Star readings and the target, both kept as key numbers. */
export const STARS = "GitHub stars";
export const STARS_TARGET = "GitHub stars target";
