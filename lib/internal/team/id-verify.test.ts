import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock(
  "@/lib/supabase-server",
  async () => (await import("@/lib/internal/team/test-db")).fakeSupabase,
);

import { db } from "@/lib/internal/team/test-db";
import { idCardLink, idCode, verifyId } from "@/lib/internal/team/id-verify";

const person = (over: Record<string, unknown>) => ({
  email: "someone@studio1hq.com",
  name: "Someone",
  employee_code: null,
  kind: "employee",
  designation: "Writer",
  joined_on: "2026-01-05",
  active: true,
  ...over,
});

describe("idCode", () => {
  it("keeps an ID made of letters, numbers, dots and dashes", () => {
    expect(idCode(" S1-0012 ")).toBe("S1-0012");
    expect(idCode("EMP.7_b")).toBe("EMP.7_b");
  });

  it("turns away anything that could not sit in an address", () => {
    for (const bad of [
      "",
      "  ",
      "S1 0012",
      "a/b",
      "../x",
      "s1?x=1",
      "%41",
      null,
      12,
    ])
      expect(idCode(bad)).toBeNull();
  });
});

describe("idCardLink", () => {
  it("opens the holder's page when they have an ID", () => {
    expect(idCardLink("S1-0012")).toBe("https://studio1hq.com/id/S1-0012");
  });

  it("opens the company site with no ID, an odd one, or one too long to print", () => {
    expect(idCardLink(null)).toBe("https://studio1hq.com");
    expect(idCardLink("S1 0012")).toBe("https://studio1hq.com");
    expect(idCardLink("ABCDEFGHIJKLMNOPQRSTUVWX")).toBe(
      "https://studio1hq.com",
    );
    expect(idCardLink("ABCDEFGHIJKLMNOPQ").length).toBeLessThanOrEqual(42);
  });
});

describe("verifyId", () => {
  beforeEach(() => db.reset());

  it("finds the holder whatever the capitals, with only what the card shows", async () => {
    db.add(
      "team_people",
      person({
        email: "piuli@studio1hq.com",
        name: "Piuli Biswas",
        employee_code: "S1-0012",
        designation: "Content Writer",
      }),
    );
    const result = await verifyId("s1-0012");
    expect(result).toEqual({
      ok: true,
      id: {
        name: "Piuli Biswas",
        code: "S1-0012",
        designation: "Content Writer",
        kind: "Employee",
        joined_on: "2026-01-05",
        active: true,
        portrait: expect.stringContaining("piuli-biswas"),
      },
    });
    expect(JSON.stringify(result)).not.toContain("@");
  });

  it("says when someone has left", async () => {
    db.add(
      "team_people",
      person({ employee_code: "S1-0003", kind: "intern", active: false }),
    );
    const result = await verifyId("S1-0003");
    expect(result.ok && result.id).toMatchObject({
      kind: "Intern",
      active: false,
      portrait: null,
    });
  });

  it("finds no one for an unknown or malformed ID", async () => {
    db.add("team_people", person({ employee_code: "S1-0012" }));
    expect(await verifyId("S1-0013")).toEqual({ ok: true, id: null });
    expect(await verifyId("S1_0012")).toEqual({ ok: true, id: null });
    expect(await verifyId("../admin")).toEqual({ ok: true, id: null });
  });
});
