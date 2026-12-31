import { describe, expect, it } from "vitest";
import { isInSeason, NEW_YEARS_HACK_FORM_URL, SANTA_HAT, SEASON_BANNER } from "./season";

const at = (iso: string) => new Date(iso).getTime();

describe("isInSeason", () => {
  it("shows the New Year's Hack strip until the hack starts", () => {
    expect(isInSeason(SEASON_BANNER, at("2027-01-15T23:59:00+05:30"))).toBe(true);
    expect(isInSeason(SEASON_BANNER, at("2027-01-16T00:00:00+05:30"))).toBe(false);
  });

  it("says when the hack runs and sends people straight to its registration form", () => {
    // The dates on the strip start on the day it hides itself.
    const firstDay = new Date(at(SEASON_BANNER.endsAt)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
    const [day, month] = firstDay.split(" ");
    expect(SEASON_BANNER.dates.startsWith(day)).toBe(true);
    expect(SEASON_BANNER.dates.endsWith(month)).toBe(true);
    expect(SEASON_BANNER.dates.startsWith(SEASON_BANNER.datesShort)).toBe(true);
    expect(SEASON_BANNER.action).toBe("Register now");
    expect(SEASON_BANNER.href).toBe(NEW_YEARS_HACK_FORM_URL);
    // No tracking on the end: sign-ups from the site count as organic.
    expect(new URL(SEASON_BANNER.href).search).toBe("");
  });

  it("takes the Santa hat off on New Year's Day", () => {
    expect(isInSeason(SANTA_HAT, at("2026-12-31T23:59:00+05:30"))).toBe(true);
    expect(isInSeason(SANTA_HAT, at("2027-01-01T00:00:00+05:30"))).toBe(false);
  });
});
