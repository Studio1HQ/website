import type { AnalyticsEvent } from "@/lib/analytics";
import { gaDay } from "@/lib/internal/blog/stats";
import type { GaReport } from "@/lib/internal/google-analytics";

/*
 * Website (app/internal/(dashboard)/website): the pure part. Google
 * Analytics answers in sources ("t.co", "bing") and paths
 * ("/fr/careers/devrel-engineer"); the page talks in channels and areas.
 */

export type Channel =
  | "Direct"
  | "X"
  | "LinkedIn"
  | "Google"
  | "Bing"
  | "Other search"
  | "AI assistants"
  | "Other social"
  | "Other sites"
  | "Other";

const X_SOURCES = new Set([
  "t.co",
  "x.com",
  "twitter.com",
  "mobile.twitter.com",
  "twitter",
  "x",
]);
const AI_SOURCE =
  /(?:^|\.)(?:chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|copilot\.microsoft\.com|gemini\.google\.com|meta\.ai)$/;

/**
 * The channel of a session, from GA's session source and its default
 * channel group ("Organic Search", "AI Assistant", …).
 */
export function channelOf(source: string, group: string): Channel {
  const name = source.trim().toLowerCase();
  if (group === "AI Assistant" || AI_SOURCE.test(name)) return "AI assistants";
  if (name === "(direct)") return "Direct";
  if (X_SOURCES.has(name)) return "X";
  if (
    name === "lnkd.in" ||
    name === "linkedin" ||
    /(?:^|\.)linkedin\.com$/.test(name)
  )
    return "LinkedIn";
  if (name === "google" && group === "Organic Search") return "Google";
  if (name === "bing" && group === "Organic Search") return "Bing";
  if (group === "Organic Search") return "Other search";
  if (group === "Organic Social" || group === "Organic Video")
    return "Other social";
  if (group === "Referral") return "Other sites";
  return "Other";
}

export type Area =
  | "Home"
  | "Services"
  | "Case studies"
  | "Blog"
  | "Careers"
  | "Community"
  | "Company"
  | "Other";

/** The service pages (app/(site)/(services)) and the pages that compare or list them. */
const SERVICE_PAGES = new Set([
  "/services",
  "/aeo-agency",
  "/developer-content-distribution",
  "/developer-documentation-dx-audit",
  "/developer-relations-growth-campaigns",
  "/developer-video-production",
  "/github-growth-agency",
  "/influencer-marketing-agency",
  "/product-launch-service",
  "/reddit-marketing-agency",
  "/technical-content-marketing",
]);

/** "/fr/careers/x/" → "/careers/x": no locale prefix, no trailing slash, no query. */
export function sitePath(path: string) {
  const bare = path.split(/[?#]/)[0] || "/";
  const unprefixed = bare.replace(/^\/(?:en|es|fr|hi|zh)(?=\/|$)/, "") || "/";
  return unprefixed.length > 1 ? unprefixed.replace(/\/+$/, "") : unprefixed;
}

/** The public site, where the Website page's links go. */
export const SITE_ORIGIN = "https://www.studio1hq.com";

/**
 * A link to a page of ours, or null. GA's page paths can be spoofed (anyone
 * can send hits to a property), so "@evil.com/x" or "//evil.com" mustn't
 * become a link that leaves the site.
 */
export function siteUrl(path: string) {
  if (!/^\/(?![/\\])/.test(path)) return null;
  try {
    const url = new URL(path, SITE_ORIGIN);
    return url.origin === SITE_ORIGIN ? url.href : null;
  } catch {
    return null;
  }
}

const under = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

/** Which part of the site a page belongs to. */
export function areaOf(rawPath: string): Area {
  const path = sitePath(rawPath);
  if (path === "/") return "Home";
  if (
    SERVICE_PAGES.has(path) ||
    under(path, "/compare") ||
    /^\/best-[a-z0-9-]+-agencies$/.test(path)
  )
    return "Services";
  if (
    under(path, "/case-studies") ||
    path === "/results" ||
    path === "/testimonials"
  )
    return "Case studies";
  if (under(path, "/blog")) return "Blog";
  if (under(path, "/careers")) return "Careers";
  if (
    [
      "/community",
      "/hackathons",
      "/events",
      "/devrel-cohort",
      "/devrel-jobs",
      "/oss",
    ].some((root) => under(path, root))
  )
    return "Community";
  if (
    ["/about-us", "/team", "/product", "/paper", "/privacy", "/terms"].some(
      (root) => under(path, root),
    )
  )
    return "Company";
  return "Other";
}

/** What each result is called on the page, in the order it lists them. */
export const RESULTS: readonly {
  event: AnalyticsEvent;
  label: string;
  started?: (path: string) => boolean;
}[] = [
  { event: "book_call", label: "Book a call" },
  {
    event: "job_application",
    label: "Job applications",
    started: (path) => under(path, "/careers"),
  },
  {
    event: "campus_application",
    label: "Campus applications",
    started: (path) => path === "/community/campus",
  },
  {
    event: "cohort_application",
    label: "Cohort applications",
    started: (path) => under(path, "/devrel-cohort"),
  },
  {
    event: "hackathon_registration",
    label: "Hackathon registrations",
    started: (path) => under(path, "/hackathons"),
  },
  { event: "community_signup", label: "Community sign-ups" },
];

/** A Book a call link in GA's Link URL dimension. */
export function isBookCallUrl(url: string) {
  return /^https?:\/\/(?:www\.)?cal\.com\/studio1(?:[/?#]|$)/.test(url.trim());
}

/** Adds `value` to `map[key]`. */
export function addTo<K extends string>(
  map: Partial<Record<K, number>>,
  key: K,
  value: number,
) {
  map[key] = (map[key] ?? 0) + value;
}

/** Entries of a count map, biggest first. */
export function ranked<K extends string>(map: Partial<Record<K, number>>) {
  return (Object.entries(map) as [K, number][])
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1]);
}

/* ------------------------------------------------ Reading the reports */

/**
 * The stretches the page compares: the range and the one before it, and
 * the last 7 days and the 7 before them. Google Analytics only has days
 * from 18 Nov 2026, so until a range's previous stretch is all after that,
 * the page compares the weeks instead.
 */
export const RANGES = ["current", "previous", "week", "weekBefore"] as const;
export type RangeName = (typeof RANGES)[number];
export type ByRange = Record<RangeName, number>;

const noRanges = (): ByRange => ({
  current: 0,
  previous: 0,
  week: 0,
  weekBefore: 0,
});
const rangeName = (value: string) =>
  (RANGES as readonly string[]).includes(value) ? (value as RangeName) : null;

/** The last 7 days to `end` (YYYY-MM-DD) and the 7 before them. */
export function weekWindow(end: string) {
  const day = (back: number) =>
    new Date(Date.parse(`${end}T00:00:00Z`) - back * 86_400_000)
      .toISOString()
      .slice(0, 10);
  return {
    weekStart: day(6),
    weekEnd: end,
    beforeStart: day(13),
    beforeEnd: day(7),
  };
}

export type SiteNumbers = {
  visitors: number;
  visits: number;
  engagedVisits: number;
  views: number;
  /** Seconds of engagement, all visitors together. */
  engagement: number;
};

export type ChannelRow = {
  channel: Channel;
  /** Visits in each stretch. */
  visits: ByRange;
  /** Engaged visits and key events, this range. */
  engaged: number;
  results: number;
};
export type AreaRow = { area: Area; views: ByRange; top: string };
export type PageRow = {
  path: string;
  views: number;
  visitors: number;
  engagement: number;
};
export type ResultRow = {
  event: AnalyticsEvent;
  label: string;
  count: number;
  /** Forms started on the pages the form lives on, when there's a form. */
  started: number | null;
};
export type NamedCount = { name: string; count: number };

type Row = NonNullable<GaReport["rows"]>[number];
const dim = (row: Row, index: number) =>
  row.dimensionValues?.[index]?.value ?? "";
const metric = (row: Row, index: number) =>
  Number(row.metricValues?.[index]?.value ?? 0) || 0;
const rows = (report: GaReport | undefined) => report?.rows ?? [];

/**
 * The Website reports (lib/internal/website/data.ts asks for them, in this
 * order), turned into what the page shows. Reports over several stretches
 * carry the stretch's name as their last dimension.
 */
export function readWebsite(reports: readonly (GaReport | undefined)[]) {
  const [
    totalReport,
    days,
    sources,
    pageReport,
    events,
    calls,
    countries,
    devices,
  ] = reports;

  const totals = Object.fromEntries(
    RANGES.map((range) => {
      const row = rows(totalReport).find((item) => dim(item, 0) === range);
      const numbers: SiteNumbers = row
        ? {
            visitors: metric(row, 0),
            visits: metric(row, 1),
            engagedVisits: metric(row, 2),
            views: metric(row, 3),
            engagement: metric(row, 4),
          }
        : { visitors: 0, visits: 0, engagedVisits: 0, views: 0, engagement: 0 };
      return [range, numbers];
    }),
  ) as Record<RangeName, SiteNumbers>;

  const daily: Record<string, number> = {};
  for (const row of rows(days)) daily[gaDay(dim(row, 0))] = metric(row, 0);

  const channelMap = new Map<Channel, ChannelRow>();
  for (const row of rows(sources)) {
    const range = rangeName(dim(row, 2));
    if (!range) continue;
    const channel = channelOf(dim(row, 0), dim(row, 1));
    const item = channelMap.get(channel) ?? {
      channel,
      visits: noRanges(),
      engaged: 0,
      results: 0,
    };
    item.visits[range] += metric(row, 0);
    if (range === "current") {
      item.engaged += metric(row, 1);
      item.results += metric(row, 2);
    }
    channelMap.set(channel, item);
  }

  // Pages: locales and trailing slashes folded together, then by area.
  const pageMap = new Map<string, PageRow>();
  const areaMap = new Map<Area, AreaRow>();
  for (const row of rows(pageReport)) {
    const range = rangeName(dim(row, 1));
    if (!range) continue;
    const path = sitePath(dim(row, 0));
    const area = areaOf(path);
    const areaItem = areaMap.get(area) ?? { area, views: noRanges(), top: "" };
    areaItem.views[range] += metric(row, 0);
    areaMap.set(area, areaItem);
    if (range !== "current") continue;
    const item = pageMap.get(path) ?? {
      path,
      views: 0,
      visitors: 0,
      engagement: 0,
    };
    item.views += metric(row, 0);
    item.visitors += metric(row, 1);
    item.engagement += metric(row, 2);
    pageMap.set(path, item);
  }
  const pages = [...pageMap.values()]
    .filter((page) => page.views > 0)
    .sort((a, b) => b.views - a.views);
  for (const page of pages) {
    const areaItem = areaMap.get(areaOf(page.path));
    if (areaItem && !areaItem.top) areaItem.top = page.path;
  }

  // Results: the forms' own events, and form starts on each form's pages.
  const sent: Partial<Record<string, number>> = {};
  const started: Partial<Record<string, number>> = {};
  for (const row of rows(events)) {
    const name = dim(row, 0);
    const path = sitePath(dim(row, 1));
    if (name === "form_start") {
      const form = RESULTS.find((result) => result.started?.(path));
      if (form) addTo(started, form.event, metric(row, 0));
    } else addTo(sent, name, metric(row, 0));
  }

  // Book a call: clicks on links to cal.com/studio1 (GA's outbound clicks),
  // counted the same way before and after the site sent book_call itself.
  const bookCalls = noRanges();
  const callChannels: Partial<Record<string, number>> = {};
  for (const row of rows(calls)) {
    const range = rangeName(dim(row, 2));
    if (!range) continue;
    bookCalls[range] += metric(row, 0);
    if (range === "current")
      addTo(callChannels, channelOf(dim(row, 0), dim(row, 1)), metric(row, 0));
  }

  const results: ResultRow[] = RESULTS.map((result) => ({
    event: result.event,
    label: result.label,
    count:
      result.event === "book_call"
        ? bookCalls.current
        : (sent[result.event] ?? 0),
    started: result.started ? (started[result.event] ?? 0) : null,
  }));

  const named = (report: GaReport | undefined) =>
    rows(report)
      .map((row) => ({ name: dim(row, 0), count: metric(row, 0) }))
      .filter((row) => row.count > 0);

  return {
    totals,
    daily,
    channels: [...channelMap.values()]
      .filter((row) => row.visits.current > 0)
      .sort((a, b) => b.visits.current - a.visits.current),
    areas: [...areaMap.values()]
      .filter((row) => row.views.current > 0)
      .sort((a, b) => b.views.current - a.views.current),
    pages: pages.slice(0, 25),
    results,
    bookCalls,
    bookCallChannels: ranked(callChannels).map(([name, count]) => ({
      name,
      count,
    })),
    countries: named(countries),
    devices: named(devices),
  };
}

export type WebsiteNumbers = ReturnType<typeof readWebsite>;
