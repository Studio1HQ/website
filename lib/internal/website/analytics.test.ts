import { describe, expect, it } from "vitest";
import { ANALYTICS_EVENTS } from "@/lib/analytics";
import {
  RESULTS,
  addTo,
  areaOf,
  channelOf,
  isBookCallUrl,
  ranked,
  readWebsite,
  siteUrl,
  sitePath,
} from "./analytics";

describe("channelOf", () => {
  it("names the channels we post on", () => {
    expect(channelOf("t.co", "Organic Social")).toBe("X");
    expect(channelOf("t.co", "Referral")).toBe("X");
    expect(channelOf("x.com", "Referral")).toBe("X");
    expect(channelOf("linkedin.com", "Referral")).toBe("LinkedIn");
    expect(channelOf("lnkd.in", "Referral")).toBe("LinkedIn");
    expect(channelOf("in.linkedin.com", "Organic Social")).toBe("LinkedIn");
    expect(channelOf("(direct)", "Direct")).toBe("Direct");
  });

  it("tells searches and AI assistants apart", () => {
    expect(channelOf("google", "Organic Search")).toBe("Google");
    expect(channelOf("bing", "Organic Search")).toBe("Bing");
    expect(channelOf("duckduckgo", "Organic Search")).toBe("Other search");
    expect(channelOf("chatgpt.com", "AI Assistant")).toBe("AI assistants");
    expect(channelOf("perplexity.ai", "Referral")).toBe("AI assistants");
    expect(channelOf("gemini.google.com", "Referral")).toBe("AI assistants");
  });

  it("puts the rest in other buckets", () => {
    expect(channelOf("mranand.substack.com", "Referral")).toBe("Other sites");
    expect(channelOf("ig", "Organic Social")).toBe("Other social");
    expect(channelOf("foc_job_board", "Unassigned")).toBe("Other");
    expect(channelOf("google", "Paid Search")).toBe("Other");
    expect(channelOf("notlinkedin.com", "Referral")).toBe("Other sites");
  });
});

describe("sitePath and areaOf", () => {
  it("drops locale prefixes, trailing slashes and queries", () => {
    expect(sitePath("/fr/careers/devrel-engineer/")).toBe(
      "/careers/devrel-engineer",
    );
    expect(sitePath("/fr")).toBe("/");
    expect(sitePath("/?ref=x")).toBe("/");
    expect(sitePath("/french-toast")).toBe("/french-toast");
  });

  it("sorts pages into areas", () => {
    expect(areaOf("/")).toBe("Home");
    expect(areaOf("/zh")).toBe("Home");
    expect(areaOf("/technical-content-marketing")).toBe("Services");
    expect(areaOf("/compare/infrasity")).toBe("Services");
    expect(areaOf("/case-studies/insforge")).toBe("Case studies");
    expect(areaOf("/blog/page/2")).toBe("Blog");
    expect(areaOf("/careers")).toBe("Careers");
    expect(areaOf("/es/careers/growth-lead")).toBe("Careers");
    expect(areaOf("/community/campus")).toBe("Community");
    expect(areaOf("/hackathons")).toBe("Community");
    expect(areaOf("/team")).toBe("Company");
    expect(areaOf("/blogger")).toBe("Other");
    expect(areaOf("(not set)")).toBe("Other");
  });
});

describe("RESULTS", () => {
  it("lists every event the site sends, once", () => {
    expect(RESULTS.map((result) => result.event).sort()).toEqual(
      [...ANALYTICS_EVENTS].sort(),
    );
  });

  it("knows which pages a form is started on", () => {
    const started = (event: string, path: string) =>
      RESULTS.find((result) => result.event === event)?.started?.(path) ??
      false;
    expect(started("job_application", "/careers/devrel-engineer")).toBe(true);
    expect(started("job_application", "/community/campus")).toBe(false);
    expect(started("campus_application", "/community/campus")).toBe(true);
    expect(started("hackathon_registration", "/hackathons/builder-house")).toBe(
      true,
    );
  });
});

describe("isBookCallUrl", () => {
  it("matches our Cal.com page only", () => {
    expect(isBookCallUrl("https://cal.com/studio1/collab")).toBe(true);
    expect(isBookCallUrl("https://cal.com/studio1")).toBe(true);
    expect(isBookCallUrl("https://cal.com/studio10")).toBe(false);
    expect(isBookCallUrl("https://cal.com/someone")).toBe(false);
  });
});

describe("addTo and ranked", () => {
  it("adds up and sorts, dropping zeros", () => {
    const map: Partial<Record<string, number>> = {};
    addTo(map, "a", 2);
    addTo(map, "b", 5);
    addTo(map, "a", 4);
    addTo(map, "c", 0);
    expect(ranked(map)).toEqual([
      ["a", 6],
      ["b", 5],
    ]);
  });
});

describe("readWebsite", () => {
  const row = (dims: string[], metrics: number[]) => ({
    dimensionValues: dims.map((value) => ({ value })),
    metricValues: metrics.map((value) => ({ value: String(value) })),
  });
  const report = (...items: ReturnType<typeof row>[]) => ({ rows: items });

  const read = readWebsite([
    report(
      row(["current"], [100, 140, 70, 300, 6000]),
      row(["previous"], [80, 100, 50, 200, 4000]),
    ),
    report(row(["20261201"], [12]), row(["20261202"], [9])),
    report(
      row(["t.co", "Organic Social"], [50, 25, 1]),
      row(["x.com", "Referral"], [10, 5, 0]),
      row(["(direct)", "Direct"], [70, 30, 2]),
      row(["chatgpt.com", "AI Assistant"], [0, 0, 0]),
    ),
    report(
      row(["/careers/devrel-engineer"], [90, 60, 1800]),
      row(["/fr/careers/devrel-engineer/"], [10, 5, 100]),
      row(["/"], [80, 50, 1000]),
      row(["/blog/x"], [20, 10, 400]),
    ),
    report(
      row(["form_start", "/careers/devrel-engineer"], [30]),
      row(["form_start", "/community/campus"], [4]),
      row(["form_start", "/contact"], [9]),
      row(["job_application", "/careers/devrel-engineer"], [6]),
      row(["community_signup", "/community"], [2]),
    ),
    report(
      row(["(direct)", "Direct", "current"], [3]),
      row(["t.co", "Organic Social", "current"], [5]),
      row(["(direct)", "Direct", "previous"], [4]),
    ),
    report(row(["India"], [60]), row(["Nowhere"], [0])),
    report(row(["desktop"], [55]), row(["mobile"], [45])),
  ]);

  it("reads the totals of both stretches", () => {
    expect(read.totals).toEqual({
      visitors: 100,
      visits: 140,
      engagedVisits: 70,
      views: 300,
      engagement: 6000,
    });
    expect(read.previous.visitors).toBe(80);
    expect(read.daily).toEqual({ "2026-12-01": 12, "2026-12-02": 9 });
  });

  it("folds sources into channels, biggest first, without empty ones", () => {
    expect(read.channels).toEqual([
      { channel: "Direct", visits: 70, engaged: 30, results: 2 },
      { channel: "X", visits: 60, engaged: 30, results: 1 },
    ]);
  });

  it("folds locales into one page and pages into areas", () => {
    expect(read.pages[0]).toEqual({
      path: "/careers/devrel-engineer",
      views: 100,
      visitors: 65,
      engagement: 1900,
    });
    expect(read.areas.map((row) => [row.area, row.views, row.top])).toEqual([
      ["Careers", 100, "/careers/devrel-engineer"],
      ["Home", 80, "/"],
      ["Blog", 20, "/blog/x"],
    ]);
  });

  it("counts results, form starts on each form's pages, and Book a call from clicks", () => {
    const result = (event: string) =>
      read.results.find((row) => row.event === event);
    expect(result("book_call")).toMatchObject({ count: 8, started: null });
    expect(result("job_application")).toMatchObject({ count: 6, started: 30 });
    expect(result("campus_application")).toMatchObject({
      count: 0,
      started: 4,
    });
    expect(result("community_signup")).toMatchObject({
      count: 2,
      started: null,
    });
    expect(read.bookCallsBefore).toBe(4);
    expect(read.bookCallChannels).toEqual([
      { name: "X", count: 5 },
      { name: "Direct", count: 3 },
    ]);
  });

  it("keeps countries and devices with visitors", () => {
    expect(read.countries).toEqual([{ name: "India", count: 60 }]);
    expect(read.devices.map((row) => row.name)).toEqual(["desktop", "mobile"]);
  });

  it("copes with missing reports", () => {
    const empty = readWebsite([]);
    expect(empty.totals.visitors).toBe(0);
    expect(empty.channels).toEqual([]);
    expect(empty.results.every((row) => row.count === 0)).toBe(true);
  });
});

describe("siteUrl", () => {
  it("links our own pages", () => {
    expect(siteUrl("/")).toBe("https://www.studio1hq.com/");
    expect(siteUrl("/careers/devrel-engineer")).toBe(
      "https://www.studio1hq.com/careers/devrel-engineer",
    );
  });

  it("never links off the site", () => {
    expect(siteUrl("@evil.com/x")).toBeNull();
    expect(siteUrl("//evil.com/x")).toBeNull();
    expect(siteUrl("/\\evil.com/x")).toBeNull();
    expect(siteUrl("https://evil.com/")).toBeNull();
    expect(siteUrl("javascript:alert(1)")).toBeNull();
    expect(siteUrl("(not set)")).toBeNull();
    expect(siteUrl("")).toBeNull();
  });
});
