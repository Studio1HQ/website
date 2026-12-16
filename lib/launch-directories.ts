import data from "@/data/launch-directories.json";
import { searchMatcher } from "@/lib/startup-credits";

/**
 * Places to launch and list a product (/launch-directories): launch
 * platforms, developer communities, AI, devtool, open-source and MCP
 * directories, review sites, newsletters and startup databases. Every entry
 * was checked on the site itself on the date it shows.
 */

export const LAUNCH_PATH = "/launch-directories";
export const LAUNCH_JSON_PATH = "/launch-directories.json";

export const LAUNCH_CATEGORIES = [
  {
    slug: "launch-platforms",
    label: "Launch platforms",
    noun: "launch platforms",
    title: "Product Launch Platforms Like Product Hunt",
    intro: "Sites built around launch days, upvotes and a daily leaderboard.",
  },
  {
    slug: "developer-communities",
    label: "Developer communities",
    noun: "developer communities",
    title: "Developer Communities to Launch a Devtool",
    intro: "Forums and feeds where developers share and discuss new tools.",
  },
  {
    slug: "ai-directories",
    label: "AI directories",
    noun: "AI tool directories",
    title: "AI Tool Directories to Submit Your AI Product",
    intro: "Directories that list AI tools by category, often with search traffic of their own.",
  },
  {
    slug: "devtool-directories",
    label: "Devtool directories",
    noun: "developer tool directories",
    title: "Developer Tool Directories to List Your Devtool",
    intro: "Stacks, alternatives and tool directories developers browse when choosing software.",
  },
  {
    slug: "open-source",
    label: "Open source",
    noun: "open-source directories and lists",
    title: "Where to List an Open-Source Project",
    intro: "Open-source alternative directories and curated GitHub lists.",
  },
  {
    slug: "mcp-agents",
    label: "MCP and agents",
    noun: "MCP server and AI agent directories",
    title: "MCP Server and AI Agent Directories",
    intro: "Registries and directories where agents and their builders find MCP servers and agents.",
  },
  {
    slug: "review-sites",
    label: "Review sites",
    noun: "software review sites",
    title: "Software Review Sites to List Your Product",
    intro: "B2B software marketplaces where buyers compare tools and read reviews.",
  },
  {
    slug: "newsletters",
    label: "Newsletters",
    noun: "newsletters that feature new tools",
    title: "Newsletters That Feature New Dev and AI Tools",
    intro: "Newsletters that take submissions or feature new tools for developers and AI builders.",
  },
  {
    slug: "startup-databases",
    label: "Startup databases",
    noun: "startup databases",
    title: "Startup Databases to List Your Startup",
    intro: "Startup profiles and databases that investors, press and job seekers search.",
  },
] as const;

export type LaunchCategory = (typeof LAUNCH_CATEGORIES)[number]["slug"];

export const PRICING_LABELS = { free: "Free", freemium: "Free + paid", paid: "Paid" } as const;
export type LaunchPricing = keyof typeof PRICING_LABELS;

export const AUDIENCE_LABELS = {
  developers: "Developers",
  ai: "AI",
  saas: "SaaS",
  startups: "Startups",
  "open-source": "Open source",
  makers: "Makers",
  b2b: "B2B",
  consumers: "Consumers",
} as const;
export type LaunchAudience = keyof typeof AUDIENCE_LABELS;

export type LaunchSite = {
  id: string;
  name: string;
  url: string;
  submitUrl: string | null;
  domain: string;
  category: LaunchCategory;
  audience: LaunchAudience[];
  pricing: LaunchPricing;
  priceText: string | null;
  linkType: "dofollow" | "nofollow" | null;
  oneLiner: string;
  howItWorks: string;
  devtoolFit: boolean;
  updatedAt: string;
};

export const LAUNCH = data as { updatedAt: string; sites: LaunchSite[] };

/** Where we'd start a devtool launch, in order; missing ids are skipped. */
export const LAUNCH_PICK_IDS = [
  "hacker-news",
  "product-hunt",
  "devhunt",
  "peerlist-launchpad",
  "daily-dev",
  "reddit-sideproject",
];

export function launchPicks(sites: LaunchSite[] = LAUNCH.sites) {
  const byId = new Map(sites.map((site) => [site.id, site]));
  return LAUNCH_PICK_IDS.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []));
}

export function getLaunchCategory(slug: string) {
  return LAUNCH_CATEGORIES.find((category) => category.slug === slug);
}

export function launchCategoryPath(slug: LaunchCategory) {
  return `${LAUNCH_PATH}/${slug}`;
}

export type LaunchFilters = {
  query: string;
  category: LaunchCategory | null;
  pricing: LaunchPricing | null;
  audience: LaunchAudience | null;
  devtoolOnly: boolean;
  dofollowOnly: boolean;
};

export const EMPTY_LAUNCH_FILTERS: LaunchFilters = {
  query: "",
  category: null,
  pricing: null,
  audience: null,
  devtoolOnly: false,
  dofollowOnly: false,
};

export function filterLaunchSites(sites: LaunchSite[], filters: LaunchFilters) {
  const matches = searchMatcher(filters.query);
  return sites.filter((site) => {
    if (filters.category && site.category !== filters.category) return false;
    if (filters.pricing && site.pricing !== filters.pricing) return false;
    if (filters.audience && !site.audience.includes(filters.audience)) return false;
    if (filters.devtoolOnly && !site.devtoolFit) return false;
    if (filters.dofollowOnly && site.linkType !== "dofollow") return false;
    if (matches && !matches(`${site.name} ${site.domain} ${site.oneLiner} ${getLaunchCategory(site.category)?.label ?? ""}`))
      return false;
    return true;
  });
}

const CATEGORY_ORDER = new Map(LAUNCH_CATEGORIES.map((category, index) => [category.slug, index]));

/** Category order first, devtool fits first within it, then A to Z. */
export function sortLaunchSites(sites: LaunchSite[], sort: "category" | "name" = "category") {
  return [...sites].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name);
    return (
      (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99) ||
      Number(b.devtoolFit) - Number(a.devtoolFit) ||
      a.name.localeCompare(b.name)
    );
  });
}

export function launchSummary(sites: LaunchSite[]) {
  const count = (test: (site: LaunchSite) => boolean) => sites.filter(test).length;
  const categories = new Map<LaunchCategory, number>();
  for (const site of sites) categories.set(site.category, (categories.get(site.category) ?? 0) + 1);
  return {
    count: sites.length,
    free: count((site) => site.pricing === "free"),
    freemium: count((site) => site.pricing === "freemium"),
    paid: count((site) => site.pricing === "paid"),
    devtool: count((site) => site.devtoolFit),
    dofollow: count((site) => site.linkType === "dofollow"),
    categories,
  };
}

/** Categories big enough for their own page. */
export function launchCategoryPageSlugs(sites: LaunchSite[], min = 5): LaunchCategory[] {
  const { categories } = launchSummary(sites);
  return LAUNCH_CATEGORIES.filter((category) => (categories.get(category.slug) ?? 0) >= min).map(
    (category) => category.slug,
  );
}

export function launchTitle(category?: LaunchCategory) {
  return category ? getLaunchCategory(category)!.title : "Where to Launch a Product: Sites and Directories";
}

export function launchDescription(category?: LaunchCategory, count = LAUNCH.sites.length) {
  if (category) {
    const meta = getLaunchCategory(category)!;
    return `${meta.intro} Each one checked on its own site, with the submit link and price.`;
  }
  return `${count} places to launch a devtool, AI or SaaS product: Product Hunt alternatives, developer communities, AI and MCP directories, each checked.`;
}
