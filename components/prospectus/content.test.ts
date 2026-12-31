import { describe, expect, it } from "vitest";
import { ALSO_AT, JOINED } from "@/data/hackathon-lineup";
import {
  ALSO_AT_HACKATHONS,
  JOINED_HACKATHONS,
  TIERS,
  TIER_ROWS,
  written,
} from "@/components/prospectus/content";

describe("the brochure's past hackathons", () => {
  it("say what the hackathons page says we did there", () => {
    for (const shown of JOINED_HACKATHONS) {
      const listed = JOINED.find((hackathon) => hackathon.name === shown.name);
      expect(listed, shown.name).toBeDefined();
      expect({ role: shown.role, when: shown.when }).toEqual({
        role: listed?.role,
        when: listed?.when,
      });
    }
  });

  it("name every other one, once", () => {
    const shown: string[] = JOINED_HACKATHONS.map(
      (hackathon) => hackathon.name,
    );
    const rest = [
      ...JOINED.map((hackathon) => hackathon.name).filter(
        (name) => !shown.includes(name),
      ),
      ...ALSO_AT,
    ];
    expect([...ALSO_AT_HACKATHONS].sort()).toEqual(rest.sort());
  });
});

describe("the sponsor tiers", () => {
  it("give a higher tier everything a lower one has", () => {
    for (const { rows } of TIER_ROWS) {
      for (const { name, cells } of rows) {
        expect(cells, name).toHaveLength(TIERS.length);
        const worth = cells.map(Number);
        for (let tier = 1; tier < worth.length; tier++) {
          expect(worth[tier - 1], name).toBeGreaterThanOrEqual(worth[tier]);
        }
      }
    }
  });
});

describe("written", () => {
  it("writes a link the way it is read on paper", () => {
    expect(written("https://www.studio1hq.com/hackathons")).toBe(
      "studio1hq.com/hackathons",
    );
    expect(written("https://www.buildathon.studio1hq.com/")).toBe(
      "buildathon.studio1hq.com",
    );
    expect(written("https://cal.com/studio1/collab")).toBe(
      "cal.com/studio1/collab",
    );
  });

  it("writes an email link as the address alone", () => {
    expect(written("mailto:community@studio1hq.com?subject=Hello")).toBe(
      "community@studio1hq.com",
    );
  });
});
