import { Card, CardTitle, Notice, PageHeader } from "@/components/internal/ui";
import { BarList, compact } from "@/components/internal/community/charts";
import { Stat } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { Change, DayChart, shortDay } from "@/components/internal/blog/stats";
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
import { siteUrl } from "@/lib/internal/website/analytics";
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
  const against = `previous ${range.days} days`;
  const ga = report?.ok ? report : null;
  const gsc = search?.ok ? search : null;
  const seeAbove = "Couldn't load these; the note at the top says why.";
  const waiting = report
    ? seeAbove
    : "Shows once Google Analytics is connected.";

  // Google Analytics has days from ANALYTICS_SINCE only: no comparison across that line.
  const gaComplete = window.previousStart >= ANALYTICS_SINCE;
  const sinceNote = `Counting since ${shortDay(ANALYTICS_SINCE)}`;
  const change = (now: number, before: number) => {
    const value = gaComplete ? changeShare(now, before) : null;
    return value === null ? null : <Change share={value} against={against} />;
  };

  const clicksNow = gsc
    ? searchTotals(gsc.daily, window.start, window.end)
    : null;
  const clicksBefore = gsc
    ? searchTotals(gsc.daily, window.previousStart, window.previousEnd)
    : null;
  const clicksShare =
    clicksNow && clicksBefore
      ? changeShare(clicksNow.clicks, clicksBefore.clicks)
      : null;

  const bookCalls = ga?.results.find((row) => row.event === "book_call");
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
          value={ga ? compact(ga.totals.visitors) : "–"}
          note={
            ga
              ? (change(ga.totals.visitors, ga.previous.visitors) ?? sinceNote)
              : "Google Analytics"
          }
        />
        <Stat
          label="Engaged visits"
          value={ga ? compact(ga.totals.engagedVisits) : "–"}
          note={
            ga
              ? `${share(ga.totals.engagedVisits, ga.totals.visits)} of ${compact(ga.totals.visits)} visits`
              : "10s or more, or a second page"
          }
        />
        <Stat
          label="Book a call clicks"
          value={bookCalls ? compact(bookCalls.count) : "–"}
          accent
          note={
            ga && bookCalls
              ? (change(bookCalls.count, ga.bookCallsBefore) ??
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
            !clicksNow ? (
              "Search Console"
            ) : clicksShare !== null ? (
              <Change share={clicksShare} against={against} />
            ) : (
              `${compact(clicksNow.impressions)} impressions`
            )
          }
        />
      </div>

      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle
            action={
              ga ? (
                <span className="text-[12px] text-[var(--i-muted)]">
                  {gaComplete
                    ? `${compact(ga.totals.views)} page views`
                    : sinceNote}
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
                  : row.event === "book_call" && ga?.bookCallChannels[0]
                    ? `${ga.bookCallChannels[0].name} first`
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
                Visits · engaged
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
                value: row.visits,
                figure: compact(row.visits),
                note: share(row.engaged, row.visits),
              }))}
            />
          </Scroll>
        </Card>
        <Card>
          <CardTitle
            action={
              <span className="text-[12px] text-[var(--i-muted)]">
                Page views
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
                value: row.views,
                figure: compact(row.views),
                note: ga ? share(row.views, ga.totals.views) : undefined,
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
                note: ga ? share(row.count, ga.totals.visitors) : undefined,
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
        Numbers refresh every hour.
      </p>
    </>
  );
}
