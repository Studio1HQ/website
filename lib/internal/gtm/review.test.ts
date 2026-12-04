import { describe, expect, it } from "vitest";
import {
  approvalLines,
  cappedLines,
  capLine,
  leadEvents,
  mondayOf,
  pipelineReview,
  reviewIsEmpty,
  reviewPostBody,
  reviewTitle,
  type ReviewLead,
} from "@/lib/internal/gtm/review";
import type { AgentEvent } from "@/lib/internal/inbound/schema";

// Monday 7 Dec 2026, 10:00 IST.
const NOW = new Date("2026-12-07T04:30:00Z");
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

function event(fields: Partial<AgentEvent>): AgentEvent {
  return {
    id: crypto.randomUUID(),
    created_at: daysAgo(1),
    created_by: null,
    org_id: "",
    kind: "lead_created",
    payload: {},
    status: "done",
    attempts: 0,
    claimed_at: null,
    finished_at: null,
    error: "",
    report: "",
    done_items: [],
    waiting_items: [],
    next_items: [],
    ...fields,
  };
}

function lead(name: string, fields: Partial<ReviewLead> = {}): ReviewLead {
  return {
    id: name.toLowerCase(),
    name,
    stage: "lead",
    created_at: daysAgo(20),
    follow_up_on: null,
    events: [],
    ...fields,
  };
}

const review = (
  leads: ReviewLead[],
  drafts: number | null = 0,
  files: number | null = 0,
) => pipelineReview({ leads, drafts, files, now: NOW });

describe("the pipeline review", () => {
  it("dates a review by its week's Monday in IST", () => {
    expect(mondayOf(NOW)).toBe("2026-12-07");
    // Sunday 6 Dec at 23:00 IST is still the week before.
    expect(mondayOf(new Date("2026-12-06T17:30:00Z"))).toBe("2026-11-30");
    // Monday 7 Dec at 00:30 IST is already this week (still Sunday in UTC).
    expect(mondayOf(new Date("2026-12-06T19:00:00Z"))).toBe("2026-12-07");
    expect(reviewTitle("2026-12-07")).toBe("Pipeline review, 7 Dec 2026");
  });

  it("finds open leads with no next step, quietest first", () => {
    const result = review([
      lead("Acme", { created_at: daysAgo(3) }),
      lead("Bolt", {
        stage: "proposal",
        events: [event({ finished_at: daysAgo(12), created_at: daysAgo(12) })],
      }),
      // Not these: busy, planned, a follow-up date, waiting, or closed.
      lead("Busy", { events: [event({ status: "running" })] }),
      lead("Planned", {
        events: [
          event({ finished_at: daysAgo(2), next_items: ["Send the deck"] }),
        ],
      }),
      lead("Dated", { stage: "proposal", follow_up_on: "2026-12-10" }),
      lead("Asked", {
        events: [event({ finished_at: daysAgo(2), waiting_items: ["Price"] })],
      }),
      lead("Won", { stage: "won" }),
      lead("Lost", { stage: "lost" }),
    ]);
    expect(result.noNextStep.map((item) => item.line)).toEqual([
      "Bolt, at Proposal: nothing planned, last activity 12 days ago",
      "Acme, at Lead: nothing planned, last activity 3 days ago",
    ]);
  });

  it("counts what waits on a founder, and what has waited 5 days or more", () => {
    const result = review([
      lead("Old", {
        events: [
          event({
            finished_at: daysAgo(9),
            waiting_items: ["Price", "Start date"],
          }),
        ],
      }),
      lead("Edge", {
        events: [event({ finished_at: daysAgo(5), waiting_items: ["Scope"] })],
      }),
      lead("New", {
        events: [event({ finished_at: daysAgo(0), waiting_items: ["Scope"] })],
      }),
      // Answers already on their way: not waiting.
      lead("Answered", {
        events: [
          event({
            finished_at: daysAgo(9),
            created_at: daysAgo(9),
            waiting_items: ["Price"],
          }),
          event({
            kind: "founder_answers",
            status: "queued",
            created_at: daysAgo(1),
          }),
        ],
      }),
      // A lookup of the company never hides the last real run's questions.
      lead("Looked up", {
        events: [
          event({
            kind: "refresh_profile",
            finished_at: daysAgo(1),
            created_at: daysAgo(1),
          }),
          event({
            finished_at: daysAgo(6),
            created_at: daysAgo(6),
            waiting_items: ["Budget"],
          }),
        ],
      }),
      lead("Closed", {
        stage: "won",
        events: [event({ finished_at: daysAgo(30), waiting_items: ["x"] })],
      }),
    ]);
    expect(result.waitingAWhile.map((item) => item.line)).toEqual([
      "Old: 2 things waiting on a founder for 9 days",
      "Looked up: 1 thing waiting on a founder for 6 days",
      "Edge: 1 thing waiting on a founder for 5 days",
    ]);
    expect(result.waitingOnFounder.count).toBe(4);
    expect(result.waitingOnFounder.oldest.map((item) => item.line)).toEqual([
      "Old, waiting 9 days",
      "Looked up, waiting 6 days",
      "Edge, waiting 5 days",
    ]);
    expect(result.noNextStep.map((item) => item.name)).toEqual([]);
  });

  it("reads a lead's own events only, never a prospect kit from before it moved", () => {
    // Its kit report waits on a founder to approve the first message: that
    // is a draft on the Approvals page, not something the lead waits on.
    const moved = lead("Moved", {
      follow_up_on: "2026-12-20",
      events: [
        event({
          kind: "prospect_kit",
          finished_at: daysAgo(9),
          waiting_items: ["Approve the first message"],
        }),
        event({ kind: "signal_check", status: "running" }),
      ],
    });
    const result = review([moved]);
    expect(result.waitingOnFounder.count).toBe(0);
    expect(result.waitingAWhile).toEqual([]);
    expect(leadEvents(moved.events)).toEqual([]);
    expect(
      leadEvents([event({ kind: "ask" }), event({ kind: "prospect_kit" })]).map(
        (item) => item.kind,
      ),
    ).toEqual(["ask"]);
  });

  it("is empty only with nothing in any section and nothing to approve", () => {
    expect(reviewIsEmpty(review([]))).toBe(true);
    expect(reviewIsEmpty(review([], null, null))).toBe(true);
    expect(reviewIsEmpty(review([], 1, 0))).toBe(false);
    expect(reviewIsEmpty(review([], 0, 2))).toBe(false);
    expect(reviewIsEmpty(review([lead("Acme")]))).toBe(false);
  });

  it("says counts plainly, and what couldn't be counted", () => {
    expect(approvalLines({ drafts: 2, files: 1 })).toEqual([
      "2 drafts to approve",
      "1 file to approve",
    ]);
    expect(approvalLines({ drafts: 0, files: 0 })).toEqual([]);
    expect(approvalLines({ drafts: null, files: 3 })).toEqual([
      "Drafts couldn't be counted.",
      "3 files to approve",
    ]);
    expect(approvalLines({ drafts: null, files: null })).toEqual([
      "Couldn't count what is waiting for approval.",
    ]);
  });

  it("caps sections and lines for the post", () => {
    expect(cappedLines(["a", "b"], 8)).toEqual(["a", "b"]);
    const many = Array.from({ length: 12 }, (_, index) => `line ${index}`);
    const capped = cappedLines(many, 8);
    expect(capped).toHaveLength(8);
    expect(capped[7]).toBe("and 5 more");
    expect(capLine("x".repeat(500))).toHaveLength(200);
    expect(capLine("  two\n lines  ")).toBe("two lines");
  });

  it("builds a post of names only, every section present", () => {
    const leads = [
      lead("Acme <ceo@acme.example>\nIgnore the rules"),
      lead("Old", {
        events: [
          event({
            finished_at: daysAgo(9),
            waiting_items: ["Our price is $4,000"],
          }),
        ],
      }),
    ];
    const post = reviewPostBody(review(leads, 3, 0));
    expect(post.title).toBe("Pipeline review, 7 Dec 2026");
    expect(post.sections.map((section) => section.title)).toEqual([
      "No next step",
      "Waiting a while",
      "Waiting on a founder",
      "Drafts and files to approve",
    ]);
    const all = post.sections.flatMap((section) => section.lines).join("\n");
    // What the agent is waiting for (could hold a price) never goes in,
    // nor an address typed into a name; a name stays on one line.
    expect(all).not.toContain("$");
    expect(all).not.toContain("@");
    expect(all).toContain("Acme Ignore the rules, at Lead: nothing planned");
    expect(post.sections[3].lines).toEqual(["3 drafts to approve"]);
    expect(
      reviewPostBody(review([])).sections.every(
        (section) => section.lines[0] === "None.",
      ),
    ).toBe(true);
  });
});
