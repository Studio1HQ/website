import { isEmailAddress } from "@/lib/form-checks";
import type { EmailPipeline } from "@/lib/internal/email-banners";
import { NEW_YEARS_HACK_FORM_URL, NEW_YEARS_HACK_URL } from "@/lib/season";

/**
 * Mail: the dashboard's own mailing lists and the campaigns sent to them.
 * Plain data and pure helpers, safe in client components (the CSV import
 * reads the file in the browser; the server checks every row again).
 * Tables: supabase/migrations/20261211170000_mail_contacts_and_campaigns.sql.
 */

export type MailContact = {
  id: string;
  created_at: string;
  updated_at: string;
  /** Lowercased; one row per address. */
  email: string;
  name: string | null;
  tags: string[];
  /** Other columns from the file it was imported from. */
  fields: Record<string, string>;
  added_by: string;
};

export const CAMPAIGN_STATUSES = ["draft", "sending", "sent"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/** The address a campaign sends from (lib/mailer.ts streams). */
export const MAIL_STREAMS = {
  studio1: { label: "Studio1", address: "contact@studio1hq.com" },
  hackathons: {
    label: "Studio1 Hackathons",
    address: "team@hackathons.studio1hq.com",
  },
} as const;
export type MailStreamKey = keyof typeof MAIL_STREAMS;

export type MailCampaign = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  /** Who gets it: everyone with any of these tags… */
  tags: string[];
  /** …except anyone with one of these. */
  exclude_tags: string[];
  starter: string;
  stream: MailStreamKey;
  subject: string;
  body: string;
  /** The footer line saying why people got it. */
  reason: string;
  status: CampaignStatus;
  scheduled_for: string | null;
  created_by: string;
  sent_by: string | null;
  started_at: string | null;
  finished_at: string | null;
  lock_until: string | null;
};

/** The most people one campaign reaches (and one tag filter reads). */
export const MAX_AUDIENCE = 20_000;
/** Contacts one import request carries; the dialog sends a big file in parts. */
export const IMPORT_CHUNK = 500;
/** Extra CSV columns kept per contact, and their size. */
const MAX_FIELDS = 20;
const MAX_FIELD_LENGTH = 300;

const SIGN_OFF = "{sender}\nStudio1";

/**
 * Where a campaign starts: its text, the header picture it opens with
 * (a pipeline template's banner, lib/internal/email-banners.ts), the index
 * line's name and the sender. Everything stays editable.
 */
export type MailStarter = {
  key: string;
  /** The heading it sits under in "Start from" and on the Templates page. */
  group: "New Year's Hack" | "Buildathon" | "Any event" | "Other";
  label: string;
  subject: string;
  body: string;
  banner?: { pipeline: EmailPipeline; template: string };
  /** The index line above the header ("01 — Hackathons"). */
  section: string;
  stream: MailStreamKey;
  /** The footer line saying why people got it. */
  reason: string;
  /**
   * Emails that count as this one already (internal_email_log templates):
   * anyone who got one of them is left out, so nobody gets the same
   * invite twice from two campaigns, or from a pipeline and a campaign.
   */
  sameAs: string[];
};

/** The Buildathon invites, however they were sent: the waitlist template and both campaign starters. */
const BUILDATHON_INVITES = [
  "buildathon-invite",
  "campaign:buildathon-past-participants",
  "campaign:buildathon-invite",
];

const BUILDATHON_DETAILS = `- Online round, 12–19 Dec: build an open-source project from anywhere and submit it by 19 Dec.
- Final day, 26 Dec: shortlisted teams build and demo live. We'll share the venue soon.
- Over ₹20K worth of prizes, credits and swag.

If you'd like to join, register your team here: [Register for Buildathon](https://forms.gle/XpffuAsXmFkRS7FW7)

All the details are on [the Buildathon site](https://www.buildathon.studio1hq.com/buildathon-2026), and you can say hello on [our Discord](https://discord.gg/cCbjnxVhzx).`;

/** Buildathon 2026 has its own page; the bare address is the New Year's Hack now. */
const SITE_LINK = "[the Buildathon site](https://www.buildathon.studio1hq.com/buildathon-2026)";
const GENIFFY_LINK = "[Geniffy](https://dub.sh/geniffy)";
const FEEDBACK_FORM = "https://forms.gle/vZpmcMR9K6dwgeNK7";
const SUBMIT_FORM = "https://forms.gle/5ttugoNXW1uiDgPd9";
const REGISTER_FORM = "https://forms.gle/XpffuAsXmFkRS7FW7";
const LEADERBOARD = "https://www.buildathon.studio1hq.com/leaderboard";
const HALL_OF_FAME = "https://www.buildathon.studio1hq.com/hall-of-fame";
const CERTIFICATES = "https://certificates.studio1hq.com";
const DISCORD_LINK = "[our Discord](https://discord.gg/cCbjnxVhzx)";
const REGISTERED =
  "You're getting this because you registered for Buildathon 2026 by Studio1.";
const FINALISTS =
  "You're getting this because your team is in the Buildathon 2026 final.";

/**
 * A Buildathon email after the invites: its own header (email-banners.ts,
 * hackathons › buildathon-<moment>), and two campaigns from it never reach
 * one person twice. Parts in [brackets] are filled in before sending.
 */
function buildathonStarter(
  key: string,
  moment:
    | "live"
    | "feedback"
    | "share"
    | "lastday"
    | "lastcall"
    | "extended"
    | "closed"
    | "final"
    | "list"
    | "venue"
    | "winners"
    | "certificates",
  label: string,
  subject: string,
  body: string,
  reason: string,
): MailStarter {
  return {
    key,
    group: "Buildathon",
    label,
    subject,
    // The body ends on its sign-off line ("Cheers,"); the name goes right under it.
    body: `Hi {first_name},\n\n${body}\n${SIGN_OFF}`,
    banner: { pipeline: "hackathons", template: `buildathon-${moment}` },
    section: "Hackathons",
    stream: "hackathons",
    reason,
    sameAs: [`campaign:${key}`],
  };
}

/** New Year's Hack 2027. Its emails carry no tracking on their links. */
const NYH_DISCORD = "https://discord.gg/wtETm8EuKJ";
const NYH_BUTTONS = `[[Register now]](${NEW_YEARS_HACK_FORM_URL}) [[See the tracks]](${NEW_YEARS_HACK_URL}#tracks)`;
const NYH_DETAILS = `## Pick a track

- Pull the plug, with Busbar: build an AI app that keeps working when its main AI model goes down.
- Break in, with CybeDefend: build an app, find its security holes before anyone else does, and fix them.

One track is enough, and doing both earns extra points.

## Good to know

- Registering takes about two minutes. Keep your GitHub and LinkedIn profiles and your Discord username ready.
- You can claim $100 in Anchor Browser credits when you register.
- Submit by 31 January, 11:59 PM IST: your repo, a video of three minutes or less, and proof that your track works.

If you have any questions, just reply to this email.

See you on 16 January,`;
/** Both invites count as one, so nobody is invited twice. */
const NYH_INVITES = ["campaign:nyh-invite", "campaign:nyh-past-participants"];

/** A New Year's Hack 2027 email, with its own header (email-banners.ts, hackathons › nyh-<moment>). */
function newYearsHackStarter(
  key: string,
  moment: "live" | "one-step-left" | "next-steps",
  label: string,
  subject: string,
  body: string,
  reason: string,
  sameAs: string[] = [`campaign:${key}`],
): MailStarter {
  return {
    key,
    group: "New Year's Hack",
    label,
    subject,
    body: `Hi {first_name},\n\n${body}\n${SIGN_OFF}`,
    banner: { pipeline: "hackathons", template: `nyh-${moment}` },
    section: "Hackathons",
    stream: "hackathons",
    reason,
    sameAs,
  };
}

const NYH_STARTERS: MailStarter[] = [
  newYearsHackStarter(
    "nyh-invite",
    "live",
    "Registration is live: anyone",
    "Registration is live: New Year's Hack 2027 🎉",
    `Happy New Year! Registration for New Year's Hack 2027 is now live.

It's a free online hackathon by Studio1, from 16 to 31 January. You build on your own, and you can start something new or finally finish an old project.

${NYH_BUTTONS}

${NYH_DETAILS}`,
    "You're getting this because you've been in touch with Studio1 about hackathons or community events.",
    NYH_INVITES,
  ),
  newYearsHackStarter(
    "nyh-past-participants",
    "live",
    "Registration is live: past participants",
    "You built with us before. Come back for New Year's Hack 2027",
    `Happy New Year! You took part in one of our hackathons, and we'd love to have you back.

Registration for New Year's Hack 2027 is now live. It's free and online, from 16 to 31 January, and this one is solo: one person, one project. Start something new, or finally finish the project you left halfway.

${NYH_BUTTONS}

${NYH_DETAILS}`,
    "You're getting this because you took part in a hackathon or campus event with Studio1.",
    NYH_INVITES,
  ),
  newYearsHackStarter(
    "nyh-luma-reminder",
    "one-step-left",
    "On Luma, not registered yet",
    "One step left: register for New Year's Hack 2027",
    `You joined New Year's Hack 2027 on Luma, but we don't have your registration yet.

Luma is only for updates. To take part, fill in the registration form too. It takes about two minutes.

[[Register now]](${NEW_YEARS_HACK_FORM_URL})

Building starts on 16 January. It's free, online and solo: one person, one project.

Already filled in the form? Then you're all set, and you can ignore this email.

See you on 16 January,`,
    "You're getting this because you joined New Year's Hack 2027 on Luma.",
  ),
  newYearsHackStarter(
    "nyh-next-steps",
    "next-steps",
    "Next steps: everyone registered",
    "Your next steps for New Year's Hack 2027",
    `You're registered for New Year's Hack 2027, and building starts on 16 January. Here's how to get ready:

- Join our Discord. It's where we share updates and answer questions.
- Choose your main track: Pull the plug, with Busbar, or Break in, with CybeDefend. One is enough, and doing both earns extra points.
- Pick a project. It can be new, or an old one you never finished. Only work done from 16 to 31 January is scored.
- Want a head start? Try the side quest: run CybeDefend on any repo you own, and send us the report by 20 January. It has its own swag.

[[Join our Discord]](${NYH_DISCORD}) [[See the tracks]](${NEW_YEARS_HACK_URL}#tracks) [[See the side quest]](${NEW_YEARS_HACK_URL}side-quest)

Submissions close on 31 January, 11:59 PM IST. The rules and judging are on [our website](${NEW_YEARS_HACK_URL}#details).

If you have any questions, just reply to this email.

Happy building,`,
    "You're getting this because you registered for New Year's Hack 2027 by Studio1.",
  ),
];

const EVENT_REGISTERED =
  "You're getting this because you registered for [event name] by Studio1.";
const FOLLOW_US = `[[Follow us on Luma]](https://luma.com/studio1) [[Join our Discord]](https://discord.gg/cCbjnxVhzx)

You can also find us on [X](https://x.com/Studio1HQ), [LinkedIn](https://www.linkedin.com/company/studio1hq/) and [Instagram](https://www.instagram.com/studio1_hq/).`;

/**
 * An email for any hackathon or event, with its name, dates and links as
 * [parts] to fill in. `sameAs` stays empty: these are used again for the
 * next event, and people who got one for the last event should get it.
 */
function eventStarter(
  moment:
    | "invite"
    | "registered"
    | "live"
    | "halfway"
    | "last-day"
    | "closed"
    | "leaderboard"
    | "winners",
  label: string,
  subject: string,
  body: string,
  reason = EVENT_REGISTERED,
): MailStarter {
  return {
    key: `event-${moment}`,
    group: "Any event",
    label,
    subject,
    body: `Hi {first_name},\n\n${body}\n${SIGN_OFF}`,
    banner: { pipeline: "hackathons", template: `event-${moment}` },
    section: "Hackathons",
    stream: "hackathons",
    reason,
    sameAs: [],
  };
}

const EVENT_STARTERS: MailStarter[] = [
  eventStarter(
    "invite",
    "Invite",
    "You're invited: [event name] by Studio1",
    `We're running [event name], and we'd love to have you there. Here's the short version:

- When: [event dates]
- Where: [online or venue]
- What you'll build: [theme in one line]
- What you can win: [prizes]

[[Register now]]([registration link])

It's free to join. If you have any questions, just reply to this email.

See you there,`,
    "You're getting this because you've been in touch with Studio1 about hackathons or community events.",
  ),
  eventStarter(
    "registered",
    "You're registered: what's next",
    "You're in! Here's what's next for [event name]",
    `You're registered for [event name]. 🎉 Here's how to get ready:

- Save the dates: [event dates].
- Join our Discord. It's where we share updates and answer questions.
- Read the rules, so there are no surprises later.
- Got a teammate? Ask them to register too.

[[Join our Discord]](https://discord.gg/cCbjnxVhzx) [[Read the rules]]([rules link])

See you soon,`,
  ),
  eventStarter(
    "live",
    "It's live: start building",
    "[event name] is live: start building 🚀",
    `[event name] is live! You have until [submission deadline] to build and submit your project.

## Start here

- Pick a problem you care about.
- Read the rules before you write any code.
- Get a small version working first, then improve it.
- Stuck? Ask on ${DISCORD_LINK}.

[[See the problems]]([problem statements link]) [[Read the rules]]([rules link])

Happy building,`,
  ),
  eventStarter(
    "halfway",
    "Halfway: show us your progress",
    "Show us what you're cooking 👀",
    `We're halfway through [event name], and we'd love to see what you're building.

## Share your progress

- Post a screenshot, a short clip or a few lines on X or LinkedIn.
- Tag Studio1 and add [event hashtag], so we can find it.
- We'll repost our favourites.

## Still to do

- Submissions close on [submission deadline].
- Haven't started yet? There's still time to build something small that works.

[[Ask for help on Discord]](https://discord.gg/cCbjnxVhzx)

Happy building,`,
  ),
  eventStarter(
    "last-day",
    "Submissions close tomorrow",
    "Submissions close tomorrow ⏰",
    `Submissions for [event name] close tomorrow, [submission deadline]. Here's a quick checklist:

- A working demo
- Your repo, with a short README
- A short demo video
- Every link opens for someone who isn't signed in

[[Submit your project]]([submission link])

Don't leave it to the last minute. You've got this,`,
  ),
  eventStarter(
    "closed",
    "You shipped: submissions closed",
    "You shipped 🎉",
    `Submissions for [event name] are closed. Thank you for building with us!

## What happens next

- Our judges go through every project.
- We announce the results on [results date].
- We'll email you as soon as they're out.

Until then, show what you built on ${DISCORD_LINK}.

Cheers,`,
  ),
  eventStarter(
    "leaderboard",
    "Leaderboard is out",
    "The [event name] leaderboard is out 🏆",
    `The [event name] leaderboard is out! 🏆 Here's your top 3:

- [1st team and project]
- [2nd team and project]
- [3rd team and project]

[[See the full leaderboard]]([leaderboard link])

## 🎉 Selected? Do this next

- Find our invite in your email. Check spam too.
- Accept it by [date to confirm by]. This is mandatory, as we're allocating seats based on it.
- Ask your teammates to accept their own invites as well.

## 💙 Not this time? There's more coming

Thank you for building with us. We have more hackathons coming up, and we'd love to see you there. Follow us to hear about them first:

${FOLLOW_US}

Cheers,`,
  ),
  eventStarter(
    "winners",
    "Winners announced",
    "[event name]: meet the winners 🏆",
    `[event name] is a wrap. Congratulations to our winners! 🏆

- Winner: [winning team and project]
- 1st runner-up: [1st runner-up team and project]
- 2nd runner-up: [2nd runner-up team and project]

[[See all the projects]]([projects link])

Thank you to everyone who built and shipped with us. Follow us to hear about the next one first:

${FOLLOW_US}

Cheers,`,
  ),
];

export const MAIL_STARTERS: MailStarter[] = [
  ...NYH_STARTERS,
  {
    key: "buildathon-past-participants",
    group: "Buildathon",
    label: "Invite: past participants",
    subject: "You hacked with us before. Come build at Buildathon 2026",
    body: `Hi {first_name},\n\nYou took part in our last hackathon, and we'd love to have you back.\n\nThis December we're running Buildathon 2026 by Studio1. It's a free hackathon for teams of two, partly online and partly in person.\n\n${BUILDATHON_DETAILS}\n\nIf you have any questions, just reply to this email.\n\nCheers,\n${SIGN_OFF}`,
    banner: { pipeline: "waitlist", template: "buildathon-invite" },
    section: "Hackathons",
    stream: "hackathons",
    reason:
      "You're getting this because you took part in a hackathon or campus event with Studio1.",
    sameAs: BUILDATHON_INVITES,
  },
  {
    key: "buildathon-invite",
    group: "Buildathon",
    label: "Invite: anyone",
    subject: "Buildathon 2026 by Studio1: hack online 12–19 Dec",
    body: `Hi {first_name},\n\nWe're running Buildathon 2026 by Studio1 this December. It's a free hackathon for teams of two, partly online and partly in person.\n\n${BUILDATHON_DETAILS}\n\nIf you have any questions, just reply to this email.\n\nCheers,\n${SIGN_OFF}`,
    banner: { pipeline: "waitlist", template: "buildathon-invite" },
    section: "Hackathons",
    stream: "hackathons",
    reason:
      "You're getting this because you've been in touch with Studio1 about hackathons or community events.",
    sameAs: BUILDATHON_INVITES,
  },
  buildathonStarter(
    "buildathon-online-round",
    "live",
    "Online round is live",
    "Buildathon 2026 is live: start building",
    `The online round of Buildathon 2026 is live. You and your teammate have until 19 Dec to build an open-source project, from anywhere.

- Submit your project by 19 Dec, 11:59 PM IST, here: [Submit your project](${SUBMIT_FORM})
- The rules are in [the rulebook](https://www.buildathon.studio1hq.com/rulebook).
- Stuck, or looking for ideas? Ask on ${DISCORD_LINK}.

After the online round, we'll shortlist teams for the final on 26 Dec, where they build and demo live.

If you have any questions, just reply to this email.

Happy building,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-geniffy-feedback",
    "feedback",
    "Geniffy feedback + T-shirt draw",
    "Share your feedback, win a Studio1 tee 👕",
    `You've been building with ${GENIFFY_LINK} for a few days now, and we'd really like to know what that's been like. What worked for you? Where did you get stuck? Is there anything you wish it could do?

We've put together a short form, and everything you write goes straight to the Geniffy team. It really helps them.

Fill it in by 20 Dec and you're in the draw for a Studio1 T-shirt 👕 We'll pick one lucky builder.

[Share your feedback](${FEEDBACK_FORM})

Thanks, and keep shipping!`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-share-progress",
    "share",
    "Show us what you're cooking (17 Dec)",
    "Show us what you're cooking 👀",
    `There are only a few days left in the online round, and we'd love to see what you're building.

Post your progress on X or LinkedIn. A screenshot, a short clip or a few lines about what's working is plenty. Tag Studio1 ([@Studio1HQ](https://x.com/Studio1HQ) on X, [Studio1](https://www.linkedin.com/company/studio1hq) on LinkedIn) and add #Buildathon2026 so we can find it.

The submission form asks for your X and LinkedIn post links, so posting now saves you a step later. We'll repost our favourites.

Happy building,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-last-day",
    "lastday",
    "Submissions close tomorrow (18 Dec)",
    "Submissions close tomorrow ⏰",
    `Submissions for Buildathon 2026 close tomorrow, 19 Dec, at 11:59 PM IST. Late entries aren't accepted, so here's a quick checklist:

- A working demo
- Your repo, with a short README showing where ${GENIFFY_LINK} is used
- A 3-minute video of the save-and-return experience
- Links to your X and LinkedIn posts about the project
- The short [developer feedback form](${FEEDBACK_FORM})

Submit here: [Submit your project](${SUBMIT_FORM})

The full list is in [the rulebook](https://www.buildathon.studio1hq.com/rulebook#checklist). Stuck on something? Ask on ${DISCORD_LINK}.

You've got this,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-last-call",
    "lastcall",
    "Last call (19 Dec)",
    "Last call: submissions close today 🚨",
    `Submissions for Buildathon 2026 close today at 11:59 PM IST. If you haven't sent in your project yet, now's the time.

Submit here: [Submit your project](${SUBMIT_FORM})

Late entries aren't accepted, so don't leave it to the last minute.

Good luck,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-deadline-extended",
    "extended",
    "Deadline extended to 20 Dec",
    "Deadline extended: one more day to build 🚨",
    `Good news: we've extended Buildathon 2026 by one day. Registrations and project submissions now close on 20 Dec at 11:59 PM IST.

- Make sure your team is registered: [Register for Buildathon 2026](${REGISTER_FORM}). If you've only joined on Luma, please fill in the registration form too.
- Then submit your project here: [Submit your project](${SUBMIT_FORM})

[[Register now]](${REGISTER_FORM}) [[Submit your project]](${SUBMIT_FORM})

That's one more day to finish your build, polish your demo and test it end to end. The full checklist is in [the rulebook](https://www.buildathon.studio1hq.com/rulebook#checklist).

Know someone who'd like to join? Send them to ${SITE_LINK}. Stuck on something? Ask on ${DISCORD_LINK}.

Don't leave it to the last minute. Let's see what you've got!

Happy building,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-submissions-closed",
    "closed",
    "You shipped: submissions closed (21 Dec)",
    "You shipped 🎉",
    `Submissions for Buildathon 2026 closed on 20 Dec. Thank you for building with us this week!

Here's what happens next:

- 21–22 Dec: our judges check every project for ${GENIFFY_LINK} and score the eligible ones.
- 23 Dec: we announce the shortlisted teams, and email them the details.
- 26 Dec: shortlisted teams build and demo live at the final in Kolkata.

One more thing: if you haven't filled in the [Geniffy feedback form](${FEEDBACK_FORM}) yet, 20 Dec is the last day to get into the T-shirt draw.

Until then, show what you built on ${DISCORD_LINK}.

Cheers,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-finalists",
    "final",
    "You're in the final (shortlisted teams)",
    "You're in the Buildathon 2026 final",
    `Congratulations! Your team is through to the Buildathon 2026 final.

On 26 Dec, you'll build and demo live, in person, alongside the other finalists. The judges pick a winner, a 1st runner-up and a 2nd runner-up on the day.

Please reply to this email by [date to confirm by] to confirm that everyone on your team is coming.

We'll send the venue and timings soon.

See you there,`,
    FINALISTS,
  ),
  buildathonStarter(
    "buildathon-final-list",
    "list",
    "Leaderboard is out (all teams)",
    "The Buildathon 2026 leaderboard is out 🏆",
    `The Buildathon 2026 leaderboard is out! 🏆 Here's your top 3:

- Virtual Valley with Security Valley (91/100)
- ZenCoders with MindTrack AI (91/100)
- TensorForge with Anko AI (89/100)

[[See all 30 teams]](${LEADERBOARD})

## 🎉 Selected for the finale? Do this tonight

- Find the Luma invite in your email. Check spam too.
- Accept it by tonight, 23 December. This is mandatory, as we're allocating seats based on it.
- Ask your teammate to accept their own invite as well.
- Join us in person on Saturday, 26 December.

## 💙 Not this time? There's more coming

Thank you for building with us. Our next hackathon is in January, with more in the coming months, and we'd love to see you there.

Follow us on Luma to hear about it first:

[[Follow us on Luma]](https://luma.com/studio1) [[Join our Discord]](https://discord.gg/cCbjnxVhzx)

You can also find us on [X](https://x.com/Studio1HQ), [LinkedIn](https://www.linkedin.com/company/studio1hq/) and [Instagram](https://www.instagram.com/studio1_hq/).

Cheers,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-venue",
    "venue",
    "Venue and timings (finalists)",
    "Buildathon 2026 final: venue and timings for 26 Dec",
    `Here's everything you need for the Buildathon 2026 final on 26 Dec.

- Venue: [venue name and address]
- Map: [map link]
- Check-in opens at [check-in time], and demos start at [demo time].
- Bring your laptops and chargers.

If anything changes for your team, just reply to this email.

See you on the 26th,`,
    FINALISTS,
  ),
  buildathonStarter(
    "buildathon-winners",
    "winners",
    "Winners announced (all teams)",
    "Buildathon 2026: meet the winners",
    `Buildathon 2026 is a wrap. Thank you for building with us.

- Winner: [winning team and project]
- 1st runner-up: [1st runner-up team and project]
- 2nd runner-up: [2nd runner-up team and project]

Congratulations to every team that built and shipped. All the details are on ${SITE_LINK}, and we hope to see you at the next one.

Cheers,`,
    REGISTERED,
  ),
  buildathonStarter(
    "buildathon-certificates",
    "certificates",
    "Certificates and Hall of Fame (all teams)",
    "Buildathon 2026 certificates are up 🎓",
    `Thank you for being part of Buildathon 2026! The participation certificates are now up.

If you submitted a project, yours is ready. Enter the email you registered with, then download your certificate or share it.

[[Get your certificate]](${CERTIFICATES})

We've also made a Hall of Fame with the posts you shared on X and LinkedIn. If you posted about your build, go and find yours.

[[See the Hall of Fame]](${HALL_OF_FAME})

Submitted a project but can't find your certificate, or is your name wrong? Write to community@studio1hq.com and we'll fix it.

Cheers,`,
    REGISTERED,
  ),
  ...EVENT_STARTERS,
  {
    key: "custom",
    group: "Other",
    label: "Write your own",
    subject: "",
    body: `Hi {first_name},\n\n\n\nCheers,\n${SIGN_OFF}`,
    section: "Studio1",
    stream: "studio1",
    reason: "You're getting this because you've been in touch with Studio1.",
    sameAs: [],
  },
];

export function starterFor(key: unknown): MailStarter {
  return (
    MAIL_STARTERS.find((starter) => starter.key === key) ??
    MAIL_STARTERS[MAIL_STARTERS.length - 1]
  );
}

/* ------------------------------------------------------------------ CSV */

/**
 * Rows of a CSV file (RFC 4180: quoted cells, "" for a quote inside one,
 * line breaks inside quotes). Commas, semicolons or tabs, whichever the
 * first line uses most. A byte-order mark and blank lines are dropped.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"]
    .map((char) => ({ char, count: firstLine.split(char).length - 1 }))
    .sort((a, b) => b.count - a.count)[0].char;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows
    .map((cells) => cells.map((value) => value.trim()))
    .filter((cells) => cells.some((value) => value !== ""));
}

/** Which columns hold what: indexes into the header row, or null. */
export type ColumnMap = {
  email: number | null;
  name: number | null;
  firstName: number | null;
  lastName: number | null;
};

const squash = (header: string) => header.toLowerCase().replace(/[^a-z]/g, "");

const NOT_A_PERSON = [
  "first",
  "last",
  "team",
  "user",
  "project",
  "college",
  "company",
  "organisation",
  "organization",
  "event",
  "file",
];

/**
 * Guesses the email and name columns from the headers ("Email address",
 * "Full Name", "First name" + "Last name"…). Without an email header, the
 * column whose cells are mostly email addresses.
 */
export function guessColumns(
  header: string[],
  sample: string[][] = [],
): ColumnMap {
  const keys = header.map(squash);
  const find = (test: (key: string) => boolean) => {
    const index = keys.findIndex(test);
    return index >= 0 ? index : null;
  };
  let email = find(
    (key) =>
      key === "email" ||
      key === "emailaddress" ||
      key === "mail" ||
      key === "emailid",
  );
  email ??= find((key) => key.includes("email") || key.includes("mail"));
  if (email === null && sample.length) {
    const scores = header.map(
      (_, column) =>
        sample.filter((row) => isEmailAddress(row[column] ?? "")).length,
    );
    const best = scores.indexOf(Math.max(...scores));
    if (scores[best] > sample.length / 2) email = best;
  }
  const firstName = find(
    (key) => key === "firstname" || key === "first" || key === "givenname",
  );
  const lastName = find(
    (key) =>
      key === "lastname" ||
      key === "last" ||
      key === "surname" ||
      key === "familyname",
  );
  let name = find((key) =>
    [
      "name",
      "fullname",
      "yourname",
      "participantname",
      "participant",
      "teammember",
      "membername",
    ].includes(key),
  );
  // "Participant's name" and the like, never a team, project or college name.
  name ??= find(
    (key) =>
      key.endsWith("name") && !NOT_A_PERSON.some((word) => key.includes(word)),
  );
  return { email, name, firstName, lastName };
}

/** One contact as the import sends it to the server. */
export type ImportContact = {
  email: string;
  name: string;
  fields: Record<string, string>;
  tags?: string[];
};

/** The most tags one person carries, and one import adds. */
export const MAX_TAGS = 30;

/**
 * A tag as stored: letters, digits, spaces and a few marks (no commas,
 * quotes or braces, which would break the array filters), single spaces,
 * at most 48 characters.
 */
export function cleanMailTag(value: unknown) {
  if (typeof value !== "string") return null;
  const tag = value
    .replace(/[^\p{L}\p{N} &+/._'’×:#()-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  return tag || null;
}

export function cleanMailTags(value: unknown) {
  const list = Array.isArray(value) ? value : [];
  return [
    ...new Set(
      list.map(cleanMailTag).filter((tag): tag is string => tag !== null),
    ),
  ].slice(0, MAX_TAGS);
}

/** Tags as a PostgREST array literal, each quoted: {"Past hackathon","HackSpire'26"}. */
export function tagArray(tags: string[]) {
  return `{${tags.map((tag) => `"${tag}"`).join(",")}}`;
}

export type ImportPreview = {
  contacts: ImportContact[];
  /** Rows whose email cell isn't an address we can send to. */
  invalid: { row: number; value: string }[];
  /** Rows repeating an address already earlier in the file. */
  duplicates: number;
};

/**
 * The contacts in a parsed CSV (header row first), with the columns
 * mapped: addresses lowercased and checked, repeats dropped (the first
 * one wins), a name from Name or First + Last, and the other columns kept
 * as fields.
 */
export function contactsFromRows(
  rows: string[][],
  map: ColumnMap,
): ImportPreview {
  const [header = [], ...data] = rows;
  const used = new Set(
    [map.email, map.name, map.firstName, map.lastName].filter(
      (index) => index !== null,
    ),
  );
  const extra = header
    .map((label, index) => ({ label: label.trim().slice(0, 60), index }))
    .filter((column) => !used.has(column.index) && column.label)
    .slice(0, MAX_FIELDS);
  const seen = new Set<string>();
  const contacts: ImportContact[] = [];
  const invalid: ImportPreview["invalid"] = [];
  let duplicates = 0;
  data.forEach((cells, index) => {
    const raw = map.email === null ? "" : (cells[map.email] ?? "");
    const email = raw
      .replace(/^mailto:/i, "")
      .trim()
      .toLowerCase();
    if (!isEmailAddress(email)) {
      invalid.push({ row: index + 2, value: raw.slice(0, 80) });
      return;
    }
    if (seen.has(email)) {
      duplicates += 1;
      return;
    }
    seen.add(email);
    const joined = [map.firstName, map.lastName]
      .map((column) => (column === null ? "" : (cells[column] ?? "")))
      .filter(Boolean)
      .join(" ");
    const name = (map.name !== null ? (cells[map.name] ?? "") : "") || joined;
    const fields: Record<string, string> = {};
    for (const column of extra) {
      const value = (cells[column.index] ?? "").slice(0, MAX_FIELD_LENGTH);
      if (value) fields[column.label] = value;
    }
    contacts.push({ email, name: cleanName(name), fields });
  });
  return { contacts, invalid, duplicates };
}

/** A name as stored: single spaces, at most 200 characters. */
export function cleanName(value: unknown) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, 200)
    : "";
}

/** One imported contact checked again on the server, or null. */
export function cleanImportContact(value: unknown): ImportContact | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const email =
    typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  if (!isEmailAddress(email)) return null;
  const fields: Record<string, string> = {};
  if (
    typeof record.fields === "object" &&
    record.fields !== null &&
    !Array.isArray(record.fields)
  ) {
    for (const [key, item] of Object.entries(
      record.fields as Record<string, unknown>,
    ).slice(0, MAX_FIELDS)) {
      const label = key.trim().slice(0, 60);
      if (label && typeof item === "string" && item.trim())
        fields[label] = item.trim().slice(0, MAX_FIELD_LENGTH);
    }
  }
  return {
    email,
    name: cleanName(record.name),
    fields,
    tags: cleanMailTags(record.tags),
  };
}

/** What Mail pages say before their tables exist. */
export const MAIL_MIGRATION_HINT =
  "Mail needs its tables: run supabase/migrations/20261211170000_mail_contacts_and_campaigns.sql in Supabase.";

/** A campaign's footer line when none is given. */
export const DEFAULT_REASON =
  "You're getting this because you've been in touch with Studio1.";

/* ----------------------------------------------- dashboard lists as sources */

/**
 * The dashboard's own lists whose people can be added to Mail, each with
 * its own tag. Only people
 * who asked to hear from us: everyone on the hackathon waitlist (that's what
 * it's for), registrants and applicants who ticked "email me about future
 * events", and the subscribers.
 */
export const MAIL_SOURCES = {
  waitlist: {
    label: "Hackathon waitlist who want updates",
    tag: "Builder House waitlist",
    table: "hackathon_waitlist",
    filter: {
      review_status: "neq.removed",
      email_updates: "is.true",
    } as Record<string, string>,
  },
  hackathons: {
    label: "Hackathon sign-ups who want updates",
    tag: "Hackathon sign-ups",
    table: "hackathon_registrations",
    filter: { email_updates: "is.true" } as Record<string, string>,
  },
  subscribers: {
    label: "Email subscribers",
    tag: "Subscribers",
    table: "email_subscribers",
    filter: {} as Record<string, string>,
  },
} as const;
export type MailSourceKey = keyof typeof MAIL_SOURCES;

export function isMailSource(value: unknown): value is MailSourceKey {
  return typeof value === "string" && Object.hasOwn(MAIL_SOURCES, value);
}

/* ------------------------------------------------------------- results */

/** How one campaign email ended up, for the results list. */
export type RecipientState =
  | "scheduled"
  | "sent"
  | "delivered"
  | "delayed"
  | "bounced"
  | "complained"
  | "failed"
  | "suppressed"
  | "canceled";

export type CampaignTotals = {
  /** People with the campaign's tags. */
  listed: number;
  /** Emails accepted by Resend for this campaign. */
  sent: number;
  delivered: number;
  bounced: number;
  complained: number;
  /** Left out: unsubscribed, bounced or complained before, or not an address. */
  skipped: number;
  /** Still to go (draft or a send that stopped partway). */
  remaining: number;
};

export function statusLabel(
  status: CampaignStatus,
  scheduledFor: string | null,
  now = Date.now(),
) {
  if (status === "draft") return "Draft";
  if (status === "sending") return "Sending";
  if (scheduledFor && Date.parse(scheduledFor) > now) return "Scheduled";
  return "Sent";
}
