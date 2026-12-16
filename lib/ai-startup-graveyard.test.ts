import { describe, expect, it } from "vitest";
import {
  CAUSE_LABELS,
  EMPTY_GRAVEYARD_FILTERS,
  GRAVEYARD,
  GRAVEYARD_CATEGORIES,
  STATUS_LABELS,
  filterStartups,
  formatDied,
  formatMoney,
  graveyardCategoryPageSlugs,
  graveyardDescription,
  graveyardSummary,
  graveyardTitle,
  lifespan,
  sortStartups,
  type DeadStartup,
} from "@/lib/ai-startup-graveyard";

const startups = GRAVEYARD.startups;
const categories = new Set<string>(GRAVEYARD_CATEGORIES.map((category) => category.slug));

describe("graveyard data", () => {
  it("has entries and a valid updated date", () => {
    expect(startups.length).toBeGreaterThan(20);
    expect(GRAVEYARD.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("gives every entry a unique id and a unique name", () => {
    expect(new Set(startups.map((startup) => startup.id)).size).toBe(startups.length);
    expect(new Set(startups.map((startup) => startup.name.toLowerCase())).size).toBe(startups.length);
  });

  it.each(startups.map((startup) => [startup.id, startup] as const))("%s is complete and sourced", (_, startup) => {
    expect(startup.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(startup.sourceUrl).toMatch(/^https:\/\//);
    expect(startup.sourceTitle.length).toBeGreaterThan(3);
    expect(startup.domain).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
    expect(categories.has(startup.category)).toBe(true);
    expect(Object.keys(STATUS_LABELS)).toContain(startup.status);
    expect(Object.keys(CAUSE_LABELS)).toContain(startup.causeTag);
    // Died in the AI era and not after the last update.
    expect(startup.died).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    expect(Number(startup.died.slice(0, 4))).toBeGreaterThanOrEqual(2022);
    expect(startup.died <= GRAVEYARD.updatedAt.slice(0, 7)).toBe(true);
    if (startup.founded !== null) expect(startup.founded).toBeLessThanOrEqual(Number(startup.died.slice(0, 4)));
    if (startup.fundingUsd !== null) expect(startup.fundingUsd).toBeGreaterThan(0);
    // The second life is always filled in.
    for (const text of [startup.oneLiner, startup.cause, startup.lesson, startup.whatsChanged, startup.tryItNow])
      expect(text.trim().length).toBeGreaterThan(10);
  });
});

describe("graveyard helpers", () => {
  const sample: DeadStartup[] = [
    { ...startups[0], id: "a", name: "Alpha", died: "2024-03", fundingUsd: 10, worthReviving: true, causeTag: "no-pmf", status: "shut-down" },
    { ...startups[0], id: "b", name: "Beta", died: "2026-11", fundingUsd: null, worthReviving: false, causeTag: "killed-by-model-provider", status: "pivoted" },
    { ...startups[0], id: "c", name: "Gamma", died: "2025-07", fundingUsd: 500, worthReviving: true, causeTag: "acqui-hire", status: "acqui-hired" },
  ];

  it("sorts by death date, funding and name", () => {
    expect(sortStartups(sample, "died").map((startup) => startup.id)).toEqual(["b", "c", "a"]);
    expect(sortStartups(sample, "funding").map((startup) => startup.id)).toEqual(["c", "a", "b"]);
    expect(sortStartups(sample, "name").map((startup) => startup.id)).toEqual(["a", "b", "c"]);
  });

  it("filters by status, cause, year and revivable", () => {
    const run = (patch: Partial<typeof EMPTY_GRAVEYARD_FILTERS>) =>
      filterStartups(sample, { ...EMPTY_GRAVEYARD_FILTERS, ...patch }).map((startup) => startup.id);
    expect(run({ status: "pivoted" })).toEqual(["b"]);
    expect(run({ cause: "acqui-hire" })).toEqual(["c"]);
    expect(run({ year: 2024 })).toEqual(["a"]);
    expect(run({ revivable: true })).toEqual(["a", "c"]);
    expect(run({ query: "gam" })).toEqual(["c"]);
  });

  it("summarises counts from the data", () => {
    const summary = graveyardSummary(sample);
    expect(summary.count).toBe(3);
    expect(summary.totalFundingUsd).toBe(510);
    expect(summary.modelProvider).toBe(1);
    expect(summary.acquired).toBe(1);
    expect(summary.firstYear).toBe(2024);
    expect(summary.lastYear).toBe(2026);
  });

  it("formats funding in millions and billions", () => {
    expect(formatMoney(3_323_400_000)).toBe("$3.3B");
    expect(formatMoney(1_000_000_000)).toBe("$1B");
    expect(formatMoney(450_000_000)).toBe("$450M");
    expect(formatMoney(8_100_000)).toBe("$8.1M");
  });

  it("formats dates and lifespans", () => {
    expect(formatDied("2026-11")).toBe("Nov 2026");
    expect(lifespan({ ...sample[0], founded: 2021 })).toBe("2021 – 2024");
    expect(lifespan({ ...sample[0], founded: null })).toBe("† 2024");
  });

  it("keeps SEO title and descriptions within limits", () => {
    expect(`${graveyardTitle()} | Studio1`.length).toBeLessThanOrEqual(60);
    const pages = [undefined, ...graveyardCategoryPageSlugs(startups)];
    for (const page of pages) {
      const description = graveyardDescription(page);
      expect(description.length).toBeGreaterThanOrEqual(110);
      expect(description.length).toBeLessThanOrEqual(160);
    }
    for (const category of GRAVEYARD_CATEGORIES) expect(`${category.title} | Studio1`.length).toBeLessThanOrEqual(60);
  });
});
