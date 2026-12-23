import { describe, expect, it } from "vitest";
import { TEAM_AUTHOR, bylinePhoto, fullAuthorName } from "@/lib/authors";

describe("fullAuthorName", () => {
  it("turns an author's first name into their full name", () => {
    expect(fullAuthorName("Arindam")).toBe("Arindam Majumder");
    expect(fullAuthorName(" amitesh ")).toBe("Amitesh Anand");
    expect(fullAuthorName("Arindam Majumder")).toBe("Arindam Majumder");
  });

  it("leaves every other name as written", () => {
    expect(fullAuthorName("Shivam")).toBe("Shivam");
    expect(fullAuthorName("Arindam Someone")).toBe("Arindam Someone");
    expect(fullAuthorName(TEAM_AUTHOR)).toBe(TEAM_AUTHOR);
    expect(fullAuthorName("")).toBe("");
  });
});

describe("bylinePhoto", () => {
  it("uses an author's profile photo", () => {
    expect(bylinePhoto("Arindam Majumder")).toBe(
      "/assets/team/arindam-majumder-cutout.webp",
    );
    expect(bylinePhoto("Arindam")).toBe(bylinePhoto("Arindam Majumder"));
  });

  it("falls back to the team portrait, by full name or a first name", () => {
    expect(bylinePhoto("Shivam Katare")).toBe(
      "/assets/team/shivam-katare.webp",
    );
    expect(bylinePhoto("Shivam")).toBe("/assets/team/shivam-katare.webp");
    expect(bylinePhoto(" shivam ")).toBe("/assets/team/shivam-katare.webp");
  });

  it("drops the portrait's ?v= cache key", () => {
    expect(bylinePhoto("Indrajit Ari")).not.toContain("?");
  });

  it("has no photo for the team byline or people not on the team", () => {
    expect(bylinePhoto(TEAM_AUTHOR)).toBeUndefined();
    expect(bylinePhoto("Someone Else")).toBeUndefined();
    expect(bylinePhoto("")).toBeUndefined();
  });
});
