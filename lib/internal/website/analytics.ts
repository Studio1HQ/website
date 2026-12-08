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
  "/best-developer-marketing-agencies",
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
  if (SERVICE_PAGES.has(path) || under(path, "/compare")) return "Services";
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
  visits: number;
  engaged: number;
  results: number;
};
export type AreaRow = { area: Area; views: number; top: string };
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

function totalsFor(report: GaReport | undefined, range: string): SiteNumbers {
  const row = rows(report).find((item) => dim(item, 0) === range);
  return row
    ? {
        visitors: metric(row, 0),
        visits: metric(row, 1),
        engagedVisits: metric(row, 2),
        views: metric(row, 3),
        engagement: metric(row, 4),
      }
    : { visitors: 0, visits: 0, engagedVisits: 0, views: 0, engagement: 0 };
}

/**
 * The Website reports (lib/internal/website/data.ts asks for them, in this
 * order), turned into what the page shows.
 */
export function readWebsite(reports: readonly (GaReport | undefined)[]) {
  const [totals, days, sources, pageReport, events, calls, countries, devices] =
    reports;

  const daily: Record<string, number> = {};
  for (const row of rows(days)) daily[gaDay(dim(row, 0))] = metric(row, 0);

  const channelMap = new Map<Channel, ChannelRow>();
  for (const row of rows(sources)) {
    const channel = channelOf(dim(row, 0), dim(row, 1));
    const item = channelMap.get(channel) ?? {
      channel,
      visits: 0,
      engaged: 0,
      results: 0,
    };
    item.visits += metric(row, 0);
    item.engaged += metric(row, 1);
    item.results += metric(row, 2);
    channelMap.set(channel, item);
  }

  // Pages: locales and trailing slashes folded together, then by area.
  const pageMap = new Map<string, PageRow>();
  for (const row of rows(pageReport)) {
    const path = sitePath(dim(row, 0));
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
  const pages = [...pageMap.values()].sort((a, b) => b.views - a.views);
  const areaMap = new Map<Area, AreaRow>();
  for (const page of pages) {
    const area = areaOf(page.path);
    const item = areaMap.get(area) ?? { area, views: 0, top: page.path };
    item.views += page.views;
    areaMap.set(area, item);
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
  let bookCalls = 0;
  let bookCallsBefore = 0;
  const callChannels: Partial<Record<string, number>> = {};
  for (const row of rows(calls)) {
    const count = metric(row, 0);
    if (dim(row, 2) === "previous") bookCallsBefore += count;
    else {
      bookCalls += count;
      addTo(callChannels, channelOf(dim(row, 0), dim(row, 1)), count);
    }
  }

  const results: ResultRow[] = RESULTS.map((result) => ({
    event: result.event,
    label: result.label,
    count: result.event === "book_call" ? bookCalls : (sent[result.event] ?? 0),
    started: result.started ? (started[result.event] ?? 0) : null,
  }));

  const named = (report: GaReport | undefined) =>
    rows(report)
      .map((row) => ({ name: dim(row, 0), count: metric(row, 0) }))
      .filter((row) => row.count > 0);

  return {
    totals: totalsFor(totals, "current"),
    previous: totalsFor(totals, "previous"),
    daily,
    channels: [...channelMap.values()]
      .filter((row) => row.visits > 0)
      .sort((a, b) => b.visits - a.visits),
    areas: [...areaMap.values()].sort((a, b) => b.views - a.views),
    pages: pages.slice(0, 25),
    results,
    bookCallsBefore,
    bookCallChannels: ranked(callChannels).map(([name, count]) => ({
      name,
      count,
    })),
    countries: named(countries),
    devices: named(devices),
  };
}

export type WebsiteNumbers = ReturnType<typeof readWebsite>;
