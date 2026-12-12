import { describe, expect, it } from "vitest";
import {
  REFERRAL_CAMPAIGNS,
  cleanCode,
  countsFromGa,
  referralLink,
  signupsFromSheet,
  suggestCode,
} from "@/lib/internal/community/referrals";

describe("cleanCode", () => {
  it("trims and lowercases", () => {
    expect(cleanCode("  React-Kolkata ")).toBe("react-kolkata");
  });
  it("refuses what the site wouldn't take", () => {
    expect(cleanCode("a")).toBeNull();
    expect(cleanCode("has space")).toBeNull();
    expect(cleanCode("under_score")).toBeNull();
    expect(cleanCode("x".repeat(41))).toBeNull();
    expect(cleanCode(null)).toBeNull();
    expect(cleanCode("x".repeat(40))).toBe("x".repeat(40));
  });
});

describe("suggestCode", () => {
  it("joins words with hyphens", () => {
    expect(suggestCode("React Kolkata")).toBe("react-kolkata");
    expect(suggestCode("  GDG   Cloud -- Delhi! ")).toBe("gdg-cloud-delhi");
  });
  it("cuts to 40 without a trailing hyphen", () => {
    const code = suggestCode(`${"a".repeat(39)} bbb`);
    expect(code).toBe("a".repeat(39));
    expect(suggestCode("x".repeat(60))).toHaveLength(40);
  });
  it("is empty when too short", () => {
    expect(suggestCode("A")).toBe("");
    expect(suggestCode("!!!")).toBe("");
    expect(suggestCode("")).toBe("");
  });
});

describe("referralLink", () => {
  it("adds the code to the campaign's site", () => {
    expect(referralLink(REFERRAL_CAMPAIGNS[0], "react-kolkata")).toBe(
      "https://www.buildathon.studio1hq.com/?ref=react-kolkata",
    );
  });
});

describe("signupsFromSheet", () => {
  it("reads partners, no-code and total", () => {
    const result = signupsFromSheet([
      ["Partner", "Sign-ups"],
      [" React-Kolkata ", "12"],
      ["gdg-delhi", "3"],
      ["No partner code", "40"],
      ["Total registrations", "55"],
    ]);
    expect(result.counts.get("react-kolkata")).toBe(12);
    expect(result.counts.get("gdg-delhi")).toBe(3);
    expect(result.counts.size).toBe(2);
    expect(result.noCode).toBe(40);
    expect(result.total).toBe(55);
  });
  it("skips the empty-state row", () => {
    const result = signupsFromSheet([
      ["Partner", "Sign-ups"],
      ["(no partner sign-ups yet)", "0"],
      ["No partner code", "7"],
      ["Total registrations", "7"],
    ]);
    expect(result.counts.size).toBe(0);
    expect(result.noCode).toBe(7);
    expect(result.total).toBe(7);
  });
  it("copes with an empty or ragged sheet", () => {
    expect(signupsFromSheet([])).toEqual({
      counts: new Map(),
      noCode: 0,
      total: 0,
    });
    expect(signupsFromSheet([["abc"], [], ["xyz", "n/a"]]).counts.get("abc")).toBe(0);
  });
});

describe("countsFromGa", () => {
  const report = {
    rows: [
      {
        dimensionValues: [{ value: "React-Kolkata" }],
        metricValues: [{ value: "30" }, { value: "21" }],
      },
      {
        dimensionValues: [{ value: "gdg-delhi" }],
        metricValues: [{ value: "4" }, { value: "4" }],
      },
      { dimensionValues: [{ value: "" }], metricValues: [{ value: "9" }] },
    ],
  };
  it("counts per lowercase source", () => {
    const counts = countsFromGa(report);
    expect(counts.get("react-kolkata")).toBe(30);
    expect(counts.size).toBe(2);
  });
  it("reads another metric", () => {
    expect(countsFromGa(report, 1).get("react-kolkata")).toBe(21);
  });
  it("is empty without rows", () => {
    expect(countsFromGa(undefined).size).toBe(0);
  });
});
