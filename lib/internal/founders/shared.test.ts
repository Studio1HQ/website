import { describe, expect, it } from "vitest";
import { cleanItem, dueToDiscuss, positionAtEnd, sortItems } from "@/lib/internal/founders/shared";

describe("cleanItem", () => {
  it("tidies the title, tags and date", () => {
    const result = cleanItem({ title: "  Open   an office ", notes: "x", stage: "discuss", tags: "hiring, Hiring, 2027", discuss_on: "2027-01-05" });
    expect(result).toEqual({
      ok: true,
      item: { title: "Open an office", notes: "x", stage: "discuss", tags: ["hiring", "2027"], discuss_on: "2027-01-05" },
    });
  });

  it("needs a title and a real date", () => {
    expect(cleanItem({ title: " " }).ok).toBe(false);
    expect(cleanItem({ title: "A", discuss_on: "soon" }).ok).toBe(false);
  });

  it("falls back to Someday for an unknown column", () => {
    const result = cleanItem({ title: "A", stage: "nope" });
    expect(result.ok && result.item.stage).toBe("later");
  });
});

describe("board order", () => {
  const item = (over: object) => ({ stage: "later" as const, position: 1, discuss_on: null as string | null, created_at: "2026-12-01", ...over });

  it("puts a new card at the end of its column", () => {
    expect(positionAtEnd([item({ position: 3 }), item({ stage: "next", position: 9 })], "later")).toBe(4);
    expect(positionAtEnd([], "done")).toBe(1);
  });

  it("sorts by the bring-up date, then position", () => {
    const sorted = sortItems([item({ position: 1 }), item({ position: 2, discuss_on: "2027-01-01" })]);
    expect(sorted[0].discuss_on).toBe("2027-01-01");
  });

  it("counts what's due to talk about, not what's decided", () => {
    expect(
      dueToDiscuss(
        [item({ discuss_on: "2026-12-18" }), item({ discuss_on: "2027-01-01" }), item({ stage: "done", discuss_on: "2026-12-01" })],
        "2026-12-18",
      ),
    ).toBe(1);
  });
});
