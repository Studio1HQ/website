import type { Metadata } from "next";
import { Card, CardTitle, Notice, PageHeader } from "@/components/internal/ui";
import { Stat } from "@/components/internal/community/ui";
import { StatsStages } from "@/components/internal/inbound/stats-stages";
import {
  StatsWeekChart,
  WEEK_TONES,
} from "@/components/internal/inbound/stats-week-chart";
import { requireInbound } from "@/lib/internal/inbound/access";
import { INBOUND_MIGRATION_HINT } from "@/lib/internal/inbound/schema";
import { loadInboundStats } from "@/lib/internal/inbound/stats";
import { percent, spanLabel } from "@/lib/internal/inbound/stats-math";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbound stats" };

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * Inbound in a few numbers, on one screen from lg: three tiles, then the
 * weekly chart and the stages side by side, filling the height that's left.
 * Spend per lead isn't recorded anywhere yet, so it isn't here.
 */
export default async function InboundStatsPage() {
  await requireInbound();
  const load = await loadInboundStats();
  const header = (
    <PageHeader
      title="Inbound stats"
      description="How many leads come in, how fast the agent gets a brief ready, and how the sorter is doing."
    />
  );
  if (!load.ok)
    return (
      <>
        {header}
        <Notice tone="error">
          {load.missing ? INBOUND_MIGRATION_HINT : load.message}
        </Notice>
      </>
    );
  const stats = load.value;
  const byCall = stats.weeks.reduce((sum, week) => sum + week.call, 0);
  const byMail = stats.weeks.reduce((sum, week) => sum + week.mail, 0);
  const share = percent(stats.mailCorrected, stats.mailSorted);
  const { run, failed } = stats.month;

  return (
    <>
      {header}
      <div className="flex flex-col gap-4 lg:h-[clamp(30rem,calc(100dvh-11.5rem),52rem)]">
        <div className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Time to a first brief"
            value={
              stats.medianMs === null ? "None yet" : spanLabel(stats.medianMs)
            }
            note={
              stats.medianMs === null
                ? "No lead has a finished brief yet"
                : `Typical time, based on ${plural(stats.timedLeads, "lead")}`
            }
          />
          <Stat
            label="Mail a person corrected"
            value={share === null ? "None yet" : `${share}%`}
            note={`${stats.mailCorrected} of ${stats.mailSorted} sorted in the last ${stats.mailKeepDays} days`}
          />
          <Stat
            label="Agent runs this month"
            value={run}
            note={
              failed > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 rounded-full bg-rose-500"
                  />
                  {failed} of them failed
                </span>
              ) : run > 0 ? (
                "None failed"
              ) : (
                "The agent hasn't run yet this month"
              )
            }
          />
        </div>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Card className="flex min-h-0 flex-col">
            <CardTitle
              action={
                <span className="flex items-center gap-4 text-[12px] text-[var(--i-muted)]">
                  {(
                    [
                      ["call", "Call", byCall],
                      ["mail", "Mail", byMail],
                    ] as const
                  ).map(([tone, name, count]) => (
                    <span
                      key={tone}
                      className="inline-flex items-center gap-1.5"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "size-2.5 rounded-[3px]",
                          WEEK_TONES[tone],
                        )}
                      />
                      {name}
                      <span className="tabular-nums text-[var(--i-faint)]">
                        {count}
                      </span>
                    </span>
                  ))}
                </span>
              }
            >
              Leads per week
            </CardTitle>
            <p className="px-5 text-[12.5px] text-[var(--i-muted)]">
              {plural(byCall + byMail, "new lead")} in the last 8 weeks.
            </p>
            <StatsWeekChart
              weeks={stats.weeks}
              className="h-56 px-5 pt-1 lg:h-auto lg:flex-1"
            />
            <p className="px-5 pb-4 pt-3 text-[12px] text-[var(--i-faint)]">
              Weeks start on Monday. The last one is this week so far.
            </p>
          </Card>

          <Card className="flex min-h-0 flex-col">
            <CardTitle>Leads by stage</CardTitle>
            <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
              The stage saved on each lead, the same stages as Outreach. The
              board sorts leads by what the agent has done instead, so its
              columns count differently.
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3">
              <StatsStages stages={stats.stages} />
            </div>
            <p className="px-5 pb-4 pt-3 text-[12px] leading-relaxed text-[var(--i-faint)]">
              &ldquo;Reached it&rdquo; counts leads at that stage or a later
              one. Lost leads count only as lost.
              {stats.truncated
                ? " Only the newest 5,000 leads are counted."
                : ""}
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
