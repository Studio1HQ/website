import data from "@/data/startup-credits.json";

/**
 * Free startup, AI and open-source credit programs. The data lives in
 * data/startup-credits.json; only programs whose official page showed them
 * open when we last checked are in it. Pages show "Updated <date>" only.
 */

export const CREDIT_CATEGORIES = [
  {
    slug: "ai-models",
    label: "AI models & APIs",
    title: "Free AI API Credits for Startups",
    h1: "Free AI API credits",
    intro:
      "Credits for LLM and model APIs: text, image, speech and embedding models from labs and inference platforms.",
  },
  {
    slug: "cloud-hosting",
    label: "Cloud & hosting",
    title: "Free Cloud Credits for Startups",
    h1: "Free cloud and hosting credits",
    intro:
      "Credits for cloud providers, GPUs, serverless platforms, CDNs and app hosting.",
  },
  {
    slug: "ai-tools",
    label: "AI tools & agents",
    title: "Free Credits for AI Tools and Agent Platforms",
    h1: "Free AI tool and agent credits",
    intro:
      "Credits for AI coding tools, agent platforms, vector databases, evaluation and AI infrastructure.",
  },
  {
    slug: "web-search-scraping",
    label: "Web search & scraping",
    title: "Free Web Search and Scraping API Credits",
    h1: "Free web search and scraping credits",
    intro:
      "Credits for search APIs, scraping, crawling and browser automation that AI agents use to read the web.",
  },
  {
    slug: "database-storage",
    label: "Database & storage",
    title: "Free Database Credits for Startups",
    h1: "Free database and storage credits",
    intro:
      "Credits for Postgres, serverless databases, caches, object storage and data platforms.",
  },
  {
    slug: "email-messaging",
    label: "Email & messaging",
    title: "Free Email and Messaging API Credits",
    h1: "Free email and messaging credits",
    intro:
      "Credits for transactional email, SMS, voice, chat and notification APIs.",
  },
  {
    slug: "auth-security",
    label: "Auth & security",
    title: "Free Auth and Security Credits for Startups",
    h1: "Free auth and security credits",
    intro:
      "Credits and free tiers for authentication, identity, secrets, compliance and security tools.",
  },
  {
    slug: "devtools",
    label: "Devtools & CI",
    title: "Free Developer Tool Credits for Startups",
    h1: "Free devtool and CI credits",
    intro:
      "Credits for code hosting, CI/CD, testing, APIs, internal tools and other developer tools.",
  },
  {
    slug: "observability-analytics",
    label: "Observability & analytics",
    title: "Free Observability and Analytics Credits",
    h1: "Free observability and analytics credits",
    intro:
      "Credits for monitoring, logging, error tracking, product analytics and data pipelines.",
  },
  {
    slug: "payments-finance",
    label: "Payments & finance",
    title: "Free Payments and Finance Perks for Startups",
    h1: "Free payments and finance perks",
    intro:
      "Credits and fee waivers for payments, banking, accounting, payroll and legal tools.",
  },
  {
    slug: "design-product",
    label: "Design & product",
    title: "Free Design and Product Tool Credits",
    h1: "Free design and product tool credits",
    intro:
      "Credits for design, prototyping, product management and collaboration tools.",
  },
  {
    slug: "marketing-sales",
    label: "Marketing & sales",
    title: "Free Marketing and Sales Tool Credits",
    h1: "Free marketing and sales credits",
    intro:
      "Credits for CRM, email marketing, support, sales and growth tools.",
  },
  {
    slug: "productivity-ops",
    label: "Productivity & ops",
    title: "Free Productivity Tool Credits for Startups",
    h1: "Free productivity and ops credits",
    intro:
      "Credits for docs, workspace, communication, HR and operations tools.",
  },
  {
    slug: "other",
    label: "Other",
    title: "Other Free Startup Perks",
    h1: "Other free startup perks",
    intro: "Programs that don't fit the categories above.",
  },
] as const;

export type CreditCategory = (typeof CREDIT_CATEGORIES)[number]["slug"];
export type CreditAudience =
  | "startup"
  | "anyone"
  | "open-source"
  | "student"
  | "nonprofit";

export const AUDIENCE_LABELS: Record<CreditAudience, string> = {
  startup: "Startups",
  anyone: "Anyone who signs up",
  "open-source": "Open source",
  student: "Students",
  nonprofit: "Nonprofits",
};

export type CreditProgram = {
  id: string;
  company: string;
  program: string;
  /** The official page to apply from. */
  url: string;
  /** Used for the logo. */
  domain: string;
  category: CreditCategory;
  useCases: string[];
  /** The largest published amount in USD, or null when none is published. */
  valueUsd: number | null;
  valueText: string;
  audience: CreditAudience[];
  /** Needs a VC, accelerator or partner portal to get the full amount. */
  needsPartner: boolean;
  eligibility: string;
  howToApply: string;
  /** Something a reader should know before applying, e.g. the company is being acquired. */
  note?: string;
  /** YYYY-MM-DD: when this listing was last updated. */
  updatedAt: string;
};

/** A time-limited holiday or year-end offer, kept apart from the main list. */
export type SeasonalOffer = CreditProgram & {
  /** YYYY-MM-DD, the last day the offer runs; null when the page gives none. */
  endsAt: string | null;
};

export type CreditsData = {
  updatedAt: string;
  programs: CreditProgram[];
  seasonal?: SeasonalOffer[];
};

export const CREDITS = data as CreditsData;
export const CREDITS_PATH = "/startup-credits";
export const CREDITS_JSON_PATH = "/startup-credits.json";

/** Seasonal offers still running on `today` (end date inclusive). */
export function liveSeasonalOffers(
  offers: SeasonalOffer[] = CREDITS.seasonal ?? [],
  today: Date = new Date(),
) {
  const day = today.toISOString().slice(0, 10);
  return offers.filter((offer) => !offer.endsAt || offer.endsAt >= day);
}

export function getCreditCategory(slug: string) {
  return CREDIT_CATEGORIES.find((category) => category.slug === slug);
}

export function categoryPath(slug: CreditCategory) {
  return `${CREDITS_PATH}/${slug}`;
}

/** Categories big enough for their own page ("other" never gets one). */
export function categoryPageSlugs(programs: CreditProgram[], min = 5) {
  const counts = countBy(programs.map((program) => program.category));
  return CREDIT_CATEGORIES.filter(
    (category) =>
      category.slug !== "other" && (counts.get(category.slug) ?? 0) >= min,
  ).map((category) => category.slug);
}

function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export type CreditFilters = {
  query: string;
  category: CreditCategory | null;
  useCase: string | null;
  audience: CreditAudience | null;
  /** Only programs that don't need a VC, accelerator or partner. */
  selfServe: boolean;
  minValue: number;
  /** Only programs updated in the last N days (0 = any). */
  updatedWithinDays: number;
};

export const EMPTY_FILTERS: CreditFilters = {
  query: "",
  category: null,
  useCase: null,
  audience: null,
  selfServe: false,
  minValue: 0,
  updatedWithinDays: 0,
};

export type CreditSort = "value" | "updated" | "name";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every search term must match the start of a word, as on the OSS page. */
export function searchMatcher(query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return null;
  const patterns = terms.map(
    (term) =>
      new RegExp(`${/^\w/.test(term) ? "\\b" : ""}${escapeRegExp(term)}`, "i"),
  );
  return (text: string) => patterns.every((pattern) => pattern.test(text));
}

function haystack(program: CreditProgram) {
  const category = getCreditCategory(program.category)?.label ?? "";
  return [
    program.company,
    program.program,
    category,
    ...program.useCases,
    program.domain,
  ].join(" ");
}

function daysBetween(from: string, to: Date) {
  return (to.getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86_400_000;
}

export function filterPrograms(
  programs: CreditProgram[],
  filters: CreditFilters,
  today: Date = new Date(),
) {
  const matches = searchMatcher(filters.query);
  return programs.filter((program) => {
    if (filters.category && program.category !== filters.category) return false;
    if (filters.useCase && !program.useCases.includes(filters.useCase))
      return false;
    if (filters.audience && !program.audience.includes(filters.audience))
      return false;
    if (filters.selfServe && program.needsPartner) return false;
    if (filters.minValue > 0 && (program.valueUsd ?? 0) < filters.minValue)
      return false;
    if (
      filters.updatedWithinDays > 0 &&
      daysBetween(program.updatedAt, today) > filters.updatedWithinDays
    )
      return false;
    if (matches && !matches(haystack(program))) return false;
    return true;
  });
}

export function sortPrograms(programs: CreditProgram[], sort: CreditSort) {
  const byName = (a: CreditProgram, b: CreditProgram) =>
    a.company.localeCompare(b.company) || a.program.localeCompare(b.program);
  return [...programs].sort((a, b) => {
    if (sort === "value")
      return (b.valueUsd ?? -1) - (a.valueUsd ?? -1) || byName(a, b);
    if (sort === "updated")
      return b.updatedAt.localeCompare(a.updatedAt) || byName(a, b);
    return byName(a, b);
  });
}

/** How many programs sit in each category and use case. */
export function programFacets(programs: CreditProgram[]) {
  return {
    categories: countBy(programs.map((program) => program.category)),
    useCases: countBy(programs.flatMap((program) => program.useCases)),
  };
}

/** Use cases sorted by how many programs carry them, then A–Z. */
export function listUseCases(programs: CreditProgram[]) {
  const counts = programFacets(programs).useCases;
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([useCase]) => useCase);
}

export function logoUrl(domain: string) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`;
}

export function formatUsd(value: number) {
  if (value >= 1_000_000)
    return `$${(value / 1_000_000).toFixed(value % 1_000_000 ? 1 : 0)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}K`;
  return `$${value}`;
}

export function formatCreditDate(value: string) {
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
export function creditsYear(updatedAt: string = CREDITS.updatedAt) {
  const date = new Date(`${updatedAt}T00:00:00Z`);
  return date.getUTCMonth() === 11
    ? date.getUTCFullYear() + 1
    : date.getUTCFullYear();
}

export function creditsTitle() {
  return `Free Startup Credits and AI Credits (${creditsYear()})`;
}

/** 110–160 characters, written from the live counts. */
export function creditsDescription(category?: CreditCategory) {
  const programs = category
    ? CREDITS.programs.filter((program) => program.category === category)
    : CREDITS.programs;
  const meta = category ? getCreditCategory(category) : undefined;
  const scope = meta ? `${meta.label.toLowerCase()} credit` : "free credit";
  return `${programs.length} ${scope} programs for startups, AI builders and open-source teams. Filter by use case and apply on the official page.`;
}

/** The facts the answer-first summary and FAQ quote. */
export function creditsSummary(programs: CreditProgram[]) {
  const valued = programs.filter((program) => program.valueUsd);
  const largest = sortPrograms(valued, "value").slice(0, 3);
  return {
    count: programs.length,
    companies: new Set(programs.map((program) => program.company)).size,
    totalUsd: valued.reduce((sum, program) => sum + (program.valueUsd ?? 0), 0),
    selfServe: programs.filter((program) => !program.needsPartner).length,
    largest,
  };
}

/**
 * Programs shown first on /startup-credits, in this order. A missing id is
 * skipped (and fails lib/startup-credits.test.ts), so a closed program never
 * shows up here.
 */
export const FEATURED_PROGRAM_IDS = [
  "nebius-ai-builder-program",
  "brightdata-ai-startups",
  "copilotkit-startups",
] as const;

export function featuredPrograms(programs: CreditProgram[] = CREDITS.programs): CreditProgram[] {
  const byId = new Map(programs.map((program) => [program.id, program]));
  return FEATURED_PROGRAM_IDS.flatMap((id) => {
    const program = byId.get(id);
    return program ? [program] : [];
  });
}

/**
 * Tags an outbound program link so the company's analytics show Studio1 as
 * the sender. Existing UTM tags are left alone, and so is anything that isn't
 * a plain http(s) URL.
 */
export function withUtm(url: string, campaign = "startup_credits") {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!/^https?:$/.test(parsed.protocol) || parsed.searchParams.has("utm_source")) return url;
  parsed.searchParams.set("utm_source", "studio1hq.com");
  parsed.searchParams.set("utm_medium", "referral");
  parsed.searchParams.set("utm_campaign", campaign);
  return parsed.toString();
}

/** A "What do you need credits for?" tile: its filter and what it finds. */
export type CreditNeed = {
  label: string;
  match: Partial<Pick<CreditFilters, "useCase" | "category" | "audience">>;
  count: number;
  /** The largest published amount it finds, in USD. */
  topUsd: number | null;
};

const NEED_MATCHES: Pick<CreditNeed, "label" | "match">[] = [
  { label: "Open-source projects", match: { audience: "open-source" } },
  { label: "LLM APIs", match: { useCase: "llm api" } },
  { label: "Cloud & hosting", match: { category: "cloud-hosting" } },
  { label: "GPUs", match: { useCase: "gpu" } },
  { label: "Web search & scraping", match: { category: "web-search-scraping" } },
  { label: "Databases", match: { category: "database-storage" } },
  { label: "Email & messaging", match: { category: "email-messaging" } },
  { label: "Auth & security", match: { category: "auth-security" } },
  { label: "Monitoring & analytics", match: { category: "observability-analytics" } },
];

export function creditNeeds(programs: CreditProgram[]): CreditNeed[] {
  return NEED_MATCHES.map((need) => {
    const found = filterPrograms(programs, { ...EMPTY_FILTERS, ...need.match });
    return {
      ...need,
      count: found.length,
      topUsd: sortPrograms(found, "value")[0]?.valueUsd ?? null,
    };
  });
}
