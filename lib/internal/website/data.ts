import "server-only";
import { unstable_cache } from "next/cache";
import { ANALYTICS_EVENTS } from "@/lib/analytics";
import type { StatsWindow } from "@/lib/internal/blog/stats";
import {
  isAnalyticsConfigured,
  runReports,
} from "@/lib/internal/google-analytics";
import {
  readWebsite,
  weekWindow,
  type WebsiteNumbers,
} from "@/lib/internal/website/analytics";

/*
 * Website (app/internal/(dashboard)/website): the whole site's numbers from
 * Google Analytics, read as the dashboard's service account like Blog →
 * Stats (lib/internal/google-analytics.ts). Eight reports in two calls,
 * kept for an hour; the totals, channels, pages and Book a call clicks
 * over four stretches each, for the page's comparisons.
 */

export type WebsiteReport =
  ({ ok: true } & WebsiteNumbers) | { ok: false; message: string };

const TOTAL_METRICS = [
  "activeUsers",
  "sessions",
  "engagedSessions",
  "screenPageViews",
  "userEngagementDuration",
];

function requests(
  start: string,
  end: string,
  previousStart: string,
  previousEnd: string,
) {
  const current = { startDate: start, endDate: end };
  const week = weekWindow(end);
  // The four stretches the page compares (RANGES); GA allows four a report.
  const named = [
    { ...current, name: "current" },
    { startDate: previousStart, endDate: previousEnd, name: "previous" },
    { startDate: week.weekStart, endDate: week.weekEnd, name: "week" },
    {
      startDate: week.beforeStart,
      endDate: week.beforeEnd,
      name: "weekBefore",
    },
  ];
  const top = (name: string, limit: number) => ({
    dateRanges: [current],
    dimensions: [{ name }],
    metrics: [{ name: "activeUsers" }],
    orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
    limit,
  });
  return {
    first: [
      { dateRanges: named, metrics: TOTAL_METRICS.map((name) => ({ name })) },
      {
        dateRanges: [current],
        dimensions: [{ name: "date" }],
        metrics: [{ name: "activeUsers" }],
        limit: 400,
      },
      {
        dateRanges: named,
        dimensions: [
          { name: "sessionSource" },
          { name: "sessionDefaultChannelGroup" },
        ],
        metrics: [
          { name: "sessions" },
          { name: "engagedSessions" },
          { name: "keyEvents" },
        ],
        limit: 5000,
      },
      {
        dateRanges: named,
        dimensions: [{ name: "pagePath" }],
        metrics: [
          { name: "screenPageViews" },
          { name: "activeUsers" },
          { name: "userEngagementDuration" },
        ],
        orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
        limit: 10000,
      },
      {
        dateRanges: [current],
        dimensions: [{ name: "eventName" }, { name: "pagePath" }],
        metrics: [{ name: "eventCount" }],
        dimensionFilter: {
          filter: {
            fieldName: "eventName",
            inListFilter: { values: [...ANALYTICS_EVENTS, "form_start"] },
          },
        },
        limit: 2000,
      },
    ],
    second: [
      {
        dateRanges: named,
        dimensions: [
          { name: "sessionSource" },
          { name: "sessionDefaultChannelGroup" },
        ],
        metrics: [{ name: "eventCount" }],
        dimensionFilter: {
          andGroup: {
            expressions: [
              {
                filter: {
                  fieldName: "eventName",
                  stringFilter: { matchType: "EXACT", value: "click" },
                },
              },
              {
                filter: {
                  fieldName: "linkUrl",
                  stringFilter: {
                    matchType: "CONTAINS",
                    value: "cal.com/studio1",
                  },
                },
              },
            ],
          },
        },
        limit: 500,
      },
      top("country", 8),
      top("deviceCategory", 5),
    ],
  };
}

const load = unstable_cache(
  async (
    start: string,
    end: string,
    previousStart: string,
    previousEnd: string,
  ) => {
    const { first, second } = requests(start, end, previousStart, previousEnd);
    const [a, b] = await Promise.all([runReports(first), runReports(second)]);
    return readWebsite([...a, ...b]);
  },
  ["google-analytics-website"],
  { revalidate: 60 * 60 },
);

/** The whole site's numbers for the window; never throws, and a failure isn't cached. */
export async function websiteReport(
  window: StatsWindow,
): Promise<WebsiteReport> {
  if (!isAnalyticsConfigured())
    return { ok: false, message: "Google Analytics isn't connected." };
  try {
    return {
      ok: true,
      ...(await load(
        window.start,
        window.end,
        window.previousStart,
        window.previousEnd,
      )),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[google analytics] ${message}`);
    return { ok: false, message };
  }
}
