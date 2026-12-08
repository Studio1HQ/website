import { Card, CardTitle, Notice, PageHeader } from "@/components/internal/ui";
import { BarList, compact } from "@/components/internal/community/charts";
import { Stat } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import {
  Change,
  DayChart,
  Trend,
  shortDay,
} from "@/components/internal/blog/stats";
import {
  STATS_RANGES,
  changeShare,
  fillDays,
  readTime,
  type StatsRange,
  type StatsWindow,
} from "@/lib/internal/blog/stats";
import { ANALYTICS_SINCE } from "@/lib/internal/google-analytics";
import {
  searchTotals,
  type SiteSearchReport,
} from "@/lib/internal/search-console";
import {
  siteUrl,
  weekWindow,
  type ByRange,
  type RangeName,
} from "@/lib/internal/website/analytics";
import type { WebsiteReport } from "@/lib/internal/website/data";

/*
 * Website (app/internal/(dashboard)/website): what the page shows, given
 * what it loaded. A null report means that source isn't connected.
 */

const SETUP = "supabase/README.md under “Blog numbers”";

const share = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : "–";

/** A long list that scrolls inside its card, so the page stays one screen. */
function Scroll({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-h-[19rem] overflow-y-auto px-5 py-4">{children}</div>
  );
}

/** A row's pill, a little away from the figure before it. */
function Spaced({ children }: { children: React.ReactNode }) {
  return children ? <span className="ml-1.5">{children}</span> : null;
}

/** Which two stretches the page's changes compare, and how to say it. */
type Compare = {
  now: RangeName;
  before: RangeName;
  /** After a tile's pill: "vs previous 28 days", "week on week". */
  text: string;
  /** In a row pill's hover text. */
  short: string;
  /** Start and end of each stretch, for Search Console's days. */
  dates: [string, string, string, string];
};

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-5 py-12 text-center text-[13px] text-[var(--i-muted)]">
      {children}
    </p>
  );
}

export function WebsiteView({
  range,
  window,
  report,
  search,
}: {
  range: StatsRange;
  window: StatsWindow;
  report: WebsiteReport | null;
  search: SiteSearchReport | null;
}) {
  const ga = report?.ok ? report : null;
  const gsc = search?.ok ? search : null;
  const seeAbove = "Couldn't load these; the note at the top says why.";
  const waiting = report
    ? seeAbove
    : "Shows once Google Analytics is connected.";

  // Google Analytics has days from ANALYTICS_SINCE only, so changes never
  // reach across that line: the range against the one before when that's
  // all counted, else the last 7 days against the 7 before ("week on week").
  const week = weekWindow(window.end);
  const compare: Compare | null =
    window.previousStart >= ANALYTICS_SINCE
      ? {
          now: "current",
          before: "previous",
          text: `vs previous ${range.days} days`,
          short: `previous ${range.days} days`,
          dates: [
            window.start,
            window.end,
            window.previousStart,
            window.previousEnd,
          ],
        }
      : week.beforeStart >= ANALYTICS_SINCE
        ? {
            now: "week",
            before: "weekBefore",
            text: "week on week",
            short: "last 7 days vs the 7 before",
            dates: [
              week.weekStart,
              week.weekEnd,
              week.beforeStart,
              week.beforeEnd,
            ],
          }
        : null;
  const sinceNote = `Counting since ${shortDay(ANALYTICS_SINCE)}`;
  /** A tile's change, green or red, or null when there's nothing to compare. */
  const change = (now: number, before: number) => {
    const value = compare ? changeShare(now, before) : null;
    return value === null || !compare ? null : (
      <Change share={value} text={compare.text} />
    );
  };
  /** The change over the compared stretches, for a number counted by stretch. */
  const changeIn = (counts: ByRange) =>
    compare ? change(counts[compare.now], counts[compare.before]) : null;
  /** A row's pill. */
  const trend = (counts: ByRange) =>
    compare ? (
      <Trend
        now={counts[compare.now]}
        before={counts[compare.before]}
        against={compare.short}
      />
    ) : null;
  const totalsIn = (key: "visitors" | "engagedVisits") =>
    ga
      ? ({
          current: ga.totals.current[key],
          previous: ga.totals.previous[key],
          week: ga.totals.week[key],
          weekBefore: ga.totals.weekBefore[key],
        } satisfies ByRange)
      : null;
  const visitors = totalsIn("visitors");
  const engaged = totalsIn("engagedVisits");
  const totals = ga?.totals.current;

  const clicks =
    gsc && compare
      ? {
          now: searchTotals(gsc.daily, compare.dates[0], compare.dates[1])
            .clicks,
          before: searchTotals(gsc.daily, compare.dates[2], compare.dates[3])
            .clicks,
        }
      : null;
  const clicksNow = gsc
    ? searchTotals(gsc.daily, window.start, window.end)
    : null;

  const formsSent = ga
    ? ga.results.some((row) => row.event !== "book_call" && row.count > 0)
    : false;
  const gaDays = window.days.filter((day) => day >= ANALYTICS_SINCE);
  const deviceTotal = ga
    ? ga.devices.reduce((sum, row) => sum + row.count, 0)
    : 0;

  return (
    <>
      <PageHeader
        title="Website"
        description="Who visits studio1hq.com, where they come from and what they do there: Google Analytics and Search Console."
        actions={
          <FilterDropdown
            label="Range"
            always
            align="end"
            items={STATS_RANGES.map((item) => ({
              key: item.key,
              label: item.label,
              href:
                item.key === "28" ? "/website" : `/website?range=${item.key}`,
              on: item.key === range.key,
            }))}
          />
        }
      />

      <div className="mb-4 space-y-2 empty:hidden">
        {!report ? (
          <Notice tone="info">
            Connect Google Analytics to see visitors here. Setup is in {SETUP}.
          </Notice>
        ) : !report.ok ? (
          <Notice tone="warning">
            Couldn&apos;t load Google Analytics: {report.message}
          </Notice>
        ) : null}
        {search && !search.ok ? (
          <Notice tone="warning">
            Couldn&apos;t load Search Console: {search.message}
          </Notice>
        ) : null}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Visitors"
          value={totals ? compact(totals.visitors) : "–"}
          note={
            visitors ? (changeIn(visitors) ?? sinceNote) : "Google Analytics"
          }
        />
        <Stat
          label={
            totals
              ? `Engaged visits · ${share(totals.engagedVisits, totals.visits)}`
              : "Engaged visits"
          }
          value={totals ? compact(totals.engagedVisits) : "–"}
          note={
            engaged
              ? (changeIn(engaged) ??
                `of ${compact(totals?.visits ?? 0)} visits`)
              : "10s or more, or a second page"
          }
        />
        <Stat
          label="Book a call clicks"
          value={ga ? compact(ga.bookCalls.current) : "–"}
          accent
          note={
            ga
              ? (changeIn(ga.bookCalls) ??
                (ga.bookCallChannels[0]
                  ? `Most from ${ga.bookCallChannels[0].name}`
                  : "Clicks to cal.com/studio1"))
              : "Google Analytics"
          }
        />
        <Stat
          label="Google clicks"
          value={clicksNow ? compact(clicksNow.clicks) : "–"}
          note={
            !clicksNow
              ? "Search Console"
              : ((clicks ? change(clicks.now, clicks.before) : null) ??
                `${compact(clicksNow.impressions)} impressions`)
          }
        />
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <Card className="flex flex-col xl:col-span-2">
          <CardTitle
            action={
              ga ? (
                <span className="text-[12px] text-[var(--i-muted)]">
                  {`${compact(ga.totals.current.views)} page views`}
                </span>
              ) : null
            }
          >
            Visitors a day
          </CardTitle>
          {ga && gaDays.length >= 2 ? (
            <DayChart
              points={fillDays({ days: gaDays }, ga.daily)}
              unit="Visitors"
              grow
            />
          ) : (
            <Empty>{ga ? "The line needs two full days." : waiting}</Empty>
          )}
        </Card>
        <Card>
          <CardTitle>Results</CardTitle>
          <div className="px-5 py-4">
            <BarList
              empty={waiting}
              rows={(ga?.results ?? []).map((row) => ({
                key: row.event,
                label: row.label,
                value: row.count,
                figure: compact(row.count),
                note: row.started
                  ? `of ${compact(row.started)} started`
                  : row.event === "book_call" && ga
                    ? trend(ga.bookCalls)
                    : undefined,
              }))}
            />
            {ga && !formsSent ? (
              <p className="mt-4 text-[12px] leading-relaxed text-[var(--i-faint)]">
                Sent forms count from the 8 Dec site update; starts count since{" "}
                {shortDay(ANALYTICS_SINCE)}.
              </p>
            ) : null}
          </div>
        </Card>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <CardTitle
            action={
              <span className="text-[12px] text-[var(--i-muted)]">
                Visits · engaged{compare ? " · change" : ""}
              </span>
            }
          >
            Where visitors come from
          </CardTitle>
          <Scroll>
            <BarList
              empty={ga ? "No visits in this range yet." : waiting}
              rows={(ga?.channels ?? []).map((row) => ({
                key: row.channel,
                label: row.channel,
                value: row.visits.current,
                figure: compact(row.visits.current),
                note: (
                  <>
                    {share(row.engaged, row.visits.current)}
                    <Spaced>{trend(row.visits)}</Spaced>
                  </>
                ),
              }))}
            />
          </Scroll>
        </Card>
        <Card>
          <CardTitle
            action={
              <span className="text-[12px] text-[var(--i-muted)]">
                Page views{compare ? " · change" : ""}
              </span>
            }
          >
            Parts of the site
          </CardTitle>
          <Scroll>
            <BarList
              empty={ga ? "No views in this range yet." : waiting}
              rows={(ga?.areas ?? []).map((row) => ({
                key: row.area,
                label: <span title={`Top page: ${row.top}`}>{row.area}</span>,
                value: row.views.current,
                figure: compact(row.views.current),
                note: (
                  <>
                    {totals ? share(row.views.current, totals.views) : null}
                    <Spaced>{trend(row.views)}</Spaced>
                  </>
                ),
              }))}
            />
          </Scroll>
        </Card>
        <Card>
          <CardTitle
            action={
              clicksNow ? (
                <span className="text-[12px] text-[var(--i-muted)]">
                  position {clicksNow.position.toFixed(1)}
                </span>
              ) : null
            }
          >
            Top Google searches
          </CardTitle>
          <Scroll>
            <BarList
              empty={
                gsc
                  ? "No searches led to the site in this range."
                  : search
                    ? seeAbove
                    : "Shows once Search Console is connected."
              }
              rows={(gsc?.queries ?? []).map((row) => ({
                key: row.query,
                label: <span title={row.query}>{row.query}</span>,
                value: row.clicks,
                figure: compact(row.clicks),
                note: `${compact(row.impressions)} impr.`,
              }))}
            />
          </Scroll>
        </Card>
      </div>

      <div className="mb-5 grid gap-5 lg:grid-cols-3">
        <Card>
          <CardTitle
            action={
              <span className="text-[12px] text-[var(--i-muted)]">
                Views · avg time
              </span>
            }
          >
            Top pages
          </CardTitle>
          <Scroll>
            <BarList
              empty={ga ? "No views in this range yet." : waiting}
              rows={(ga?.pages ?? []).map((row) => ({
                key: row.path,
                label: (() => {
                  const href = siteUrl(row.path);
                  return href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      title={row.path}
                      className="hover:underline"
                    >
                      {row.path}
                    </a>
                  ) : (
                    <span title={row.path}>{row.path}</span>
                  );
                })(),
                value: row.views,
                figure: compact(row.views),
                note: row.visitors
                  ? readTime(row.engagement / row.visitors)
                  : undefined,
              }))}
            />
          </Scroll>
        </Card>
        <Card>
          <CardTitle
            action={
              <span className="text-[12px] text-[var(--i-muted)]">
                Google clicks
              </span>
            }
          >
            Pages Google sends people to
          </CardTitle>
          <Scroll>
            <BarList
              empty={
                gsc
                  ? "No clicks from Google in this range."
                  : search
                    ? seeAbove
                    : "Shows once Search Console is connected."
              }
              rows={(gsc?.pages ?? []).map((row) => {
                const path = row.page.replace(/^https?:\/\/[^/]+/, "") || "/";
                return {
                  key: row.page,
                  label: <span title={row.page}>{path}</span>,
                  value: row.clicks,
                  figure: compact(row.clicks),
                  note: `${compact(row.impressions)} impr.`,
                };
              })}
            />
          </Scroll>
        </Card>
        <Card>
          <CardTitle
            action={
              ga && deviceTotal ? (
                <span className="text-[12px] text-[var(--i-muted)]">
                  {ga.devices
                    .slice(0, 2)
                    .map(
                      (row) =>
                        `${row.name.charAt(0).toUpperCase()}${row.name.slice(1)} ${share(row.count, deviceTotal)}`,
                    )
                    .join(" · ")}
                </span>
              ) : null
            }
          >
            Countries
          </CardTitle>
          <Scroll>
            <BarList
              empty={ga ? "No visitors in this range yet." : waiting}
              rows={(ga?.countries ?? []).map((row) => ({
                key: row.name,
                label: row.name,
                value: row.count,
                figure: compact(row.count),
                note: totals ? share(row.count, totals.visitors) : undefined,
              }))}
            />
          </Scroll>
        </Card>
      </div>

      <p className="px-1 text-[12px] leading-relaxed text-[var(--i-faint)]">
        {shortDay(window.start)} to {shortDay(window.end)}. Visitors, visits and
        pages come from Google Analytics, counted since{" "}
        {shortDay(ANALYTICS_SINCE)} 2026; visitors in the EU, UK and Switzerland
        count only after they accept cookies, and ad blockers hide some
        developers. Engaged visits leave out most bots: quick hits from China
        and the US that last a few seconds. Book a call counts clicks on links
        to cal.com/studio1; whether a call was booked is in Cal.com. Google
        searches come from Search Console; the last two days are still settling.
        {compare
          ? ` Green and red show the change ${compare.now === "week" ? `over the last 7 days against the 7 before, until there's a full ${range.days} days before this range to compare` : `against the ${range.days} days before`}; rows under 5 either side show none.`
          : null}{" "}
        Numbers refresh every hour.
      </p>
    </>
  );
}
