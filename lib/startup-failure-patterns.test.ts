import { describe, expect, it } from "vitest";
import { CAUSE_LABELS, type GraveyardCause } from "@/lib/ai-startup-graveyard";
import { CHECK_QUESTIONS, FAILURE_PATTERNS, GROWTH_AREAS, patternForCause, scoreCheck } from "@/lib/startup-failure-patterns";

describe("failure patterns", () => {
  it("map every cause tag except 'other' to exactly one pattern", () => {
    for (const cause of Object.keys(CAUSE_LABELS) as GraveyardCause[]) {
      const owners = FAILURE_PATTERNS.filter((pattern) => pattern.causes.includes(cause));
      expect(owners.length, cause).toBe(cause === "other" ? 0 : 1);
    }
    expect(patternForCause("hardware")?.slug).toBe("hardware");
  });

  it("point every question and growth area at real things", () => {
    const areas = new Set(GROWTH_AREAS.map((area) => area.slug));
    const patterns = new Set(FAILURE_PATTERNS.map((pattern) => pattern.slug));
    for (const question of CHECK_QUESTIONS) for (const slug of question.areas) expect(areas.has(slug), slug).toBe(true);
    for (const area of GROWTH_AREAS) {
      expect(patterns.has(area.pattern), area.slug).toBe(true);
      expect(area.service.href).toMatch(/^\/[a-z-]+$/);
      expect(CHECK_QUESTIONS.some((question) => question.areas.includes(area.slug)), area.slug).toBe(true);
    }
  });

  it("ranks the growth areas the answers point at", () => {
    const results = scoreCheck({ search: 2, ai: 2, content: 2, launch: 1 });
    expect(results[0]).toMatchObject({ score: 6, max: 6, level: "high" });
    expect(results[0].area.slug).toBe("discovery");
    expect(results.find((result) => result.area.slug === "launches")?.level).toBe("medium");
    expect(scoreCheck({}).every((result) => result.level === "low")).toBe(true);
  });
});
