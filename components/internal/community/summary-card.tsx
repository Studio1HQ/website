import { requireCommunity } from "@/lib/internal/session";
import {
  incomplete,
  loadEvents,
  loadPartners,
  loadSponsors,
  loadTasks,
} from "@/lib/internal/community/data";
import { todayKey } from "@/lib/internal/community/schema";
import {
  partnerFollowUpDue,
  phaseOf,
  sponsorFollowUpDue,
} from "@/lib/internal/community/stats";
import { dayMonth } from "@/lib/internal/overview-todo";
import { OverviewStat } from "@/components/internal/overview-stat";

/**
 * Community at a glance for Home: events coming up, then follow-ups due and
 * late tasks, or the next event by name. Loads its own data; renders nothing
 * until the community migration has run. It checks the session itself: an
 * intern gets their own late tasks.
 */
export async function CommunitySummaryCard() {
  const staff = await requireCommunity();
  const [events, tasks, sponsors, partners] = await Promise.all([
    loadEvents(staff.community),
    loadTasks(staff),
    loadSponsors(staff.community),
    loadPartners(),
  ]);
  if (!events.ok) return null;

  const today = todayKey();
  const upcoming = events.rows.filter(
    (event) => phaseOf(event, today) === "upcoming",
  );
  // The next one with a day set: what the tile names when nothing is due.
  const next = upcoming
    .filter((event) => event.starts_on && event.starts_on >= today)
    .sort((a, b) => (a.starts_on ?? "").localeCompare(b.starts_on ?? ""))[0];
  const followUps =
    (sponsors.ok ? sponsors.rows : []).filter((sponsor) =>
      sponsorFollowUpDue(sponsor, today),
    ).length +
    (partners.ok ? partners.rows : []).filter((partner) =>
      partnerFollowUpDue(partner, today),
    ).length;
  const late = (tasks.ok ? tasks.rows : []).filter(
    (task) => task.status !== "done" && task.due_on && task.due_on < today,
  ).length;
  const partial = incomplete(events, tasks, sponsors, partners);

  // One line under the number: what needs doing first, else the next event.
  const flags = [
    followUps
      ? `${followUps} ${followUps === 1 ? "follow-up" : "follow-ups"} due`
      : null,
    late ? `${late} ${late === 1 ? "task" : "tasks"} late` : null,
    // A read that failed counts as nothing above; don't let it pass as zero.
    partial ? "some numbers didn't load" : null,
  ].filter(Boolean);
  const note = flags.length
    ? flags.join(" · ")
    : next
      ? `${next.name}, ${dayMonth(next.starts_on as string)}`
      : null;

  return (
    <OverviewStat
      area="community"
      href="/community"
      value={upcoming.length}
      unit={`${upcoming.length === 1 ? "event" : "events"} coming up`}
      note={note}
      flag={flags.length > 0}
    />
  );
}
