import type { LineupEvent } from "@/data/hackathon-lineup";
import { startsInDays, statusOf } from "@/lib/hackathons";

/** The status on a day in IST. Without dates it's still to come. */
function lineupStatus({ startDate, endDate }: LineupEvent, now: number) {
  return startDate && endDate
    ? statusOf({ startDate, endDate }, now)
    : "upcoming";
}

/**
 * Splits the list into what's still to come (soonest first, events without
 * dates last) and what's over (newest first).
 */
export function splitLineup(events: LineupEvent[], now: number) {
  const over = (event: LineupEvent) => lineupStatus(event, now) === "past";
  return {
    upcoming: events
      .filter((event) => !over(event))
      .sort((a, b) =>
        (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999"),
      ),
    hosted: events
      .filter(over)
      .sort((a, b) => (b.endDate ?? "").localeCompare(a.endDate ?? "")),
  };
}

/** "17 days to go", "Starts tomorrow", "On now". Null without a date. */
export function countdown(event: LineupEvent, now: number) {
  if (!event.startDate) return null;
  const status = lineupStatus(event, now);
  if (status === "live") return "On now";
  if (status === "past") return null;
  const days = startsInDays(event.startDate, now);
  return days === 1 ? "Starts tomorrow" : `${days} days to go`;
}
