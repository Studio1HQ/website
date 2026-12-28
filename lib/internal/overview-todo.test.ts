import { describe, expect, it } from "vitest";
import {
  closeOutTodo,
  formTodo,
  inParts,
  moneyRequestTodo,
  type Attention,
} from "@/lib/internal/overview-todo";
import { PIPELINES } from "@/lib/internal/sections";

const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

describe("Needs you", () => {
  it("calls every form by its own name", () => {
    const say = (key: (typeof PIPELINES)[number], awaiting = 2) =>
      formTodo({ key, path: "/x", awaiting, overdue: 0 })?.what ?? null;
    expect(say("jobs")).toBe("2 job applications");
    expect(say("campus", 1)).toBe("1 campus application");
    expect(say("hackathons")).toBe("2 hackathon sign-ups");
    expect(say("partners")).toBe("2 hackathon partner applications");
    expect(say("cohort")).toBe("2 cohort applications");
    // The waitlist has nothing to review.
    expect(say("waitlist", 50)).toBeNull();
  });

  it("says how many have waited too long, and nothing when there's nothing", () => {
    expect(
      formTodo({ key: "jobs", path: "/jobs", awaiting: 88, overdue: 82 }),
    ).toMatchObject({
      note: "82 waiting over 5 days",
      urgent: true,
      href: "/jobs?status=new",
    });
    expect(
      formTodo({ key: "jobs", path: "/jobs", awaiting: 3, overdue: 3 })?.note,
    ).toBe("waiting over 5 days");
    expect(
      formTodo({ key: "jobs", path: "/jobs", awaiting: 0, overdue: 0 }),
    ).toBeNull();
  });

  it("brings money requests forward", () => {
    expect(moneyRequestTodo([], rupees)).toBeNull();
    expect(
      moneyRequestTodo(
        [{ amount: 16000, purpose: "the Buildathon", kind: "advance" }],
        rupees,
      ),
    ).toMatchObject({
      what: "₹16,000 upfront",
      note: "asked for the Buildathon",
      act: "Pay or decline",
    });
    expect(
      moneyRequestTodo(
        [
          { amount: 16000, purpose: "a", kind: "advance" },
          { amount: 4000, purpose: "b", kind: "repayment" },
        ],
        rupees,
      ),
    ).toMatchObject({ what: "2 money requests", note: "₹20,000 in all" });
  });

  it("opens the one event that needs closing, or the list", () => {
    expect(
      closeOutTodo([{ id: "e1", name: "Studio1 Buildathon" }]),
    ).toMatchObject({
      what: "Studio1 Buildathon",
      href: "/community/events/e1",
    });
    expect(
      closeOutTodo([
        { id: "e1", name: "A" },
        { id: "e2", name: "B" },
      ]),
    ).toMatchObject({ what: "2 past events", href: "/community/events" });
  });

  it("sorts into parts, urgent first, without empty ones", () => {
    const line = (
      what: string,
      part: Attention["part"],
      urgent = false,
    ): Attention => ({
      area: "team",
      part,
      what,
      act: "Open",
      href: "/",
      urgent,
    });
    const parts = inParts([
      line("a", "late"),
      line("b", "decide"),
      line("c", "late", true),
    ]);
    expect(
      parts.map((part) => [part.title, part.items.map((item) => item.what)]),
    ).toEqual([
      ["Decide", ["b"]],
      ["Catch up", ["c", "a"]],
    ]);
  });
});
