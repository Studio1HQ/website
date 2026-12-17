import data from "@/data/ai-startup-graveyard.json";
import { formatUsd, logoUrl, searchMatcher } from "@/lib/startup-credits";

/**
 * AI-era startups (2022 onward) that shut down, were acqui-hired or
 * absorbed, or pivoted away from their product. The data lives in
 * data/ai-startup-graveyard.json. Every fact has a source we opened
 * (sourceUrl, published in the JSON and the page's JSON-LD). The
 * "second life" fields (lesson, whatsChanged, tryItNow) are Studio1's own
 * take and are labelled as such on the page.
 */

export const GRAVEYARD_PATH = "/ai-startup-graveyard";
export const GRAVEYARD_JSON_PATH = "/ai-startup-graveyard.json";

export const GRAVEYARD_CATEGORIES = [
  {
    slug: "vibe-coding",
    noun: "vibe coding and AI app builder startups",
    label: "Vibe coding & app builders",
    title: "Dead Vibe Coding and AI App Builder Startups",
    h1: "Vibe coding startups in the",
    intro: "AI app builders that let anyone describe an app and get one back.",
  },
  {
    slug: "ai-coding",
    noun: "AI coding tool startups",
    label: "AI coding tools",
    title: "Dead AI Coding Tool Startups",
    h1: "AI coding tools in the",
    intro: "Code completion, coding agents and AI IDEs for developers.",
  },
  {
    slug: "agents",
    noun: "AI agent startups",
    label: "AI agents",
    title: "Dead AI Agent Startups",
    h1: "AI agent startups in the",
    intro: "Agents that use computers, browsers and business tools on your behalf.",
  },
  {
    slug: "devtools-infra",
    noun: "AI devtool and infrastructure startups",
    label: "Devtools & AI infra",
    title: "Dead AI Devtool and Infrastructure Startups",
    h1: "AI devtools in the",
    intro: "Tools and infrastructure developers used to build with AI.",
  },
  {
    slug: "wrappers-chat",
    noun: "AI app and wrapper startups",
    label: "AI apps & wrappers",
    title: "Dead AI Wrapper and Chat App Startups",
    h1: "AI apps and wrappers in the",
    intro: "Apps built on top of someone else's model, from chat tools to slide makers.",
  },
  {
    slug: "ai-search",
    noun: "AI search startups",
    label: "AI search",
    title: "Dead AI Search Startups",
    h1: "AI search startups in the",
    intro: "Search engines and answer engines built on language models.",
  },
  {
    slug: "consumer-ai",
    noun: "consumer AI startups",
    label: "Consumer AI",
    title: "Dead Consumer AI Startups",
    h1: "Consumer AI startups in the",
    intro: "Companions, characters, avatars and other AI products for everyday users.",
  },
  {
    slug: "model-labs",
    noun: "AI model labs",
    label: "Model labs",
    title: "Dead AI Model Lab Startups",
    h1: "AI model labs in the",
    intro: "Companies that trained their own foundation models.",
  },
  {
    slug: "ai-hardware",
    noun: "AI hardware startups",
    label: "AI hardware",
    title: "Dead AI Hardware Startups",
    h1: "AI hardware in the",
    intro: "Pins, pendants, wristbands, robots and other AI devices.",
  },
] as const;

export type GraveyardCategory = (typeof GRAVEYARD_CATEGORIES)[number]["slug"];

export const STATUS_LABELS = {
  "shut-down": "Shut down",
  "acqui-hired": "Acqui-hired",
  absorbed: "Absorbed",
  pivoted: "Pivoted",
} as const;
export type GraveyardStatus = keyof typeof STATUS_LABELS;

export const CAUSE_LABELS = {
  "killed-by-model-provider": "Killed by a model-provider launch",
  "ran-out-of-money": "Ran out of money",
  "no-pmf": "No product–market fit",
  competition: "Lost to competition",
  "unit-economics": "Unit economics didn't work",
  team: "Founder or team issues",
  "acqui-hire": "Team acqui-hired",
  legal: "Legal trouble",
  hardware: "Hardware didn't sell",
  consolidation: "Bought and folded in",
  other: "Other",
} as const;
export type GraveyardCause = keyof typeof CAUSE_LABELS;

export type DeadStartup = {
  id: string;
  name: string;
  /** Used for the logo. */
  domain: string;
  oneLiner: string;
  category: GraveyardCategory;
  status: GraveyardStatus;
  founded: number | null;
  /** YYYY-MM: when it shut down, sold or pivoted. */
  died: string;
  /** Total raised in USD, only when a source reports it. */
  fundingUsd: number | null;
  /** What happened. */
  cause: string;
  causeTag: GraveyardCause;
  /** The announcement or report the facts come from. */
  sourceUrl: string;
  sourceTitle: string;
  /** Second life: what this startup teaches. */
  lesson: string;
  /** Second life: why the idea might fit now. */
  whatsChanged: string;
  /** Second life: one way to rebuild it today. */
  tryItNow: string;
  /** Ideas that fit better today than when they died. */
  worthReviving: boolean;
};

export type GraveyardData = {
  updatedAt: string;
  startups: DeadStartup[];
};

export const GRAVEYARD = data as GraveyardData;

export function getGraveyardCategory(slug: string) {
  return GRAVEYARD_CATEGORIES.find((category) => category.slug === slug);
}

export function graveyardCategoryPath(slug: GraveyardCategory) {
  return `${GRAVEYARD_PATH}/${slug}`;
}

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/** Categories big enough for their own page. */
export function graveyardCategoryPageSlugs(startups: DeadStartup[], min = 5) {
  const counts = countBy(startups.map((startup) => startup.category));
  return GRAVEYARD_CATEGORIES.filter(
    (category) => (counts.get(category.slug) ?? 0) >= min,
  ).map((category) => category.slug);
}

export function diedYear(startup: DeadStartup) {
  return Number(startup.died.slice(0, 4));
}

export type GraveyardFilters = {
  query: string;
  category: GraveyardCategory | null;
  status: GraveyardStatus | null;
  cause: GraveyardCause | null;
  year: number | null;
  /** Only ideas we think are worth reviving. */
  revivable: boolean;
};

export const EMPTY_GRAVEYARD_FILTERS: GraveyardFilters = {
  query: "",
  category: null,
  status: null,
  cause: null,
  year: null,
  revivable: false,
};

export type GraveyardSort = "died" | "funding" | "name";

function haystack(startup: DeadStartup) {
  return [
    startup.name,
    startup.oneLiner,
    startup.domain,
    getGraveyardCategory(startup.category)?.label ?? "",
    STATUS_LABELS[startup.status],
  ].join(" ");
}

export function filterStartups(startups: DeadStartup[], filters: GraveyardFilters) {
  const matches = searchMatcher(filters.query);
  return startups.filter((startup) => {
    if (filters.category && startup.category !== filters.category) return false;
    if (filters.status && startup.status !== filters.status) return false;
    if (filters.cause && startup.causeTag !== filters.cause) return false;
    if (filters.year && diedYear(startup) !== filters.year) return false;
    if (filters.revivable && !startup.worthReviving) return false;
    if (matches && !matches(haystack(startup))) return false;
    return true;
  });
}

export function sortStartups(startups: DeadStartup[], sort: GraveyardSort) {
  const list = [...startups];
  if (sort === "name") return list.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "funding")
    return list.sort(
      (a, b) => (b.fundingUsd ?? -1) - (a.fundingUsd ?? -1) || a.name.localeCompare(b.name),
    );
  return list.sort((a, b) => b.died.localeCompare(a.died) || a.name.localeCompare(b.name));
}

/** Counts for the filter panel and the causes chart. */
export function graveyardFacets(startups: DeadStartup[]) {
  return {
    categories: countBy(startups.map((startup) => startup.category)),
    statuses: countBy(startups.map((startup) => startup.status)),
    causes: countBy(startups.map((startup) => startup.causeTag)),
    years: countBy(startups.map((startup) => String(diedYear(startup)))),
  };
}

/** The facts the answer-first summary, stats and FAQ quote. */
export function graveyardSummary(startups: DeadStartup[]) {
  const funded = startups.filter((startup) => startup.fundingUsd);
  const years = startups.map(diedYear);
  return {
    count: startups.length,
    totalFundingUsd: funded.reduce((sum, startup) => sum + (startup.fundingUsd ?? 0), 0),
    shutDown: startups.filter((startup) => startup.status === "shut-down").length,
    acquired: startups.filter(
      (startup) => startup.status === "acqui-hired" || startup.status === "absorbed",
    ).length,
    pivoted: startups.filter((startup) => startup.status === "pivoted").length,
    modelProvider: startups.filter((startup) => startup.causeTag === "killed-by-model-provider")
      .length,
    revivable: startups.filter((startup) => startup.worthReviving).length,
    biggest: sortStartups(funded, "funding").slice(0, 3),
    latest: sortStartups(startups, "died").slice(0, 3),
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null,
  };
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 2026" from "2026-11". */
export function formatDied(died: string) {
  const [year, month] = died.split("-");
  const name = MONTHS[Number(month) - 1];
  return name ? `${name} ${year}` : year;
}

/** "2021 – 2026", or just the year it died when the founding year isn't known. */
export function lifespan(startup: DeadStartup) {
  return startup.founded ? `${startup.founded} – ${diedYear(startup)}` : `† ${diedYear(startup)}`;
}

export function formatGraveyardDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "2027" from December on, since people search the coming year then. */
export function graveyardYear(updatedAt: string = GRAVEYARD.updatedAt) {
  const date = new Date(`${updatedAt}T00:00:00Z`);
  return date.getUTCMonth() === 11 ? date.getUTCFullYear() + 1 : date.getUTCFullYear();
}

export function graveyardTitle() {
  return `AI Startup Graveyard: Dead AI Startups (${graveyardYear()})`;
}

/** 110–160 characters, written from the live counts. */
export function graveyardDescription(category?: GraveyardCategory) {
  const startups = category
    ? GRAVEYARD.startups.filter((startup) => startup.category === category)
    : GRAVEYARD.startups;
  const meta = category ? getGraveyardCategory(category) : undefined;
  const scope = meta ? meta.noun : "AI, agent and vibe coding startups";
  return `${startups.length} ${scope} that shut down, sold their team or pivoted since 2022, with what happened, funding raised and ideas worth reviving.`;
}

/** "$3.3B", "$450M", "$8.1M": funding reads in billions once it gets there. */
export function formatMoney(value: number) {
  if (value >= 1_000_000_000) {
    const billions = value / 1_000_000_000;
    return `$${billions.toFixed(billions >= 10 || value % 1_000_000_000 === 0 ? 0 : 1)}B`;
  }
  return formatUsd(value);
}

export { formatUsd, logoUrl };
