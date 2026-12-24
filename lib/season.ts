/**
 * Seasonal touches on the public site. Each one hides itself once its `endsAt`
 * has passed, so nothing needs to be removed by hand on the day.
 */

/** The strip above the navbar on every page (components/season-banner.tsx). */
export const SEASON_BANNER: {
  name: string;
  status: string;
  /** Set once there is a public page to send people to: the strip becomes a link. */
  href?: string;
  endsAt: string;
} = {
  name: "new year’s hack 2027",
  status: "Coming soon",
  /** "Coming soon" stops being true when the hack starts, 16 January IST. */
  endsAt: "2027-01-16T00:00:00+05:30",
};

/** The Santa hat on the Studio1 logo (components/ui/santa-hat.tsx). */
export const SANTA_HAT = { endsAt: "2027-01-01T00:00:00+05:30" };

export function isInSeason(item: { endsAt: string }, now: number = Date.now()) {
  return now < new Date(item.endsAt).getTime();
}
