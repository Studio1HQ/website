import { describe, expect, it } from "vitest";
import {
  FIT_FILTERS,
  fitLabel,
  matchesFit,
  parseFitFilter,
  toCompanyFit,
} from "@/lib/internal/gtm/fit";

describe("a company's fit", () => {
  it("reads a row of agent_fit as short plain reasons", () => {
    expect(
      toCompanyFit({
        org_id: "o1",
        level: "strong",
        reasons: [
          "  Raised a seed\nin October ",
          "",
          42,
          "No DevRel‮ hire yet",
        ],
        checked_at: "2026-11-30T10:00:00Z",
        facts: { stars: 4100 },
      }),
    ).toEqual({
      org_id: "o1",
      level: "strong",
      reasons: ["Raised a seed in October", "No DevRel hire yet"],
      checked_at: "2026-11-30T10:00:00Z",
    });
  });

  it("drops a row with a level it doesn't know, and caps the reasons", () => {
    expect(toCompanyFit({ org_id: "o1", level: "great" })).toBeNull();
    expect(toCompanyFit({ level: "good" })).toBeNull();
    const many = toCompanyFit({
      org_id: "o1",
      level: "good",
      reasons: Array.from(
        { length: 12 },
        (_, n) => `Reason ${n} ${"x".repeat(400)}`,
      ),
    });
    expect(many?.reasons).toHaveLength(8);
    expect(many?.reasons.every((reason) => reason.length <= 300)).toBe(true);
    expect(toCompanyFit({ org_id: "o1", level: "unclear" })?.reasons).toEqual(
      [],
    );
  });

  it("labels each level in plain words", () => {
    expect(fitLabel("strong")).toBe("Strong fit");
    expect(fitLabel("good")).toBe("Good fit");
    expect(fitLabel("weak")).toBe("Weak fit");
    expect(fitLabel("unclear")).toBe("Fit unclear");
  });

  it("filters the Outreach list by fit", () => {
    expect(parseFitFilter("strong")).toBe("strong");
    expect(parseFitFilter("none")).toBe("none");
    expect(parseFitFilter("best")).toBe("");
    expect(parseFitFilter(undefined)).toBe("");
    expect(FIT_FILTERS[0]).toEqual({ value: "", label: "Any fit" });
    const strong = { level: "strong" as const };
    expect(matchesFit(strong, "")).toBe(true);
    expect(matchesFit(null, "")).toBe(true);
    expect(matchesFit(strong, "strong")).toBe(true);
    expect(matchesFit(strong, "weak")).toBe(false);
    expect(matchesFit(null, "none")).toBe(true);
    expect(matchesFit(strong, "none")).toBe(false);
  });
});
