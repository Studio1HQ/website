/**
 * The paper header image each email opens with (drawn by /og/email/[key]):
 * a kicker, a short headline ending in print orange, and the orange panel
 * with a framed label, like the site's share cards. One per template, so
 * the image URLs are fixed and cache forever.
 */

import { NEW_YEARS_HACK_FORM_URL, NEW_YEARS_HACK_URL } from "@/lib/season";

export type EmailPipeline = "jobs" | "cohort" | "hackathons" | "campus" | "waitlist" | "partners";

export type Banner = {
  kicker: string;
  title: string;
  label: string;
  /**
   * A finished picture in /public used in place of the drawn header, 1200 x 500
   * (an event's own banner). The title is its alt text.
   */
  image?: string;
  /** Where the header links; the site when not set. */
  href?: string;
};

export const EMAIL_SECTION_NAMES: Record<EmailPipeline, string> = {
  jobs: "Careers",
  cohort: "DevRel Cohort",
  hackathons: "Hackathons",
  campus: "Studio1 Across the Campus",
  waitlist: "Hackathon waitlist",
  partners: "Hackathon partners",
};

const NOTE = (section: string): Banner => ({ kicker: section, title: "A note from Studio1.", label: "note.fig" });

/** A Buildathon 2026 header: its picture in /public/email, linked to the site. */
const buildathon = (moment: string, kicker: string, title: string): Banner => ({
  kicker: `Buildathon 2026 · ${kicker}`,
  title,
  label: "buildathon.fig",
  image: `/email/buildathon-2026-${moment}.png`,
  href: "https://www.buildathon.studio1hq.com/buildathon-2026",
});

/** A New Year's Hack 2027 header: the first screen of its site, in /public/email, linked to `href`. */
const newYearsHack = (moment: string, kicker: string, title: string, href: string): Banner => ({
  kicker: `New Year's Hack 2027 · ${kicker}`,
  title,
  label: "new-years-hack.fig",
  image: `/email/new-years-hack-${moment}.jpg`,
  href,
});

const BANNERS: Record<EmailPipeline, Record<string, Banner>> = {
  jobs: {
    confirmation: { kicker: "Careers · Application received", title: "Thanks for applying.", label: "received.fig" },
    shortlist: { kicker: "Careers · Next round", title: "You're on the shortlist.", label: "shortlist.fig" },
    invite: { kicker: "Careers · Next step", title: "Let's talk.", label: "call.fig" },
    "next-round": { kicker: "Careers · Next round", title: "On to the next round.", label: "next-round.fig" },
    offer: { kicker: "Careers · Offer", title: "An offer from Studio1.", label: "offer.fig" },
    welcome: { kicker: "Careers · Welcome", title: "Welcome to Studio1.", label: "welcome.fig" },
    remind: { kicker: "Careers · Follow-up", title: "Still keen to talk?", label: "follow-up.fig" },
    "more-info": { kicker: "Careers · Follow-up", title: "A few quick questions.", label: "questions.fig" },
    decline: { kicker: "Careers · Update", title: "An update on your application.", label: "update.fig" },
    "decline-after-call": { kicker: "Careers · Update", title: "An update on your application.", label: "update.fig" },
    custom: NOTE("Careers"),
  },
  cohort: {
    confirmation: { kicker: "DevRel Cohort · Application received", title: "Thanks for applying.", label: "received.fig" },
    shortlist: { kicker: "DevRel Cohort · Next step", title: "Let's have a quick chat.", label: "call.fig" },
    accept: { kicker: "DevRel Cohort · Accepted", title: "You're in.", label: "welcome.fig" },
    remind: { kicker: "DevRel Cohort · Follow-up", title: "Still keen to chat?", label: "follow-up.fig" },
    waitlist: { kicker: "DevRel Cohort · Waitlist", title: "You're on the waitlist.", label: "waitlist.fig" },
    decline: { kicker: "DevRel Cohort · Update", title: "An update on your application.", label: "update.fig" },
    custom: NOTE("DevRel Cohort"),
  },
  hackathons: {
    confirmation: { kicker: "Hackathons · Registration received", title: "Thanks for registering.", label: "received.fig" },
    confirm: { kicker: "Hackathons · Confirmed", title: "You're in.", label: "confirmed.fig" },
    "off-waitlist": { kicker: "Hackathons · Confirmed", title: "A spot opened up.", label: "confirmed.fig" },
    reminder: { kicker: "Hackathons · Reminder", title: "Starting soon.", label: "reminder.fig" },
    "week-before": { kicker: "Hackathons · One week to go", title: "Seven days to go.", label: "countdown.fig" },
    "day-before": { kicker: "Hackathons · Tomorrow", title: "See you tomorrow.", label: "tomorrow.fig" },
    kickoff: { kicker: "Hackathons · Kickoff", title: "We're live.", label: "kickoff.fig" },
    deadline: { kicker: "Hackathons · Submissions", title: "Time to ship.", label: "deadline.fig" },
    results: { kicker: "Hackathons · Results", title: "Thanks for building.", label: "results.fig" },
    waitlist: { kicker: "Hackathons · Waitlist", title: "You're on the waitlist.", label: "waitlist.fig" },
    decline: { kicker: "Hackathons · Update", title: "An update on your registration.", label: "update.fig" },
    custom: NOTE("Hackathons"),
    // Buildathon 2026, sent as Mail campaigns (lib/internal/mail/schema.ts).
    // Drawn in the Buildathon site's /social page, like the invite's.
    "buildathon-live": buildathon("live", "Online round", "The online round of Buildathon 2026 is live. Submit by 19 Dec."),
    "buildathon-feedback": buildathon("feedback", "Feedback", "Share your Geniffy feedback and win a Studio1 tee."),
    "buildathon-share": buildathon("share", "Show your build", "Post your build on X or LinkedIn with #Buildathon2026."),
    "buildathon-lastday": buildathon("lastday", "Closes tomorrow", "Buildathon 2026 submissions close on 19 Dec at 11:59 PM IST."),
    "buildathon-lastcall": buildathon("lastcall", "Last call", "Buildathon 2026 submissions close tonight at 11:59 PM IST."),
    "buildathon-extended": buildathon("extended", "Deadline extended", "Buildathon 2026 registrations and submissions now close on 20 Dec at 11:59 PM IST."),
    "buildathon-closed": buildathon("closed", "Submissions", "Buildathon 2026 submissions are closed. Judging is under way."),
    "buildathon-final": buildathon("final", "The final", "You're in the Buildathon 2026 final on 26 Dec."),
    "buildathon-list": buildathon("list", "The final", "The Buildathon 2026 leaderboard is out: see the teams in the final on 26 Dec."),
    "buildathon-venue": buildathon("venue", "The final", "The Buildathon 2026 final: venue and timings for 26 Dec."),
    // New Year's Hack 2027, sent as Mail campaigns too.
    "nyh-live": newYearsHack("live", "Registration", "Registration for New Year's Hack 2027 is live. It's online, from 16 to 31 January.", NEW_YEARS_HACK_FORM_URL),
    "nyh-one-step-left": newYearsHack("one-step-left", "Registration", "One step left for New Year's Hack 2027: fill in the registration form.", NEW_YEARS_HACK_FORM_URL),
    "nyh-next-steps": newYearsHack("next-steps", "Next steps", "Your next steps for New Year's Hack 2027. Building starts on 16 January.", NEW_YEARS_HACK_URL),
    "event-invite": { kicker: "Hackathons · You're invited", title: "Come build with us.", label: "invite.fig" },
    "event-registered": { kicker: "Hackathons · You're registered", title: "You're in.", label: "registered.fig" },
    "event-live": { kicker: "Hackathons · Now live", title: "Start building.", label: "live.fig" },
    "event-halfway": { kicker: "Hackathons · Halfway", title: "Show us what you're cooking.", label: "progress.fig" },
    "event-last-day": { kicker: "Hackathons · Last day", title: "Submissions close tomorrow.", label: "deadline.fig" },
    "event-closed": { kicker: "Hackathons · Submissions closed", title: "You shipped.", label: "shipped.fig" },
    "event-leaderboard": { kicker: "Hackathons · Results", title: "The leaderboard is out.", label: "leaderboard.fig" },
    "event-winners": { kicker: "Hackathons · Results", title: "Meet the winners.", label: "winners.fig" },
    "buildathon-winners": buildathon("winners", "Results", "Meet the winners of Buildathon 2026."),
    // Its picture says "Get your certificate", so the header opens the certificates site.
    "buildathon-certificates": {
      ...buildathon("certificates", "Certificates", "Buildathon 2026 certificates are up. Get yours."),
      href: "https://certificates.studio1hq.com",
    },
  },
  campus: {
    confirmation: { kicker: "Studio1 Across the Campus · Application received", title: "Thanks for reaching out.", label: "received.fig" },
    call: { kicker: "Studio1 Across the Campus · Next step", title: "Let's talk.", label: "call.fig" },
    "in-kind": { kicker: "Studio1 Across the Campus · Our offer", title: "Here's how we can help.", label: "offer.fig" },
    "more-info": { kicker: "Studio1 Across the Campus · Follow-up", title: "A few quick questions.", label: "questions.fig" },
    accept: { kicker: "Studio1 Across the Campus · Confirmed", title: "We're in.", label: "confirmed.fig" },
    "not-now": { kicker: "Studio1 Across the Campus · Update", title: "Not this time.", label: "update.fig" },
    decline: { kicker: "Studio1 Across the Campus · Update", title: "An update on your application.", label: "update.fig" },
    custom: NOTE("Studio1 Across the Campus"),
  },
  waitlist: {
    confirmation: { kicker: "Hackathon waitlist · You're on the list", title: "You're on the waitlist.", label: "waitlist.fig" },
    "registrations-open": { kicker: "Hackathon waitlist · Registrations open", title: "Registrations are open.", label: "confirmed.fig" },
    "buildathon-invite": {
      kicker: "Hackathon waitlist · Buildathon 2026",
      title: "Buildathon by Studio1: hack online 12–19 Dec, build it live on 26 Dec.",
      label: "buildathon.fig",
      image: "/email/buildathon-2026.png",
      href: "https://forms.gle/XpffuAsXmFkRS7FW7",
    },
    custom: NOTE("Hackathon waitlist"),
  },
  partners: {
    confirmation: { kicker: "Hackathon partners · Note received", title: "Thanks for reaching out.", label: "received.fig" },
    call: { kicker: "Hackathon partners · Next step", title: "Let's talk.", label: "call.fig" },
    "more-info": { kicker: "Hackathon partners · Follow-up", title: "A few quick questions.", label: "questions.fig" },
    decline: { kicker: "Hackathon partners · Update", title: "An update on your note.", label: "update.fig" },
    custom: NOTE("Hackathon partners"),
  },
};

/** Bump to redraw every header (the images cache for a year). */
export const BANNER_VERSION = 2;

export function isEmailPipeline(value: unknown): value is EmailPipeline {
  return typeof value === "string" && Object.hasOwn(BANNERS, value);
}

/** The header for a template; anything without one of its own gets the note. */
export function bannerFor(pipeline: EmailPipeline, template: string): { key: string; banner: Banner } {
  // hasOwn, so a key like "constructor" can't pick something off Object.
  const known = Object.hasOwn(BANNERS[pipeline], template);
  return {
    key: known ? `${pipeline}-${template}` : `${pipeline}-custom`,
    banner: known ? BANNERS[pipeline][template] : BANNERS[pipeline].custom,
  };
}

/** For the image route: the banner a key names, or null. */
export function bannerByKey(key: string): Banner | null {
  const match = /^(jobs|cohort|hackathons|campus|waitlist|partners)-([a-z-]+)$/.exec(key);
  if (!match) return null;
  const banners = BANNERS[match[1] as EmailPipeline];
  return Object.hasOwn(banners, match[2]) ? banners[match[2]] : null;
}

export function bannerPath(key: string) {
  return `/og/email/${key}?v=${BANNER_VERSION}`;
}
