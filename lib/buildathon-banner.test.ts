import { describe, expect, it } from "vitest";
import { BUILDATHON_BANNER, isBuildathonBannerLive } from "./buildathon-banner";

describe("isBuildathonBannerLive", () => {
  const end = new Date(BUILDATHON_BANNER.endsAt).getTime();

  it("shows the banner before the event ends", () => {
    expect(isBuildathonBannerLive(new Date("2026-12-26T23:59:00+05:30").getTime())).toBe(true);
  });

  it("hides the banner from midnight IST after the final day", () => {
    expect(isBuildathonBannerLive(end)).toBe(false);
    expect(isBuildathonBannerLive(end + 1)).toBe(false);
  });
});
