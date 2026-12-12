import { daysBetween, todayKey } from "@/lib/internal/community/schema";
import {
  PROSPECT_STAGES,
  eventFitsCompany,
  isProspect,
} from "@/lib/internal/inbound/rules";
import {
  WATCH_LIMITS,
  type AgentEvent,
  type AgentSettings,
} from "@/lib/internal/inbound/schema";

/**
 * Watching an Outreach prospect, and what the agent does for it. Pure: who
 * may be watched, the limits and their words, which watched companies the
 * daily job queues a signal check for, and the Agent panel's state. The
 * contract's exact words are kept here so the site and the worker say the
 * same thing.
 */

/** A person may queue this many signal checks for one company in a day (the worker counts the same). */
export const CHECKS_PER_DAY = 2;

/** The contract's refusals, word for word (the worker writes the same strings). */
export const CHECKED_TODAY = `this company was already checked ${CHECKS_PER_DAY} times today`;
export const WATCH_FULL = `${WATCH_LIMITS.watchedMax} companies are already on the watch list`;

/** Who queues the daily job's checks (agent_events.created_by). */
export const SIGNALS_CRON = "cron:signals";

type Company = {
  kind: string | null | undefined;
  source: string | null | undefined;
  client_id: string | null | undefined;
  stage: string | null | undefined;
};

/** A first letter in capitals and a full stop, for a contract string shown to a person. */
export function sentence(words: string) {
  const text = words.trim();
  if (!text) return "";
  const first = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

/** Whether a company can go on the watch list: a prospect at lead, contacted, replied or not now. */
export function canWatch(org: Company) {
  return isProspect(org) && PROSPECT_STAGES.includes(org.stage ?? "");
}

/**
 * Why a company can't go on the watch list now, or null. Taking one off is
 * always allowed. `watched` is how many are watched now.
 */
export function watchProblem(org: Company, watched: number): string | null {
  if (!isProspect(org))
    return "Only a client prospect that isn't a client yet can be watched.";
  if (!PROSPECT_STAGES.includes(org.stage ?? ""))
    return "Only a company at Lead, Contacted, Replied or Not now can be watched.";
  if (watched >= WATCH_LIMITS.watchedMax)
    return `${sentence(WATCH_FULL)} Take one off first.`;
  return null;
}

/** The instant a day ("YYYY-MM-DD") starts in IST, as an ISO string. */
export function istDayStart(day: string) {
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

type EventLine = Pick<AgentEvent, "org_id" | "kind" | "status" | "created_at">;

/** Whether the agent has something queued or running for this company (any kind). */
export function isBusy(orgId: string, events: readonly EventLine[]) {
  return events.some(
    (event) =>
      event.org_id === orgId &&
      (event.status === "queued" || event.status === "running"),
  );
}

/** Signal checks queued for this company today (IST), any status, by anyone. */
export function checksToday(
  orgId: string,
  events: readonly EventLine[],
  now = new Date(),
) {
  const start = istDayStart(todayKey(now));
  return events.filter(
    (event) =>
      event.org_id === orgId &&
      event.kind === "signal_check" &&
      event.created_at >= start,
  ).length;
}

/**
 * Why a person can't queue an event for this prospect now, or null. Both
 * kinds wait while the agent has something queued or running for the
 * company; a signal check needs the company watched and at most 2 a day.
 */
export function prospectEventProblem(
  kind: "prospect_kit" | "signal_check",
  org: Company & { id: string; watch?: boolean },
  events: readonly EventLine[],
  now = new Date(),
): string | null {
  if (!eventFitsCompany(kind, org))
    return isProspect(org)
      ? "The agent works on a prospect only at Lead, Contacted, Replied or Not now."
      : sentence("this event is not for this kind of company");
  if (kind === "signal_check" && org.watch !== true)
    return "Watch this company first.";
  if (isBusy(org.id, events))
    return "The agent already has something queued or running for this company. Try again when it's done.";
  if (
    kind === "signal_check" &&
    checksToday(org.id, events, now) >= CHECKS_PER_DAY
  )
    return `${sentence(CHECKED_TODAY)} Try again tomorrow.`;
  return null;
}

export type WatchedProspect = Company & {
  id: string;
  name: string;
  watch: boolean;
};

/**
 * Whether a company last checked at `lastCheck` (an ISO time, or none) is
 * due again: `every_days` calendar days or more between the day of that
 * check and today, both in IST. Days, not hours: the daily job runs at
 * the same time each day and its check is written a few seconds after
 * it starts, so counting hours would push every check a day late.
 */
export function checkIsDue(
  lastCheck: string | null | undefined,
  everyDays: number,
  now = new Date(),
) {
  if (!lastCheck) return true;
  const at = new Date(lastCheck);
  if (Number.isNaN(at.getTime())) return true;
  return daysBetween(todayKey(at), todayKey(now)) >= everyDays;
}

/**
 * Which watched prospects the daily job queues a signal check for: those
 * a prospect event fits (eventFitsCompany), with nothing queued or running,
 * whose last signal check (any status) is due again (checkIsDue) or
 * missing. Oldest check first (never checked before all), then by name;
 * at most `per_day`. Empty while the watch setting is off.
 */
export function planSignalChecks(
  companies: readonly WatchedProspect[],
  events: readonly EventLine[],
  settings: AgentSettings["watch"],
  now = new Date(),
): string[] {
  if (!settings.enabled) return [];
  const lastCheck = new Map<string, string>();
  for (const event of events) {
    if (event.kind !== "signal_check") continue;
    const seen = lastCheck.get(event.org_id);
    if (!seen || event.created_at > seen)
      lastCheck.set(event.org_id, event.created_at);
  }
  return companies
    .filter(
      (company) =>
        company.watch &&
        eventFitsCompany("signal_check", company) &&
        !isBusy(company.id, events) &&
        checkIsDue(lastCheck.get(company.id), settings.every_days, now),
    )
    .sort(
      (a, b) =>
        (lastCheck.get(a.id) ?? "").localeCompare(lastCheck.get(b.id) ?? "") ||
        a.name.localeCompare(b.name),
    )
    .slice(0, settings.per_day)
    .map((company) => company.id);
}

/* ---------------------------------------------------------- agent panel */

/**
 * What the Agent panel on a prospect's page shows: the run queued or
 * running now (newest), the newest finished one (done, failed or
 * cancelled) with its report's three lists, and whether a check or a kit
 * is waiting. Events newest first, any order is fine.
 */
export function prospectAgentState(events: readonly AgentEvent[]): {
  now: AgentEvent | null;
  last: AgentEvent | null;
} {
  const sorted = [...events].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0,
  );
  const now =
    sorted.find(
      (event) => event.status === "queued" || event.status === "running",
    ) ?? null;
  const last =
    sorted
      .filter(
        (event) => event.status !== "queued" && event.status !== "running",
      )
      .sort((a, b) => {
        const at = (event: AgentEvent) => event.finished_at ?? event.created_at;
        return at(a) < at(b) ? 1 : at(a) > at(b) ? -1 : 0;
      })[0] ?? null;
  return { now, last };
}
