import { describe, expect, it } from "vitest";
import {
  FEATURED_PROGRAM_IDS,
  withUtm,
  featuredPrograms,
  CREDIT_CATEGORIES,
  CREDITS,
  EMPTY_FILTERS,
  categoryPageSlugs,
  creditsDescription,
  creditsTitle,
  filterPrograms,
  formatUsd,
  liveSeasonalOffers,
  programFacets,
  searchMatcher,
  sortPrograms,
  type CreditProgram,
} from "./startup-credits";

const program = (overrides: Partial<CreditProgram>): CreditProgram => ({
  id: "x",
  company: "Acme",
  program: "Acme for Startups",
  url: "https://acme.dev/startups",
  domain: "acme.dev",
  category: "cloud-hosting",
  useCases: ["hosting"],
  valueUsd: 10_000,
  valueText: "Up to $10K in credits",
  audience: ["startup"],
  needsPartner: false,
  eligibility: "",
  howToApply: "",
  updatedAt: "2026-12-01",
  ...overrides,
});

describe("the credits data", () => {
  const categories = new Set<string>(CREDIT_CATEGORIES.map((c) => c.slug));

  it("keeps every program well formed", () => {
    const ids = CREDITS.programs.map((p) => p.id);
    expect(new Set(ids).size, "an id repeats").toBe(ids.length);
    for (const p of CREDITS.programs) {
      expect(p.url, `${p.id} url`).toMatch(/^https:\/\//);
      expect(categories.has(p.category), `${p.id} category`).toBe(true);
      expect(p.updatedAt, `${p.id} date`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.updatedAt <= CREDITS.updatedAt, `${p.id} updated later`).toBe(true);
      expect(p.domain, `${p.id} domain`).not.toMatch(/^www\.|\//);
      expect(p.program.trim(), `${p.id} name`).not.toBe("");
    }
  });

  it("lists each company's program once", () => {
    const keys = CREDITS.programs.map(
      (p) => `${p.company.toLowerCase()}|${p.program.toLowerCase()}`,
    );
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("keeps titles and descriptions inside the search limits", () => {
    expect(`${creditsTitle()} | Studio1`.length).toBeLessThanOrEqual(60);
    for (const slug of [undefined, ...categoryPageSlugs(CREDITS.programs)]) {
      const description = creditsDescription(slug);
      expect(description.length, slug).toBeGreaterThanOrEqual(110);
      expect(description.length, slug).toBeLessThanOrEqual(160);
    }
  });
});

describe("filterPrograms", () => {
  const programs = [
    program({ id: "a", company: "OpenAI", useCases: ["llm api"], category: "ai-models" }),
    program({ id: "b", company: "Neon", useCases: ["database", "postgres"], category: "database-storage", needsPartner: true, valueUsd: 100_000 }),
    program({ id: "c", company: "Resend", useCases: ["email"], category: "email-messaging", audience: ["open-source"], updatedAt: "2026-06-01", valueUsd: null }),
  ];
  const today = new Date("2026-12-12T00:00:00Z");

  it("matches search terms at the start of words", () => {
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, query: "post" }, today).map((p) => p.id)).toEqual(["b"]);
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, query: "ostgres" }, today)).toEqual([]);
  });

  it("combines use case, audience, value, self-serve and date filters", () => {
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, useCase: "email" }, today).map((p) => p.id)).toEqual(["c"]);
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, audience: "open-source" }, today).map((p) => p.id)).toEqual(["c"]);
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, minValue: 50_000 }, today).map((p) => p.id)).toEqual(["b"]);
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, selfServe: true }, today).map((p) => p.id)).toEqual(["a", "c"]);
    expect(filterPrograms(programs, { ...EMPTY_FILTERS, updatedWithinDays: 30 }, today).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("sorts by value with unknown amounts last", () => {
    expect(sortPrograms(programs, "value").map((p) => p.id)).toEqual(["b", "a", "c"]);
    expect(sortPrograms(programs, "updated").at(-1)?.id).toBe("c");
  });

  it("counts categories and use cases", () => {
    const facets = programFacets(programs);
    expect(facets.categories.get("ai-models")).toBe(1);
    expect(facets.useCases.get("postgres")).toBe(1);
  });
});

describe("helpers", () => {
  it("returns no matcher for an empty search", () => {
    expect(searchMatcher("  ")).toBeNull();
  });

  it("formats dollar amounts", () => {
    expect(formatUsd(350_000)).toBe("$350K");
    expect(formatUsd(1_000_000)).toBe("$1M");
    expect(formatUsd(2_500_000)).toBe("$2.5M");
    expect(formatUsd(500)).toBe("$500");
  });
});

describe("liveSeasonalOffers", () => {
  const offer = (endsAt: string | null) => ({ ...program({ id: endsAt ?? "open" }), endsAt });
  it("keeps offers through their end date and drops them after", () => {
    const offers = [offer("2026-12-31"), offer("2026-12-01"), offer(null)];
    const ids = liveSeasonalOffers(offers, new Date("2026-12-31T12:00:00Z")).map((o) => o.id);
    expect(ids).toEqual(["2026-12-31", "open"]);
  });

  it("keeps every featured program in the data", () => {
    expect(featuredPrograms()).toHaveLength(FEATURED_PROGRAM_IDS.length);
  });
});

describe("withUtm", () => {
  it("tags plain links with Studio1 as the source", () => {
    expect(withUtm("https://example.com/startups")).toBe(
      "https://example.com/startups?utm_source=studio1hq.com&utm_medium=referral&utm_campaign=startup_credits",
    );
  });

  it("keeps existing query strings and fragments", () => {
    expect(withUtm("https://example.com/p?ref=a#apply")).toBe(
      "https://example.com/p?ref=a&utm_source=studio1hq.com&utm_medium=referral&utm_campaign=startup_credits#apply",
    );
  });

  it("leaves tagged, non-http and broken links alone", () => {
    expect(withUtm("https://example.com/?utm_source=x")).toBe("https://example.com/?utm_source=x");
    expect(withUtm("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(withUtm("not a url")).toBe("not a url");
  });
});
