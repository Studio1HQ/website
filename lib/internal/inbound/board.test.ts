import { describe, expect, it } from "vitest";
import {
  ageLabel,
  filterCards,
  inBoardOrder,
  lastFailure,
  parseSource,
  whoHasTheBall,
} from "@/lib/internal/inbound/board";
import type { LeadCard } from "@/lib/internal/inbound/schema";

const card = (
  id: string,
  over: Partial<LeadCard> & { source?: string; created_at?: string } = {},
): LeadCard =>
  ({
    org: {
      id,
      name: id,
      source: over.source ?? "inbound_call",
      created_at: over.created_at ?? "2026-11-01T00:00:00Z",
    },
    column: over.column ?? "new",
    primaryContact: null,
    latest: over.latest ?? null,
  }) as unknown as LeadCard;

const failed = (at: string): LeadCard["latest"] => ({
  kind: "lead_created",
  status: "failed",
  created_at: at,
  error: "boom",
  waiting: 0,
});

describe("the board helpers", () => {
  it("only knows two sources", () => {
    expect(parseSource("call")).toBe("call");
    expect(parseSource("mail")).toBe("mail");
    expect(parseSource("x")).toBe("");
    expect(parseSource(undefined)).toBe("");
  });

  it("filters by source and hides Lost unless asked", () => {
    const cards = [
      card("a"),
      card("b", { source: "inbound_email" }),
      card("c", { column: "lost" }),
    ];
    expect(filterCards(cards, "", false).map((c) => c.org.id)).toEqual([
      "a",
      "b",
    ]);
    expect(filterCards(cards, "mail", true).map((c) => c.org.id)).toEqual([
      "b",
    ]);
    expect(filterCards(cards, "call", true).map((c) => c.org.id)).toEqual([
      "a",
      "c",
    ]);
  });

  it("says how long ago", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    expect(ageLabel("2026-11-27T01:00:00Z", now)).toBe("Today");
    expect(ageLabel("2026-11-26T01:00:00Z", now)).toBe("Yesterday");
    expect(ageLabel("2026-11-20T00:00:00Z", now)).toBe("7 days ago");
    expect(ageLabel("2026-11-01T00:00:00Z", now)).toBe("3 weeks ago");
    expect(ageLabel("2026-05-01T00:00:00Z", now)).toBe("7 months ago");
    expect(ageLabel("nope", now)).toBe("");
  });

  it("finds the newest failure", () => {
    const cards = [
      card("a", { latest: failed("2026-11-20T00:00:00Z") }),
      card("b", { latest: failed("2026-11-25T00:00:00Z") }),
      card("c"),
    ];
    expect(lastFailure(cards)?.org.id).toBe("b");
    expect(lastFailure([card("c")])).toBeNull();
  });

  it("orders leads by board column, then newest first, then by name", () => {
    const cards = [
      card("won-old", { column: "won", created_at: "2026-10-01T00:00:00Z" }),
      card("new-old", { created_at: "2026-11-01T00:00:00Z" }),
      card("lost", { column: "lost", created_at: "2026-11-27T00:00:00Z" }),
      card("proposal", { column: "proposal" }),
      card("new-b", { created_at: "2026-11-20T00:00:00Z" }),
      card("new-a", { created_at: "2026-11-20T00:00:00Z" }),
      card("brief", { column: "brief_ready" }),
      card("call", { column: "call_done" }),
      card("won-new", { column: "won", created_at: "2026-11-25T00:00:00Z" }),
    ];
    expect(inBoardOrder(cards).map((c) => c.org.id)).toEqual([
      "new-a",
      "new-b",
      "new-old",
      "brief",
      "call",
      "proposal",
      "won-new",
      "won-old",
      "lost",
    ]);
    // A copy: the list it was given stays as it was.
    expect(cards[0].org.id).toBe("won-old");
  });

  it("puts a lead with an unreadable date last in its column", () => {
    const cards = [
      card("odd", { created_at: "not a date" }),
      card("dated", { created_at: "2026-11-20T00:00:00Z" }),
    ];
    expect(inBoardOrder(cards).map((c) => c.org.id)).toEqual(["dated", "odd"]);
  });

  describe("who has the ball", () => {
    const latest = (
      status: NonNullable<LeadCard["latest"]>["status"],
      over: Partial<NonNullable<LeadCard["latest"]>> = {},
    ): LeadCard["latest"] => ({
      kind: "lead_created",
      status,
      created_at: "2026-11-27T00:00:00Z",
      error: "",
      waiting: 0,
      ...over,
    });

    it("is nobody's before the agent has done anything", () => {
      expect(whoHasTheBall(null, "lead")).toEqual({
        tone: "quiet",
        text: "Not started",
        detail: "",
      });
      expect(whoHasTheBall(null, "call_booked").text).toBe("Call booked");
    });

    it("is the agent's while it is queued or working", () => {
      expect(whoHasTheBall(latest("queued"), "lead")).toMatchObject({
        tone: "queued",
        text: "Waiting for the agent",
      });
      expect(whoHasTheBall(latest("running"), "lead")).toMatchObject({
        tone: "working",
        text: "Agent is working",
      });
    });

    it("is yours when the agent waits on a person", () => {
      expect(
        whoHasTheBall(latest("done", { waiting: 2 }), "call_booked"),
      ).toEqual({
        tone: "you",
        text: "Waiting on you",
        detail: "The agent needs 2 things from you",
      });
      expect(whoHasTheBall(latest("done", { waiting: 1 }), "lead").detail).toBe(
        "The agent needs one thing from you",
      );
    });

    it("says it failed, with the whole reason kept for a hover", () => {
      const reason = `daily cap reached for this lead ${"x".repeat(120)}`;
      const ball = whoHasTheBall(
        latest("failed", { error: `  ${reason}\n` }),
        "lead",
      );
      expect(ball.tone).toBe("failed");
      expect(ball.text).toBe("Failed");
      expect(ball.detail).toBe(reason);
      expect(whoHasTheBall(latest("failed"), "lead").detail).toBe("");
    });

    it("says a limit's refusal as a plain sentence", () => {
      expect(
        whoHasTheBall(
          latest("failed", { error: "spend cap reached for this month" }),
          "lead",
        ).detail,
      ).toBe(
        "The agent has reached this month's spending limit. A founder can raise the limit on the Settings page.",
      );
    });

    it("is quiet when a step is done and nothing waits", () => {
      expect(whoHasTheBall(latest("done"), "lead")).toEqual({
        tone: "quiet",
        text: "Brief ready",
        detail: "",
      });
      expect(whoHasTheBall(latest("done", { kind: "won" }), "won").text).toBe(
        "Marked won",
      );
      expect(whoHasTheBall(latest("cancelled"), "lead").tone).toBe("quiet");
    });
  });
});
