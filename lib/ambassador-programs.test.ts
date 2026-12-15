import { describe, expect, it } from "vitest";
import { AMBASSADOR_PROGRAMS } from "@/data/ambassador-programs";
import { daysUntil, perkList } from "@/lib/ambassador-programs";

describe("perkList", () => {
  it("splits at commas and the final and", () => {
    expect(
      perkList(
        "250K credits a month, $150–$1,500 bonus per approved post and build bounties",
      ),
    ).toEqual([
      "250K credits a month",
      "$150–$1,500 bonus per approved post",
      "Build bounties",
    ]);
  });

  it("splits a two-item line with no comma", () => {
    expect(
      perkList("A complimentary Max plan and early access to new tools"),
    ).toEqual(["A complimentary Max plan", "Early access to new tools"]);
  });

  it("keeps a single benefit whole", () => {
    expect(perkList("Event promotion")).toEqual(["Event promotion"]);
  });

  it("gives every listed program at least one benefit and no empty items", () => {
    for (const program of AMBASSADOR_PROGRAMS) {
      const items = perkList(program.perks);
      expect(items.length, program.id).toBeGreaterThan(0);
      for (const item of items)
        expect(item.length, program.id).toBeGreaterThan(2);
    }
  });
});

describe("daysUntil", () => {
  it("counts whole days", () => {
    expect(daysUntil("2027-01-05", "2026-12-15")).toBe(21);
    expect(daysUntil("2026-12-15", "2026-12-15")).toBe(0);
  });
});

describe("brandColour", () => {
  it("has a colour for every listed company", async () => {
    const { brandColour } = await import("@/lib/ambassador-programs");
    for (const program of AMBASSADOR_PROGRAMS) {
      expect(brandColour(program.company).hex, program.company).not.toBe(
        "#141414",
      );
    }
  });

  it("puts dark text on light brands", async () => {
    const { brandColour } = await import("@/lib/ambassador-programs");
    expect(brandColour("Higgsfield").darkText).toBe(true);
    expect(brandColour("Anthropic").darkText).toBe(false);
  });
});

describe("bannerRole", () => {
  it("names the role a program gives", async () => {
    const { bannerRole } = await import("@/lib/ambassador-programs");
    expect(bannerRole("Cursor Ambassadors")).toBe("Ambassadors");
    expect(bannerRole("Docker Captains")).toBe("Captains");
    expect(bannerRole("OpenAI Student Collective (Campus Lead)")).toBe(
      "Campus Lead",
    );
    expect(bannerRole("Replit Campus Leaders")).toBe("Campus Leaders");
    expect(bannerRole("Runway Creative Partners Program")).toBe("Partners");
  });
});
