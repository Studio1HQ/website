import { describe, expect, it } from "vitest";
import { TEAM } from "@/data/team";
import { teamPortrait } from "@/lib/internal/team/team-portrait";

describe("teamPortrait", () => {
  it("finds everyone on the team page by their full name", () => {
    const people = TEAM.flatMap((tier) => tier.members).filter(
      (member) => member.name && member.portrait && !member.open,
    );
    expect(people.length).toBeGreaterThan(0);
    for (const person of people)
      expect(teamPortrait(person.name)).toBe(person.portrait);
  });

  it("matches whatever the capitals, spacing or dots", () => {
    expect(teamPortrait("  piuli   BISWAS ")).toContain("piuli-biswas");
    expect(teamPortrait("Indrajit Ari.")).toContain("indrajit-ari");
  });

  it("matches a first name on its own, or with a middle name", () => {
    expect(teamPortrait("Kathank")).toContain("kathank-raithatha");
    expect(teamPortrait("Shivam Kumar Katare")).toContain("shivam-katare");
  });

  it("gives nothing for someone else, a different last name or no name", () => {
    expect(teamPortrait("Riya Sen")).toBeNull();
    expect(teamPortrait("Shivam Sharma")).toBeNull();
    expect(teamPortrait("")).toBeNull();
    expect(teamPortrait(null)).toBeNull();
  });
});
