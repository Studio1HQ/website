/**
 * Seasonal touches on the public site. Each one hides itself once its `endsAt`
 * has passed, so nothing needs to be removed by hand on the day.
 */

/** New Year's Hack 2027: its own page, on the site the Buildathon ran on. */
export const NEW_YEARS_HACK_URL = "https://www.buildathon.studio1hq.com/";

/** Its registration form. Link to it as it is, with no tracking on the end. */
export const NEW_YEARS_HACK_FORM_URL = "https://forms.studio1hq.com/f/fR_DDETtZTE";

/** The strip above the navbar on every page (components/season-banner.tsx). */
export const SEASON_BANNER = {
  name: "new year’s hack 2027",
  /** From when to when it runs; phones show the short form. */
  dates: "16–31 January",
  datesShort: "16–31 Jan",
  action: "Register now",
  href: NEW_YEARS_HACK_FORM_URL,
  /** The hack starts on 16 January IST. */
  endsAt: "2027-01-16T00:00:00+05:30",
};

/** The Santa hat on the Studio1 logo (components/ui/santa-hat.tsx). */
export const SANTA_HAT = { endsAt: "2027-01-01T00:00:00+05:30" };

export function isInSeason(item: { endsAt: string }, now: number = Date.now()) {
  return now < new Date(item.endsAt).getTime();
}
