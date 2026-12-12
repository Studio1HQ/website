/**
 * Buildathon 2026 promo strip, shown above the navbar on every page.
 * It hides itself once `endsAt` has passed, so nothing needs to be removed
 * by hand after the event: delete this file and the banner when convenient.
 */
export const BUILDATHON_BANNER = {
  href: "https://www.buildathon.studio1hq.com/?utm_source=studio1hq&utm_medium=site_banner&utm_campaign=buildathon_2026",
  label: "Buildathon 2026",
  detail: "Registrations open · 12–26 Dec",
  cta: "Register",
  /** The banner is hidden from this moment on: midnight IST after the final day. */
  endsAt: "2026-12-27T00:00:00+05:30",
} as const;

export function isBuildathonBannerLive(now: number = Date.now()) {
  return now < new Date(BUILDATHON_BANNER.endsAt).getTime();
}
