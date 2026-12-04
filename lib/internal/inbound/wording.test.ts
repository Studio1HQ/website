import { describe, expect, it } from "vitest";
import {
  eventKindLabel,
  failureText,
  fileKindLabel,
  fileSize,
  fitOf,
  httpUrl,
  providerLabel,
  queuedBy,
  shortError,
  statusLine,
  usdCapLabel,
  usdLabel,
} from "@/lib/internal/inbound/wording";
import { slidesUrl, toAgentFile } from "@/lib/internal/inbound/schema";

const latest = (
  over: Partial<NonNullable<Parameters<typeof statusLine>[0]>>,
) => ({
  kind: "lead_created" as const,
  status: "done" as const,
  created_at: "2026-11-27T10:00:00Z",
  error: "",
  waiting: 0,
  ...over,
});

describe("the status line on a card", () => {
  it("says the agent is working or waiting", () => {
    expect(statusLine(latest({ status: "running" }), "lead")).toBe(
      "Agent is working",
    );
    expect(statusLine(latest({ status: "queued" }), "lead")).toBe(
      "Waiting for the agent",
    );
  });
  it("says brief ready, or waiting on you when the agent asked something", () => {
    expect(statusLine(latest({}), "lead")).toBe("Brief ready");
    expect(statusLine(latest({ waiting: 2 }), "lead")).toBe("Waiting on you");
  });
  it("shows a short error for a failed event", () => {
    expect(
      statusLine(latest({ status: "failed", error: "Timed out" }), "lead"),
    ).toBe("Failed: Timed out");
    expect(statusLine(latest({ status: "failed" }), "lead")).toBe("Failed");
    expect(shortError("x".repeat(200)).length).toBe(80);
  });
  it("has a line for a lead with no events", () => {
    expect(statusLine(null, "call_booked")).toBe("Call booked");
    expect(statusLine(null, "lead")).toBe("Not started");
  });
});

describe("small wording helpers", () => {
  it("names who queued an event", () => {
    expect(queuedBy("webhook:cal")).toBe("Cal.com booking");
    expect(queuedBy("sorter")).toBe("Mail sorter");
    expect(queuedBy("arindam@studio1hq.com")).toBe("Arindam");
  });
  it("formats sizes", () => {
    expect(fileSize(0)).toBe("0 KB");
    expect(fileSize(2048)).toBe("2 KB");
    expect(fileSize(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });
  it("only links http and https", () => {
    expect(httpUrl("https://a.example/x")).toBe("https://a.example/x");
    expect(httpUrl("javascript:alert(1)")).toBeNull();
    expect(httpUrl("ftp://a.example")).toBeNull();
    expect(httpUrl(null)).toBeNull();
  });
});

describe("the fit label", () => {
  it("reads the level and the reasons from the first line", () => {
    expect(fitOf("Fit: Strong - builds dev tools\nMore text")).toEqual({
      level: "strong",
      reasons: "builds dev tools",
    });
    expect(fitOf("Fit: Weak")).toEqual({ level: "weak", reasons: "" });
    expect(fitOf("Fit: Good - a - b")).toEqual({
      level: "good",
      reasons: "a - b",
    });
    expect(fitOf("Fit: Unclear\r\nrest")).toEqual({
      level: "unclear",
      reasons: "",
    });
  });

  it("is null for anything else", () => {
    expect(fitOf("")).toBeNull();
    expect(fitOf("They build tools")).toBeNull();
    expect(fitOf("Fit: strong")).toBeNull();
    expect(fitOf("Fit: Great")).toBeNull();
    expect(fitOf("Fit: Strongish")).toBeNull();
    expect(fitOf("Intro line\nFit: Strong")).toBeNull();
  });
});

describe("a file's link to its editable copy", () => {
  const link = "https://docs.google.com/presentation/d/1AbC_dEf-123456/edit";

  it("keeps a Google Slides deck link", () => {
    expect(slidesUrl(link)).toBe(link);
    expect(toAgentFile({ open_url: link }).open_url).toBe(link);
  });

  it("drops anything else, and a row without the column", () => {
    for (const value of [
      "https://docs.google.com/forms/d/e/1AbC_dEf-123456/viewform",
      "https://docs.google.com/document/d/1AbC_dEf-123456/edit",
      "https://docs.google.com/presentation/d/1AbC_dEf-123456/pub",
      "https://docs.google.com/presentation/d/1AbC_dEf-123456/edit?usp=sharing",
      "https://docs.google.com/presentation/d/1AbC_dEf-123456/edit#slide=id.p",
      "https://docs.google.com/presentation/d/../../forms/d/x/edit",
      "https://docs.google.com/url?q=https://evil.example",
      "http://docs.google.com/presentation/d/1AbC_dEf-123456/edit",
      "https://docs.google.com.evil.example/presentation/d/1AbC_dEf-123456/edit",
      "https://user:pass@docs.google.com/presentation/d/1AbC_dEf-123456/edit",
      "https://docs.google.com:8443/presentation/d/1AbC_dEf-123456/edit",
      `${link}\nhttps://evil.example`,
      "javascript:alert(1)",
      "",
      null,
      undefined,
      42,
    ])
      expect(slidesUrl(value)).toBeNull();
    expect(toAgentFile({}).open_url).toBeNull();
  });
});

describe("words for follow-ups, lookups and limits", () => {
  it("names the two new kinds, the proposal file and the daily job", () => {
    expect(eventKindLabel("follow_up_due")).toBe("Follow-up was due");
    expect(eventKindLabel("refresh_profile")).toBe(
      "Looked the company up again",
    );
    expect(fileKindLabel("proposal")).toBe("Proposal");
    expect(queuedBy("cron:follow-up")).toBe("The follow-up date");
  });

  it("turns the worker's limit refusals into plain sentences", () => {
    expect(failureText("daily cap reached for this lead")).toBe(
      "This lead has reached its limit of runs for today. Try again tomorrow.",
    );
    for (const error of [
      "spend cap reached for this lead",
      "spend cap reached for this month",
    ]) {
      expect(failureText(error)).toMatch(
        /^[A-Z].*spending limit\. A founder can raise the limit on the Settings page\.$/,
      );
    }
    // Case, spacing and a closing full stop don't matter; anything else is kept as written.
    expect(failureText("  Spend cap reached for this month. ")).toBe(
      failureText("spend cap reached for this month"),
    );
    expect(failureText("the sandbox timed out")).toBe("the sandbox timed out");
    expect(failureText("")).toBe("");
  });

  it("shows the plain sentence on a card too", () => {
    expect(
      statusLine(
        latest({ status: "failed", error: "daily cap reached for this lead" }),
        "lead",
      ),
    ).toBe(
      "Failed: This lead has reached its limit of runs for today. Try again tomorrow.",
    );
  });

  it("writes dollars plainly, and never a run as free", () => {
    expect(usdLabel(1.2)).toBe("$1.20");
    expect(usdLabel(1204.5)).toBe("$1,204.50");
    expect(usdLabel(0.004)).toBe("under $0.01");
    expect(usdLabel(0)).toBe("$0.00");
    expect(usdCapLabel(200)).toBe("$200");
    expect(usdCapLabel(12.5)).toBe("$12.50");
  });

  it("names search providers as people write them", () => {
    expect(providerLabel("brightdata")).toBe("Bright Data");
    expect(providerLabel("github")).toBe("GitHub");
    expect(providerLabel("newone")).toBe("newone");
    expect(providerLabel(" ")).toBe("Unknown");
  });
});

describe("words for the GTM layer", () => {
  it("names the prospect kinds, the one-pager and the daily signal check", () => {
    expect(eventKindLabel("prospect_kit")).toBe("Prospect kit");
    expect(eventKindLabel("signal_check")).toBe("Checked for signals");
    expect(fileKindLabel("one_pager")).toBe("One-pager");
    expect(queuedBy("cron:signals")).toBe("The daily signal check");
    expect(toAgentFile({ kind: "one_pager" }).kind).toBe("one_pager");
  });

  it("turns the worker's signal check refusals into plain sentences", () => {
    for (const error of [
      "this company was already checked 2 times today",
      "this company is not on the watch list",
      "this event is not for this kind of company",
    ]) {
      const text = failureText(error);
      expect(text).toMatch(/^[A-Z].*\.$/);
      expect(text).not.toBe(error);
      expect(text).not.toMatch(/[–—→]/);
    }
  });

  it("shows the worker's fit before the old why_fit line, and none without either", async () => {
    const { fitToShow } = await import("@/lib/internal/inbound/wording");
    expect(
      fitToShow(
        {
          level: "good",
          reasons: ["Raised a seed.", " No DevRel yet "],
          checked_at: "",
        },
        "Fit: Weak - old",
      ),
    ).toEqual({
      level: "good",
      label: "Good fit",
      reasons: "Raised a seed. No DevRel yet",
    });
    expect(fitToShow(null, "Fit: Weak - old reasons")).toEqual({
      level: "weak",
      label: "Weak fit",
      reasons: "old reasons",
    });
    expect(fitToShow(undefined, "Just notes")).toBeNull();
  });
});
