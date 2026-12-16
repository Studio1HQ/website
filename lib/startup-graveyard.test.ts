import { describe, expect, it } from "vitest";
import { CAUSE_LABELS, GRAVEYARD, STATUS_LABELS } from "@/lib/ai-startup-graveyard";
import {
  ALL_GRAVES,
  EMPTY_GOOGLE_FILTERS,
  EMPTY_STARTUP_FILTERS,
  GOOGLE_GRAVEYARD,
  GOOGLE_TYPES,
  STARTUP_CATEGORIES,
  STARTUP_GRAVEYARD,
  averageLifespan,
  biggestBurns,
  deathsByYear,
  decadeOf,
  diedIn,
  filterGoogleProducts,
  filterGraveStartups,
  formatMonth,
  googleGraveyardDescription,
  graveGroup,
  googleGraveyardTitle,
  sortGraveStartups,
  startupCategoryPageSlugs,
  startupGraveyardDescription,
  startupGraveyardTitle,
  toCsv,
  yearsAlive,
  type GoogleProduct,
  type GraveStartup,
} from "@/lib/startup-graveyard";

const UPDATED = STARTUP_GRAVEYARD.updatedAt;
/** The lead lists are never named or linked anywhere in the data. */
const FORBIDDEN = /loot-?drop|killedbygoogle|killed by google/i;
const categories = new Set<string>(STARTUP_CATEGORIES.map((category) => category.slug));

describe("startup graveyard data", () => {
  const startups = STARTUP_GRAVEYARD.startups;

  it("has unique ids and names", () => {
    expect(new Set(startups.map((startup) => startup.id)).size).toBe(startups.length);
    expect(new Set(startups.map((startup) => startup.name.toLowerCase())).size).toBe(startups.length);
  });

  it("never mentions the lead sites", () => {
    expect(JSON.stringify(STARTUP_GRAVEYARD)).not.toMatch(FORBIDDEN);
    expect(JSON.stringify(GOOGLE_GRAVEYARD)).not.toMatch(FORBIDDEN);
  });

  it.each(startups.map((startup) => [startup.id, startup] as const))("%s is complete and sourced", (_, startup) => {
    expect(startup.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(startup.sourceUrl).toMatch(/^https:\/\//);
    expect(categories.has(startup.category)).toBe(true);
    expect(Object.keys(STATUS_LABELS)).toContain(startup.status);
    expect(Object.keys(CAUSE_LABELS)).toContain(startup.causeTag);
    expect(startup.died).toMatch(/^\d{4}(-(0[1-9]|1[0-2]))?$/);
    expect(startup.died.slice(0, 7) <= UPDATED.slice(0, 7)).toBe(true);
    if (startup.founded !== null) expect(startup.founded).toBeLessThanOrEqual(Number(startup.died.slice(0, 4)));
    expect(startup.oneLiner.length).toBeGreaterThan(5);
    expect(startup.cause.length).toBeGreaterThan(10);
  });
});

describe("google graveyard data", () => {
  const products = GOOGLE_GRAVEYARD.products;

  it("has unique ids", () => {
    expect(new Set(products.map((product) => product.id)).size).toBe(products.length);
  });

  it.each(products.map((product) => [product.id, product] as const))("%s is complete and sourced", (_, product) => {
    expect(product.sourceUrl).toMatch(/^https:\/\//);
    expect(Object.keys(GOOGLE_TYPES)).toContain(product.type);
    expect(product.launched).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(product.died).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(product.launched <= product.died).toBe(true);
    // Only announced closures may have a future date.
    if (product.died > GOOGLE_GRAVEYARD.updatedAt.slice(0, 7)) expect(product.scheduled).toBe(true);
  });
});

describe("startup graveyard helpers", () => {
  const base = {
    domain: null,
    oneLiner: "x",
    founded: null,
    cause: "x",
    sourceUrl: "https://example.com",
    sourceTitle: "x",
    lesson: "x",
    tryItNow: "x",
  };
  const sample: GraveStartup[] = [
    { ...base, id: "a", name: "Alpha", category: "fintech", ai: false, status: "shut-down", died: "2015-03", fundingUsd: 10, causeTag: "no-pmf" },
    { ...base, id: "b", name: "Beta", category: "ai", ai: true, status: "pivoted", died: "2024", fundingUsd: null, causeTag: "competition" },
    { ...base, id: "c", name: "Gamma", category: "fintech", ai: false, status: "acqui-hired", died: "2019-07", fundingUsd: 500, causeTag: "acqui-hire" },
  ];

  it("filters by category, decade and AI", () => {
    const run = (patch: Partial<typeof EMPTY_STARTUP_FILTERS>) =>
      filterGraveStartups(sample, { ...EMPTY_STARTUP_FILTERS, ...patch }).map((startup) => startup.id);
    expect(run({ category: "fintech" })).toEqual(["a", "c"]);
    expect(run({ decade: "2010s" })).toEqual(["a", "c"]);
    expect(run({ group: "ai" })).toEqual(["b"]);
    expect(run({ group: "other" })).toEqual(["a", "c"]);
    expect(run({ query: "gam" })).toEqual(["c"]);
  });

  it("sorts by date and funding", () => {
    expect(sortGraveStartups(sample, "died").map((startup) => startup.id)).toEqual(["b", "c", "a"]);
    expect(sortGraveStartups(sample, "funding").map((startup) => startup.id)).toEqual(["c", "a", "b"]);
  });

  it("formats months, decades and lifespans", () => {
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatMonth("2019")).toBe("2019");
    expect(decadeOf(2019)).toBe("2010s");
    const product = { launched: "2013-07", died: "2024-08" } as GoogleProduct;
    expect(yearsAlive(product)).toBe(11);
    expect(
      filterGoogleProducts([{ ...product, id: "p", name: "Reader", oneLiner: "", type: "app", ai: false, scheduled: false, replacedBy: null, sourceUrl: "", sourceTitle: "" }], {
        ...EMPTY_GOOGLE_FILTERS,
        type: "hardware",
      }),
    ).toEqual([]);
  });

  it("keeps titles and descriptions within SEO limits", () => {
    expect(`${startupGraveyardTitle()} | Studio1`.length).toBeLessThanOrEqual(60);
    expect(`${googleGraveyardTitle()} | Studio1`.length).toBeLessThanOrEqual(60);
    const google = googleGraveyardDescription();
    expect(google.length).toBeLessThanOrEqual(160);
    for (const category of [undefined, ...startupCategoryPageSlugs(STARTUP_GRAVEYARD.startups)]) {
      const description = startupGraveyardDescription(category);
      expect(description.length).toBeLessThanOrEqual(160);
    }
    for (const category of STARTUP_CATEGORIES) expect(`${category.label} Startup Graveyard | Studio1`.length).toBeLessThanOrEqual(60);
  });
});

describe("graveyard record helpers", () => {
  const grave = (id: string, died: string, extra: Partial<{ fundingUsd: number | null; founded: number | null; status: "shut-down" | "acqui-hired" | "absorbed" | "pivoted" }> = {}) => ({
    id,
    name: id,
    status: "shut-down" as const,
    founded: null,
    fundingUsd: null,
    died,
    ...extra,
  });

  it("lists one year's dead, newest first", () => {
    const list = [grave("a", "2026-02"), grave("b", "2025-12"), grave("c", "2026-11")];
    expect(diedIn(list, 2026).map((item) => item.id)).toEqual(["c", "a"]);
  });

  it("ranks the biggest burns and skips unknown funding", () => {
    const list = [grave("a", "2020", { fundingUsd: 5 }), grave("b", "2021"), grave("c", "2022", { fundingUsd: 9 })];
    expect(biggestBurns(list).map((item) => item.id)).toEqual(["c", "a"]);
  });

  it("counts deaths per year with gaps filled", () => {
    const list = [
      grave("a", "2008"),
      grave("b", "2010-03"),
      grave("c", "2012", { status: "pivoted" }),
      grave("d", "2012", { status: "acqui-hired" }),
    ];
    const { years, earlier } = deathsByYear(list, 2010);
    expect(earlier).toBe(1);
    expect(years.map((row) => [row.year, row.total])).toEqual([
      [2010, 1],
      [2011, 0],
      [2012, 2],
    ]);
    expect(years[2]).toMatchObject({ shutDown: 0, acquired: 1, pivoted: 1 });
  });

  it("averages lifespan over known founding years", () => {
    expect(averageLifespan([grave("a", "2020", { founded: 2010 }), grave("b", "2020", { founded: 2016 }), grave("c", "2020")])).toEqual({
      years: 7,
      known: 2,
    });
  });

  it("writes valid CSV", () => {
    expect(toCsv([{ name: 'Say "hi", world', n: 2, empty: null }], ["name", "n", "empty"])).toBe('name,n,empty\r\n"Say ""hi"", world",2,\r\n');
  });

  it("puts every AI-era startup in the full list once", () => {
    const ids = STARTUP_GRAVEYARD.startups.map((startup) => startup.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const startup of GRAVEYARD.startups) expect(ids).toContain(startup.id);
  });
});

describe("combined list", () => {
  it("holds every startup and every closed Google product once", () => {
    const closed = GOOGLE_GRAVEYARD.products.filter((product) => !product.scheduled).length;
    expect(ALL_GRAVES.length).toBe(STARTUP_GRAVEYARD.startups.length + closed);
    expect(new Set(ALL_GRAVES.map((grave) => grave.id)).size).toBe(ALL_GRAVES.length);
    expect(ALL_GRAVES.every((grave) => grave.died.slice(0, 7) <= STARTUP_GRAVEYARD.updatedAt.slice(0, 7))).toBe(true);
  });

  it("splits into AI, Google and other", () => {
    const google = ALL_GRAVES.filter((grave) => graveGroup(grave) === "google");
    expect(google.length).toBeGreaterThan(0);
    expect(google.every((grave) => grave.google && !grave.lesson)).toBe(true);
    expect(filterGraveStartups(ALL_GRAVES, { ...EMPTY_STARTUP_FILTERS, group: "google" })).toHaveLength(google.length);
    expect(filterGraveStartups(ALL_GRAVES, { ...EMPTY_STARTUP_FILTERS, category: "other" }).some((grave) => grave.google)).toBe(false);
  });
});
