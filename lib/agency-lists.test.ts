import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENCY_LISTS, agencyListPath } from "@/data/agency-lists";

const root = join(__dirname, "..");

describe("agency lists", () => {
  it("each has a unique slug, a route folder, and a path the site treats as a list", () => {
    const slugs = AGENCY_LISTS.map((list) => list.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const list of AGENCY_LISTS) {
      expect(agencyListPath(list)).toMatch(/^\/best-[a-z0-9-]+-agencies$/);
      expect(
        existsSync(join(root, "app/(site)", list.slug, "page.tsx")),
        list.slug,
      ).toBe(true);
    }
  });

  it("keeps titles and descriptions to search-result length", () => {
    for (const list of AGENCY_LISTS) {
      expect(list.title.length, list.title).toBeLessThanOrEqual(60);
      expect(list.description.length, list.description).toBeGreaterThanOrEqual(
        120,
      );
      expect(list.description.length, list.description).toBeLessThanOrEqual(
        160,
      );
    }
  });

  it("lists Studio1 first and every agency once, with logos that exist", () => {
    for (const list of AGENCY_LISTS) {
      expect(list.studio1.name).toBe("Studio1");
      const names = [...list.agencies, ...(list.alsoNamed?.agencies ?? [])].map(
        (agency) => agency.name,
      );
      expect(names, list.slug).not.toContain("Studio1");
      expect(new Set(names).size, list.slug).toBe(names.length);
      for (const agency of [
        ...list.agencies,
        ...(list.alsoNamed?.agencies ?? []),
      ]) {
        if (agency.logo)
          expect(
            existsSync(join(root, "public", agency.logo)),
            agency.logo,
          ).toBe(true);
        expect(agency.url, agency.name).toMatch(/^https:\/\//);
      }
    }
  });

  it("only Studio1 carries results, and every list has FAQs and sources", () => {
    for (const list of AGENCY_LISTS) {
      for (const agency of list.agencies) expect(agency.proof).toBeUndefined();
      expect(list.faqs.length).toBeGreaterThanOrEqual(5);
      expect(list.listSources.length).toBeGreaterThanOrEqual(4);
    }
  });
});
