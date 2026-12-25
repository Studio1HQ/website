import startupData from "@/data/startup-graveyard.json";
import googleData from "@/data/google-graveyard.json";
import { CAUSE_LABELS, GRAVEYARD, STATUS_LABELS, type GraveyardCause, type GraveyardStatus } from "@/lib/ai-startup-graveyard";
import { formatUsd, logoUrl, searchMatcher } from "@/lib/startup-credits";

/**
 * The wider startup graveyard: startups of every era that shut down, sold
 * their team or pivoted (data/startup-graveyard.json), and products Google
 * shut down (data/google-graveyard.json). The AI era has its own, deeper
 * list in lib/ai-startup-graveyard.ts. Every entry has a source we opened;
 * lesson and tryItNow are Studio1's own take.
 */

export const STARTUP_GRAVEYARD_PATH = "/startup-graveyard";
export const GOOGLE_GRAVEYARD_PATH = "/startup-graveyard/google";
export const STARTUP_GRAVEYARD_JSON_PATH = "/startup-graveyard.json";

/** The three tabs shared by every graveyard page. */
export const GRAVEYARD_TABS = [
  { key: "all", label: "All", href: STARTUP_GRAVEYARD_PATH },
  { key: "ai", label: "AI era", href: "/ai-startup-graveyard" },
  { key: "google", label: "Shut down by Google", href: GOOGLE_GRAVEYARD_PATH },
] as const;
export type GraveyardTab = (typeof GRAVEYARD_TABS)[number]["key"];

export const STARTUP_CATEGORIES = [
  { slug: "ai", label: "AI", noun: "AI startups" },
  { slug: "saas", label: "SaaS & B2B software", noun: "SaaS and B2B software startups" },
  { slug: "fintech", label: "Fintech", noun: "fintech startups" },
  { slug: "crypto", label: "Crypto & web3", noun: "crypto and web3 startups" },
  { slug: "consumer-social", label: "Consumer & social", noun: "consumer and social apps" },
  { slug: "ecommerce-marketplace", label: "E-commerce & marketplaces", noun: "e-commerce and marketplace startups" },
  { slug: "mobility", label: "Mobility", noun: "mobility and transport startups" },
  { slug: "health", label: "Health & bio", noun: "health and biotech startups" },
  { slug: "edtech", label: "Edtech", noun: "edtech startups" },
  { slug: "media", label: "Media & content", noun: "media and content startups" },
  { slug: "hardware", label: "Hardware & IoT", noun: "hardware and IoT startups" },
  { slug: "food", label: "Food & delivery", noun: "food and delivery startups" },
  { slug: "proptech", label: "Real estate & proptech", noun: "real estate and proptech startups" },
  { slug: "gaming", label: "Gaming", noun: "gaming startups" },
  { slug: "travel", label: "Travel", noun: "travel startups" },
  { slug: "other", label: "Other", noun: "startups" },
] as const;
export type StartupCategory = (typeof STARTUP_CATEGORIES)[number]["slug"];

export type GraveStartup = {
  id: string;
  name: string;
  domain: string | null;
  oneLiner: string;
  category: StartupCategory;
  /** The core product was AI-driven. */
  ai: boolean;
  status: GraveyardStatus;
  founded: number | null;
  /** YYYY-MM, or YYYY when only the year is known. */
  died: string;
  fundingUsd: number | null;
  cause: string;
  causeTag: GraveyardCause;
  sourceUrl: string;
  sourceTitle: string;
  /** Second life. */
  lesson: string;
  /** Second life. */
  tryItNow: string;
  /** A Google product folded into the combined list; has no second life. */
  google?: boolean;
  replacedBy?: string | null;
};

export const GOOGLE_TYPES = { app: "App", service: "Service", hardware: "Hardware" } as const;
export type GoogleType = keyof typeof GOOGLE_TYPES;

export type GoogleProduct = {
  id: string;
  name: string;
  oneLiner: string;
  type: GoogleType;
  ai: boolean;
  /** YYYY-MM */
  launched: string;
  /** YYYY-MM */
  died: string;
  /** Announced but not shut yet. */
  scheduled: boolean;
  replacedBy: string | null;
  sourceUrl: string;
  sourceTitle: string;
};

const OWN_STARTUPS = (startupData as { updatedAt: string; startups: GraveStartup[] }).startups;

/** AI-era entries also belong in "All startups", so every tab adds up. */
const AI_ERA_STARTUPS: GraveStartup[] = GRAVEYARD.startups.map((startup) => ({
  id: startup.id,
  name: startup.name,
  domain: startup.domain,
  oneLiner: startup.oneLiner,
  category: startup.category === "ai-hardware" ? "hardware" : "ai",
  ai: true,
  status: startup.status,
  founded: startup.founded,
  died: startup.died,
  fundingUsd: startup.fundingUsd,
  cause: startup.cause,
  causeTag: startup.causeTag,
  sourceUrl: startup.sourceUrl,
  sourceTitle: startup.sourceTitle,
  lesson: startup.lesson,
  tryItNow: startup.tryItNow,
}));

const ownIds = new Set(OWN_STARTUPS.map((startup) => startup.id));

export const STARTUP_GRAVEYARD = {
  updatedAt: [startupData.updatedAt, GRAVEYARD.updatedAt].sort().at(-1) as string,
  startups: [...OWN_STARTUPS, ...AI_ERA_STARTUPS.filter((startup) => !ownIds.has(startup.id))],
};
export const GOOGLE_GRAVEYARD = googleData as { updatedAt: string; products: GoogleProduct[] };


export function getStartupCategory(slug: string) {
  return STARTUP_CATEGORIES.find((category) => category.slug === slug);
}

export function startupCategoryPath(slug: StartupCategory) {
  return `${STARTUP_GRAVEYARD_PATH}/${slug}`;
}

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/**
 * Categories big enough for their own page. "other" never gets one, and AI is
 * the AI startup graveyard (/ai-startup-graveyard).
 */
export function startupCategoryPageSlugs(startups: GraveStartup[], min = 10) {
  const counts = countBy(startups.map((startup) => startup.category));
  return STARTUP_CATEGORIES.filter(
    (category) => category.slug !== "other" &&
      category.slug !== "ai" &&
      (counts.get(category.slug) ?? 0) >= min,
  ).map((category) => category.slug);
}

export const yearOf = (date: string) => Number(date.slice(0, 4));

/** "2010s" from a year. */
export const decadeOf = (year: number) => `${Math.floor(year / 10) * 10}s`;

export type StartupFilters = {
  query: string;
  category: StartupCategory | null;
  status: GraveyardStatus | null;
  cause: GraveyardCause | null;
  decade: string | null;
  group: GraveGroup | null;
};

export const EMPTY_STARTUP_FILTERS: StartupFilters = {
  query: "",
  category: null,
  status: null,
  cause: null,
  decade: null,
  group: null,
};

/** The three groups in the combined list. */
export const GRAVE_GROUPS = { ai: "AI", google: "Google", other: "Other startups" } as const;
export type GraveGroup = keyof typeof GRAVE_GROUPS;

export function graveGroup(startup: Pick<GraveStartup, "google" | "ai">): GraveGroup {
  return startup.google ? "google" : startup.ai ? "ai" : "other";
}

export type StartupSort = "died" | "funding" | "name";

export function filterGraveStartups(startups: GraveStartup[], filters: StartupFilters) {
  const matches = searchMatcher(filters.query);
  return startups.filter((startup) => {
    if (filters.category && (startup.google || startup.category !== filters.category)) return false;
    if (filters.status && startup.status !== filters.status) return false;
    if (filters.cause && startup.causeTag !== filters.cause) return false;
    if (filters.decade && decadeOf(yearOf(startup.died)) !== filters.decade) return false;
    if (filters.group && graveGroup(startup) !== filters.group) return false;
    if (
      matches &&
      !matches(
        `${startup.name} ${startup.oneLiner} ${startup.domain ?? ""} ${startup.google ? "Google" : getStartupCategory(startup.category)?.label ?? ""}`,
      )
    )
      return false;
    return true;
  });
}

export function sortGraveStartups(startups: GraveStartup[], sort: StartupSort) {
  const list = [...startups];
  if (sort === "name") return list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "funding")
    return list.sort((a, b) => (b.fundingUsd ?? -1) - (a.fundingUsd ?? -1) || a.name.localeCompare(b.name));
  return list.sort((a, b) => b.died.localeCompare(a.died) || a.name.localeCompare(b.name));
}

export function startupGraveyardSummary(startups: GraveStartup[]) {
  const funded = startups.filter((startup) => startup.fundingUsd);
  const years = startups.map((startup) => yearOf(startup.died));
  return {
    count: startups.length,
    totalFundingUsd: funded.reduce((sum, startup) => sum + (startup.fundingUsd ?? 0), 0),
    shutDown: startups.filter((startup) => startup.status === "shut-down").length,
    acquired: startups.filter((startup) => startup.status === "acqui-hired" || startup.status === "absorbed").length,
    pivoted: startups.filter((startup) => startup.status === "pivoted").length,
    ai: startups.filter((startup) => startup.ai).length,
    biggest: sortGraveStartups(funded, "funding").slice(0, 3),
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null,
    categories: countBy(startups.map((startup) => startup.category)),
    causes: countBy(startups.map((startup) => startup.causeTag)),
  };
}

export type GoogleFilters = { query: string; type: GoogleType | null; decade: string | null; aiOnly: boolean };
export const EMPTY_GOOGLE_FILTERS: GoogleFilters = { query: "", type: null, decade: null, aiOnly: false };

export function filterGoogleProducts(products: GoogleProduct[], filters: GoogleFilters) {
  const matches = searchMatcher(filters.query);
  return products.filter((product) => {
    if (filters.type && product.type !== filters.type) return false;
    if (filters.decade && decadeOf(yearOf(product.died)) !== filters.decade) return false;
    if (filters.aiOnly && !product.ai) return false;
    if (matches && !matches(`${product.name} ${product.oneLiner} ${product.replacedBy ?? ""}`)) return false;
    return true;
  });
}

/** Newest deaths first; announced shutdowns lead. */
export function sortGoogleProducts(products: GoogleProduct[]) {
  return [...products].sort((a, b) => b.died.localeCompare(a.died) || a.name.localeCompare(b.name));
}

/** Whole years between launch and shutdown, at least 0. */
export function yearsAlive(product: GoogleProduct) {
  const [ly, lm] = product.launched.split("-").map(Number);
  const [dy, dm] = product.died.split("-").map(Number);
  return Math.max(0, Math.floor((dy * 12 + (dm || 1) - (ly * 12 + (lm || 1))) / 12));
}

export function googleGraveyardSummary(products: GoogleProduct[]) {
  const dead = products.filter((product) => !product.scheduled);
  const ages = dead.map(yearsAlive);
  return {
    count: products.length,
    dead: dead.length,
    scheduled: products.filter((product) => product.scheduled).length,
    ai: products.filter((product) => product.ai).length,
    averageYears: ages.length ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : 0,
    types: countBy(products.map((product) => product.type)),
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 2026" from "2026-11", or "2019" from "2019". */
export function formatMonth(date: string) {
  const [year, month] = date.split("-");
  const name = month ? MONTHS[Number(month) - 1] : undefined;
  return name ? `${name} ${year}` : year;
}

export function startupLifespan(startup: GraveStartup) {
  return startup.founded ? `${startup.founded} – ${yearOf(startup.died)}` : `† ${yearOf(startup.died)}`;
}

export function startupGraveyardTitle() {
  return "Startup Graveyard: Failed Startups and Lessons";
}

export function startupGraveyardDescription(category?: StartupCategory) {
  const startups = category
    ? STARTUP_GRAVEYARD.startups.filter((startup) => startup.category === category)
    : STARTUP_GRAVEYARD.startups;
  const noun = category ? getStartupCategory(category)?.noun ?? "startups" : "startups";
  return `${startups.length} ${noun} that shut down or pivoted: what they built, funding raised, why they died and an idea to try today.`;
}

export function googleGraveyardTitle() {
  return "Products Google Shut Down: The Full List";
}

export function googleGraveyardDescription() {
  return `${GOOGLE_GRAVEYARD.products.length} apps, services and devices Google shut down or plans to, with what each did, how long it lived and what replaced it.`;
}

export { CAUSE_LABELS, STATUS_LABELS, formatUsd, logoUrl };

/** Fields every graveyard list shares, AI era included. */
type Grave = {
  id: string;
  name: string;
  status: GraveyardStatus;
  founded: number | null;
  died: string;
  fundingUsd: number | null;
};

/** Startups that died in a given year, newest first. */
export function diedIn<T extends Grave>(startups: T[], year: number): T[] {
  return startups
    .filter((startup) => yearOf(startup.died) === year)
    .sort((a, b) => b.died.localeCompare(a.died) || a.name.localeCompare(b.name));
}

/** The best-funded startups, largest first. */
export function biggestBurns<T extends Grave>(startups: T[], count = 10): T[] {
  return startups
    .filter((startup) => startup.fundingUsd)
    .sort((a, b) => (b.fundingUsd ?? 0) - (a.fundingUsd ?? 0) || a.name.localeCompare(b.name))
    .slice(0, count);
}

export type YearCount = { year: number; shutDown: number; acquired: number; pivoted: number; total: number };

/** Deaths per year from `from` to the latest year, gaps filled with zeros. */
export function deathsByYear(startups: Grave[], from?: number): { years: YearCount[]; earlier: number } {
  const years = startups.map((startup) => yearOf(startup.died));
  if (!years.length) return { years: [], earlier: 0 };
  const first = Math.max(from ?? Math.min(...years), Math.min(...years));
  const last = Math.max(...years);
  const rows: YearCount[] = [];
  for (let year = first; year <= last; year += 1) {
    const inYear = startups.filter((startup) => yearOf(startup.died) === year);
    const acquired = inYear.filter((startup) => startup.status === "acqui-hired" || startup.status === "absorbed").length;
    const pivoted = inYear.filter((startup) => startup.status === "pivoted").length;
    rows.push({ year, acquired, pivoted, shutDown: inYear.length - acquired - pivoted, total: inYear.length });
  }
  return { years: rows, earlier: years.filter((year) => year < first).length };
}

/** Average years from founding to death, over startups with a known founding year. */
export function averageLifespan(startups: Grave[]) {
  const known = startups.filter((startup) => startup.founded);
  if (!known.length) return { years: 0, known: 0 };
  const total = known.reduce((sum, startup) => sum + Math.max(0, yearOf(startup.died) - (startup.founded ?? 0)), 0);
  return { years: Math.round((total / known.length) * 10) / 10, known: known.length };
}

/** RFC 4180 CSV: quotes fields with commas, quotes or line breaks. */
export function toCsv(rows: Record<string, string | number | boolean | null>[], columns: string[]) {
  const cell = (value: string | number | boolean | null | undefined) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(","), ...rows.map((row) => columns.map((column) => cell(row[column])).join(","))].join("\r\n") + "\r\n";
}

export const STARTUP_GRAVEYARD_CSV_PATH = "/startup-graveyard.csv";
export const AI_GRAVEYARD_CSV_PATH = "/ai-startup-graveyard.csv";
export const GOOGLE_GRAVEYARD_CSV_PATH = "/startup-graveyard-google.csv";

/** Google products that have already shut down, shaped like startups for the combined list. */
export const googleAsGraves = (products: GoogleProduct[]): GraveStartup[] => products
  .filter((product) => !product.scheduled)
  .map((product) => ({
    id: `google-${product.id}`,
    name: product.name,
    domain: "google.com",
    oneLiner: product.oneLiner.replace(/\.$/, ""),
    category: "other",
    ai: product.ai,
    status: "shut-down",
    founded: yearOf(product.launched),
    died: product.died,
    fundingUsd: null,
    cause: product.replacedBy
      ? `Google shut it down in ${formatMonth(product.died)}, and ${product.replacedBy} took over its job.`
      : `Google shut it down in ${formatMonth(product.died)}.`,
    causeTag: "other",
    sourceUrl: product.sourceUrl,
    sourceTitle: product.sourceTitle,
    lesson: "",
    tryItNow: "",
    google: true,
    replacedBy: product.replacedBy,
  }));

export const GOOGLE_AS_GRAVES = googleAsGraves(GOOGLE_GRAVEYARD.products);

/** Startups, AI-era startups and Google products in one list, for the All tab. */
export const ALL_GRAVES: GraveStartup[] = [...STARTUP_GRAVEYARD.startups, ...GOOGLE_AS_GRAVES];
