import { describe, expect, it } from "vitest";
import {
  AUDIENCE_LABELS,
  EMPTY_LAUNCH_FILTERS,
  LAUNCH,
  LAUNCH_CATEGORIES,
  LAUNCH_PICK_IDS,
  PRICING_LABELS,
  filterLaunchSites,
  launchCategoryPageSlugs,
  launchDescription,
  launchTitle,
  sortLaunchSites,
  type LaunchSite,
} from "@/lib/launch-directories";

const categories = new Set<string>(LAUNCH_CATEGORIES.map((category) => category.slug));

describe("launch directories data", () => {
  const sites = LAUNCH.sites;

  it("has unique ids and domains with submit pages", () => {
    expect(new Set(sites.map((site) => site.id)).size).toBe(sites.length);
  });

  it.each(sites.map((site) => [site.id, site] as const))("%s is complete", (_, site) => {
    expect(site.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(site.url).toMatch(/^https:\/\//);
    if (site.submitUrl) expect(site.submitUrl).toMatch(/^https:\/\//);
    expect(categories.has(site.category)).toBe(true);
    expect(Object.keys(PRICING_LABELS)).toContain(site.pricing);
    for (const audience of site.audience) expect(Object.keys(AUDIENCE_LABELS)).toContain(audience);
    expect(site.oneLiner.length).toBeLessThanOrEqual(140);
    expect(site.updatedAt <= LAUNCH.updatedAt).toBe(true);
  });

  it("only picks sites that are listed", () => {
    if (!sites.length) return;
    const ids = new Set(sites.map((site) => site.id));
    for (const id of LAUNCH_PICK_IDS) expect(ids.has(id), id).toBe(true);
  });
});

describe("launch directories helpers", () => {
  const site = (id: string, extra: Partial<LaunchSite> = {}): LaunchSite => ({
    id,
    name: id,
    url: `https://${id}.com`,
    submitUrl: null,
    domain: `${id}.com`,
    category: "launch-platforms",
    audience: ["developers"],
    pricing: "free",
    priceText: null,
    linkType: null,
    oneLiner: "x",
    howItWorks: "x",
    devtoolFit: false,
    updatedAt: "2026-12-17",
    ...extra,
  });
  const sample = [
    site("a"),
    site("b", { category: "ai-directories", pricing: "paid", audience: ["ai"] }),
    site("c", { devtoolFit: true, linkType: "dofollow" }),
  ];
  const run = (patch: Partial<typeof EMPTY_LAUNCH_FILTERS>) =>
    filterLaunchSites(sample, { ...EMPTY_LAUNCH_FILTERS, ...patch }).map((item) => item.id);

  it("filters", () => {
    expect(run({ category: "ai-directories" })).toEqual(["b"]);
    expect(run({ pricing: "paid" })).toEqual(["b"]);
    expect(run({ audience: "ai" })).toEqual(["b"]);
    expect(run({ devtoolOnly: true })).toEqual(["c"]);
    expect(run({ dofollowOnly: true })).toEqual(["c"]);
  });

  it("sorts by category with devtool fits first", () => {
    expect(sortLaunchSites(sample).map((item) => item.id)).toEqual(["c", "a", "b"]);
  });

  it("keeps titles and descriptions within limits", () => {
    expect(`${launchTitle()} | Studio1`.length).toBeLessThanOrEqual(60);
    expect(launchDescription(undefined, 150).length).toBeLessThanOrEqual(160);
    expect(launchDescription(undefined, 150).length).toBeGreaterThanOrEqual(110);
    for (const category of LAUNCH_CATEGORIES) {
      expect(`${category.title} | Studio1`.length, category.slug).toBeLessThanOrEqual(60);
      const description = launchDescription(category.slug);
      expect(description.length, category.slug).toBeLessThanOrEqual(160);
      expect(description.length, category.slug).toBeGreaterThanOrEqual(110);
    }
    expect(launchCategoryPageSlugs(sample, 1)).toEqual(["launch-platforms", "ai-directories"]);
  });
});
