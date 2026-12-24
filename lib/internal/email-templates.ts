import type { SectionKey } from "@/lib/internal/sections";
import { baseUrl } from "@/lib/site";
import { firstName } from "@/lib/first-name";
import {
  EMAIL_SECTION_NAMES,
  bannerFor,
  bannerPath,
  isEmailPipeline,
  type EmailPipeline,
} from "@/lib/internal/email-banners";

/**
 * Emails the team sends applicants from the dashboard, and the paper-theme
 * layout they're sent in. Pure functions: the composer renders the same
 * HTML for its preview that the server sends.
 */

export const DEFAULT_CALL_URL = "https://cal.com/studio1/collab";

export type EmailTemplate = {
  key: string;
  label: string;
  /** Where the composer lists it. */
  group: TemplateGroup;
  subject: string;
  body: string;
  /** Show the "Book a call" button by default. */
  call: boolean;
  /** Offer to move the entry to this status when sending. */
  status?: string;
};

export const TEMPLATE_GROUPS = ["Move forward", "Follow up", "Close out", "Other"] as const;
export type TemplateGroup = (typeof TEMPLATE_GROUPS)[number];

const SIGN_OFF = "{sender}\nStudio1";

const CUSTOM: EmailTemplate = {
  key: "custom",
  label: "Write your own",
  group: "Other",
  subject: "",
  body: `Hi {first_name},\n\n\n\n${SIGN_OFF}`,
  call: false,
};

/**
 * The emails the team sends by hand, per pipeline. {first_name}, {program}
 * (the role, cohort or event) and {sender} are filled in; everything stays
 * editable in the composer before it goes. Templates with `call` say "the
 * button below", which is where renderEmail puts the Book a call button.
 */
export const EMAIL_TEMPLATES: Partial<Record<SectionKey, EmailTemplate[]>> = {
  jobs: [
    {
      key: "shortlist",
      label: "Selected for next round",
      group: "Move forward",
      subject: "You're through to the next round for {program}",
      body: `Hi {first_name},\n\nGood news: your application for the {program} role stood out, and you're on our shortlist.\n\nWe're finishing the last few reviews now. We'll be in touch within a week with the next step, which is usually a short call with the team.\n\nThanks for your patience.\n\n${SIGN_OFF}`,
      call: false,
      status: "shortlisted",
    },
    {
      key: "invite",
      label: "Book a call",
      group: "Move forward",
      subject: "Next step for the {program} role at Studio1",
      body: `Hi {first_name},\n\nThanks for applying for the {program} role at Studio1. We enjoyed reading your application and would like to talk.\n\nPick a time that suits you with the button below. The call takes about 30 minutes.\n\nIf none of the times work, reply to this email and we'll find another.\n\n${SIGN_OFF}`,
      call: true,
      status: "interviewing",
    },
    {
      key: "next-round",
      label: "Book the next round",
      group: "Move forward",
      subject: "Next round for the {program} role",
      body: `Hi {first_name},\n\nThanks for the conversation. We'd like to take things further.\n\nThe next round is a 45-minute call with our founders. We'll talk through how you'd approach the first few months in the {program} role and answer your questions about Studio1. Pick a time with the button below.\n\n${SIGN_OFF}`,
      call: true,
      status: "interviewing",
    },
    {
      key: "offer",
      label: "Offer",
      group: "Move forward",
      subject: "An offer to join Studio1 as {program}",
      body: `Hi {first_name},\n\nWe'd love you to join Studio1 as our {program}.\n\nWe'll send the written offer separately. Book a call with the button below and we'll go through it together and answer anything you'd like to know.\n\nWe're excited about working with you.\n\n${SIGN_OFF}`,
      call: true,
      status: "offer",
    },
    {
      key: "welcome",
      label: "Welcome aboard",
      group: "Move forward",
      subject: "Welcome to Studio1",
      body: `Hi {first_name},\n\nWelcome to Studio1! We're really glad you're joining us as {program}.\n\nBefore your start date we'll send:\n\n- your first-week plan\n- access to the tools we use\n- who you'll be working with day to day\n\nIf anything comes up before then, reply to this email.\n\n${SIGN_OFF}`,
      call: false,
      status: "hired",
    },
    {
      key: "remind",
      label: "Reminder to book",
      group: "Follow up",
      subject: "Still keen to talk about {program}?",
      body: `Hi {first_name},\n\nJust checking in: we'd still love to talk with you about the {program} role.\n\nIf you're still interested, pick a time with the button below. If your plans have changed, a quick reply lets us know.\n\n${SIGN_OFF}`,
      call: true,
    },
    {
      key: "more-info",
      label: "Need more info",
      group: "Follow up",
      subject: "A few questions about your application for {program}",
      body: `Hi {first_name},\n\nThanks for applying for the {program} role. Before we take your application further, could you reply with:\n\n- a link to a piece of work you led from start to finish\n- the results it got, in numbers if you have them\n- when you could start\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "decline",
      label: "Rejected",
      group: "Close out",
      subject: "Your application for {program} at Studio1",
      body: `Hi {first_name},\n\nThank you for applying for the {program} role and for the time you put into it.\n\nWe've decided not to move forward with your application this time. We had many strong applicants, and this isn't a judgement on your future work.\n\nWe'll let you know when new roles open up.\n\n${SIGN_OFF}`,
      call: false,
      status: "rejected",
    },
    {
      key: "decline-after-call",
      label: "Rejected after a call",
      group: "Close out",
      subject: "Your application for {program}",
      body: `Hi {first_name},\n\nThank you for taking the time to talk with us about the {program} role. We enjoyed the conversation.\n\nAfter a lot of thought, we've decided to go with someone whose experience is closer to what we need right now. It was a hard call.\n\nWe'd be glad to stay in touch, and we'll let you know when a role that fits comes up.\n\n${SIGN_OFF}`,
      call: false,
      status: "rejected",
    },
    CUSTOM,
  ],
  cohort: [
    {
      key: "shortlist",
      label: "Selected for a chat",
      group: "Move forward",
      subject: "Next step for the Studio1 {program}",
      body: `Hi {first_name},\n\nThanks for applying to the Studio1 {program}. Your application stood out, and we'd like a short chat before we confirm places.\n\nPick a time with the button below. It takes about 20 minutes.\n\n${SIGN_OFF}`,
      call: true,
      status: "shortlisted",
    },
    {
      key: "accept",
      label: "Approved",
      group: "Move forward",
      subject: "You're in: Studio1 {program}",
      body: `Hi {first_name},\n\nGood news: you're in the Studio1 {program}.\n\nBook a short onboarding call with the button below and we'll walk you through the first week, the projects and how we work together.\n\nWelcome aboard.\n\n${SIGN_OFF}`,
      call: true,
      status: "accepted",
    },
    {
      key: "remind",
      label: "Reminder to book",
      group: "Follow up",
      subject: "Still keen on the Studio1 {program}?",
      body: `Hi {first_name},\n\nJust checking in: we'd still love a quick chat about the Studio1 {program}.\n\nPick a time with the button below, or reply if your plans have changed.\n\n${SIGN_OFF}`,
      call: true,
    },
    {
      key: "waitlist",
      label: "Waitlisted",
      group: "Close out",
      subject: "You're on the waitlist for the Studio1 {program}",
      body: `Hi {first_name},\n\nThanks for applying to the Studio1 {program}. We had more strong applicants than places, so you're on our waitlist for now.\n\nIf a place opens up, you'll be the first to hear.\n\n${SIGN_OFF}`,
      call: false,
      status: "waitlisted",
    },
    {
      key: "decline",
      label: "Rejected",
      group: "Close out",
      subject: "Your application to the Studio1 {program}",
      body: `Hi {first_name},\n\nThank you for applying to the Studio1 {program}.\n\nWe couldn't offer you a place this time. We had far more strong applicants than spots, and we'd love to see you apply again.\n\n${SIGN_OFF}`,
      call: false,
      status: "rejected",
    },
    CUSTOM,
  ],
  hackathons: [
    {
      key: "confirm",
      label: "Approved",
      group: "Move forward",
      subject: "You're in for {program}",
      body: `Hi {first_name},\n\nYou're confirmed for {program}. We'll send the schedule, the brief and the joining details before the start.\n\nIf you have questions, reply to this email.\n\n${SIGN_OFF}`,
      call: false,
      status: "confirmed",
    },
    {
      key: "off-waitlist",
      label: "Approved from waitlist",
      group: "Move forward",
      subject: "A spot opened up: you're in for {program}",
      body: `Hi {first_name},\n\nGood news: a spot opened up and you're now confirmed for {program}.\n\nWe'll send the schedule, the brief and the joining details before the start. If you can no longer take part, reply so we can offer the spot to someone else.\n\n${SIGN_OFF}`,
      call: false,
      status: "confirmed",
    },
    {
      key: "reminder",
      label: "Event reminder",
      group: "Follow up",
      subject: "{program} starts soon",
      body: `Hi {first_name},\n\n{program} starts soon. Before then, please have ready:\n\n- your GitHub account, for submitting your project\n- your team, if you're joining one\n- an idea of the track you'll build for\n\nIf you can no longer take part, reply so we can give your spot to someone on the waitlist.\n\n${SIGN_OFF}`,
      call: false,
    },
    // The email plan (lib/internal/hackathon-plan.ts): one per step. Parts
    // in [brackets] are for the sender to fill in; the dialogs won't send
    // until they're gone.
    {
      key: "week-before",
      label: "One week to go",
      group: "Follow up",
      subject: "One week to go: {program}",
      body: `Hi {first_name},\n\n{program} starts in a week, and you're confirmed.\n\nTo be ready on day one:\n\n- read the brief and the rules on the event page\n- finish the pre-hack tasks listed there\n- sort out your team, or reply if you're still looking for one\n\nIf you can no longer take part, reply so we can give your spot to someone on the waitlist.\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "day-before",
      label: "Starts tomorrow",
      group: "Follow up",
      subject: "{program} starts tomorrow",
      body: `Hi {first_name},\n\n{program} starts tomorrow. Here's what you need:\n\n- Where: [venue address, or the link to join]\n- When: [start time]\n- Bring: [laptop, charger, ID]\n\nWe'll share the kickoff link and the brief at the start. See you there.\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "kickoff",
      label: "Kickoff",
      group: "Follow up",
      subject: "{program} is live",
      body: `Hi {first_name},\n\n{program} has started. Everything you need:\n\n- Kickoff and stream: [link]\n- Brief and tracks: [link]\n- Where to ask for help: [Discord or channel link]\n\nSubmissions close on [date and time]. Good luck, and have fun building.\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "deadline",
      label: "Submissions close soon",
      group: "Follow up",
      subject: "Submissions for {program} close soon",
      body: `Hi {first_name},\n\nA reminder that submissions for {program} close on [date and time].\n\nTo submit, you'll need:\n\n- your repository link\n- a short demo video\n- the track you're building for\n\nSubmit here: [submission link]. If you're stuck, reply to this email.\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "results",
      label: "Results and thanks",
      group: "Follow up",
      subject: "{program}: the results",
      body: `Hi {first_name},\n\nThank you for building at {program}. The judges have picked the winners: [winners, and the link to the announcement].\n\nWe'd love to hear how it went for you: [feedback form link]. It takes two minutes and shapes the next one.\n\nWe hope to see you at the next Studio1 hackathon.\n\n${SIGN_OFF}`,
      call: false,
    },
    {
      key: "waitlist",
      label: "Waitlisted",
      group: "Close out",
      subject: "You're on the waitlist for {program}",
      body: `Hi {first_name},\n\nThanks for registering for {program}. We're at capacity, so you're on the waitlist for now. We'll email you as soon as a spot opens up.\n\n${SIGN_OFF}`,
      call: false,
      status: "waitlisted",
    },
    {
      key: "decline",
      label: "Rejected",
      group: "Close out",
      subject: "Your registration for {program}",
      body: `Hi {first_name},\n\nThanks for registering for {program}. We couldn't offer you a spot this time: we had far more registrations than places.\n\nWe run events regularly, and we'd love to see you at the next one.\n\n${SIGN_OFF}`,
      call: false,
      status: "rejected",
    },
    CUSTOM,
  ],
  // Studio1 Across the Campus (/community/campus): communities asking for support.
  // We support mostly with people and resources; "Support without funding"
  // answers funding requests kindly.
  campus: [
    {
      key: "call",
      label: "Set up a call",
      group: "Move forward",
      subject: "Studio1 Across the Campus: let's talk about {program}",
      body: `Hi {first_name},\n\nThanks for telling us about {program} and the event you're planning. We'd like to hear more.\n\nCould you pick a time for a short call with our community team, using the button below? We'd love to hear more about your community and the event, and share how we could help.\n\n${SIGN_OFF}`,
      call: true,
      status: "in_talks",
    },
    {
      key: "in-kind",
      label: "Support without funding",
      group: "Move forward",
      subject: "How Studio1 can help {program}",
      body: `Hi {first_name},\n\nThanks for applying with {program}. We usually support events with people and resources rather than funding, and we'd love to help with yours. Here's what we can bring:\n\n- [what Studio1 can give: speaker, mentors, swag, promotion, sponsor intros]\n\nIf that sounds good, reply to this email and we'll plan the details together.\n\n${SIGN_OFF}`,
      call: false,
      status: "in_talks",
    },
    {
      key: "accept",
      label: "Support confirmed",
      group: "Move forward",
      subject: "Studio1 is supporting {program}",
      body: `Hi {first_name},\n\nGood news: Studio1 will support your event. Here's what we'll bring:\n\n- [what Studio1 will provide]\n\nAnd how we'll partner, as we discussed:\n\n- [what you agreed: a talk slot, partner logo, a post, a recap]\n\nNext steps: [dates, who to contact, what to send us]. Reply to this email with any questions.\n\n${SIGN_OFF}`,
      call: false,
      status: "accepted",
    },
    {
      key: "more-info",
      label: "Need more details",
      group: "Follow up",
      subject: "A few questions about {program}",
      body: `Hi {first_name},\n\nThanks for applying with {program}. Before we decide, could you tell us a little more?\n\n- [your question]\n\nReply to this email and we'll pick it up from there.\n\n${SIGN_OFF}`,
      call: false,
      status: "reviewing",
    },
    {
      key: "not-now",
      label: "Not this time",
      group: "Close out",
      subject: "Your Studio1 Across the Campus application",
      body: `Hi {first_name},\n\nThanks for applying with {program}. We can't support this event: [the reason, e.g. the dates clash with another event we're running].\n\nWe'd still like to work with your community. Apply again for your next event, and we'll take another look.\n\n${SIGN_OFF}`,
      call: false,
      status: "on_hold",
    },
    {
      key: "decline",
      label: "Rejected",
      group: "Close out",
      subject: "Your Studio1 Across the Campus application",
      body: `Hi {first_name},\n\nThanks for applying with {program}. After reading it, we can't support this event. We get more requests than we can take on, so we pick the ones where our help fits best.\n\nYou're welcome to apply again for a future event.\n\n${SIGN_OFF}`,
      call: false,
      status: "rejected",
    },
    CUSTOM,
  ],
  // Builder House waitlist (/api/hackathons/waitlist): one email when registrations open.
  waitlist: [
    {
      key: "registrations-open",
      label: "Registrations are open",
      group: "Move forward",
      subject: "Registrations are open for {program}",
      body: `Hi {first_name},\n\nGood news: registrations for {program} are now open. You're getting this first because you joined the waitlist.\n\nRegister here: [registration link]\n\n- When: [dates]\n- Where: [venue]\n- Register by: [closing date]\n\nSpots are limited, so register soon. If you have a question, reply to this email.\n\n${SIGN_OFF}`,
      call: false,
      status: "notified",
    },
    // Buildathon 2026 (www.buildathon.studio1hq.com), offered while Builder House is still to come.
    // Opens with the Buildathon banner (public/email/buildathon-2026.png), linked to the form.
    {
      key: "buildathon-invite",
      label: "Buildathon invite",
      group: "Other",
      subject: "While you wait for Builder House: a quick buildathon this December",
      body: `Hi {first_name},\n\nThanks a lot for joining the Builder House waitlist. We're still putting it together, and you'll be one of the first to hear when registrations open.\n\nMeanwhile, we're running something smaller this month: Buildathon 2026 by Studio1. It's a free hackathon for teams of two, partly online and partly in person.\n\n- Online round, 12–19 Dec: build an open-source project from anywhere and submit it by 19 Dec.\n- Final day, 26 Dec: shortlisted teams build and demo live. We'll share the venue soon.\n- Over ₹20K worth of prizes, credits and swag.\n\nIf you'd like to join, register your team here: [Register for Buildathon](https://forms.gle/XpffuAsXmFkRS7FW7)\n\nAll the details are on [the Buildathon site](https://www.buildathon.studio1hq.com), and you can say hello on [our Discord](https://discord.gg/cCbjnxVhzx).\n\nIt's completely optional, and your place on the Builder House waitlist stays as it is. If you have any questions, just reply to this email.\n\nCheers,\n${SIGN_OFF}`,
      call: false,
    },
    CUSTOM,
  ],
  // Sponsors and community partners (/api/hackathons/partners).
  partners: [
    {
      key: "call",
      label: "Set up a call",
      group: "Move forward",
      subject: "Partnering on {program}: let's talk",
      body: `Hi {first_name},\n\nThanks for reaching out about partnering on {program}. We'd like to hear more.\n\nCould you pick a time for a short call with our team, using the button below? We'll go through what you have in mind and how we could work together.\n\n${SIGN_OFF}`,
      call: true,
      status: "in_talks",
    },
    {
      key: "more-info",
      label: "Need more details",
      group: "Follow up",
      subject: "A few questions about partnering on {program}",
      body: `Hi {first_name},\n\nThanks for reaching out about partnering on {program}. Before we go further, could you tell us a little more?\n\n- [your question]\n\nReply to this email and we'll pick it up from there.\n\n${SIGN_OFF}`,
      call: false,
      status: "contacted",
    },
    {
      key: "decline",
      label: "Not this time",
      group: "Close out",
      subject: "Partnering on {program}",
      body: `Hi {first_name},\n\nThanks for reaching out about partnering on {program}. We can't take it forward this time: [the reason, e.g. the sponsor slots are full].\n\nWe run events regularly, and we'd be glad to hear from you again for the next one.\n\n${SIGN_OFF}`,
      call: false,
      status: "declined",
    },
    CUSTOM,
  ],
};

/** The forms that send an automatic confirmation when someone submits. */
export type FormKey = "jobs" | "hackathons" | "cohort" | "campus" | "waitlist" | "partners";

/** `sent_by` in internal_email_log for emails nobody sent by hand. */
export const AUTOMATIC_SENDER = "automatic";

/** One light "while you wait" line per form: applicants, not clients. */
const WHILE_YOU_WAIT: Record<"jobs" | "cohort" | "hackathons" | "campus", string> = {
  jobs: `While you wait, have a read of [our blog](${baseUrl}/blog), or see our other [open roles](${baseUrl}/careers).`,
  cohort: `While you wait, have a read of [our blog](${baseUrl}/blog), or pick up an issue in [our open-source projects](${baseUrl}/oss).`,
  hackathons: `While you wait, you could warm up on [our open-source projects](${baseUrl}/oss).`,
  campus: `While you wait, see the [meetups and hackathons we've been part of](${baseUrl}/community).`,
};

/**
 * The email each form sends as soon as it saves an entry (lib/confirmation-email.ts).
 * Not in the dashboard composer: nobody picks these, they go out on their own.
 */
export const CONFIRMATION_EMAILS: Record<FormKey, { subject: string; body: string }> = {
  jobs: {
    subject: "We've received your application for {program}",
    body: `Hi {first_name},\n\nThanks a lot for applying for the {program} role at Studio1. One of our team members will review your application shortly, and we'll get back to you as soon as we can.\n\n${WHILE_YOU_WAIT.jobs}\n\nIf you have a question before then, reply to this email.\n\nThe Studio1 team`,
  },
  cohort: {
    subject: "We've received your application to the Studio1 {program}",
    body: `Hi {first_name},\n\nThanks a lot for applying to the Studio1 {program}. One of our team members will review your application shortly, and we'll email you as soon as we've decided.\n\n${WHILE_YOU_WAIT.cohort}\n\nIf you have a question before then, reply to this email.\n\nThe Studio1 team`,
  },
  hackathons: {
    subject: "We've received your registration for {program}",
    body: `Hi {first_name},\n\nThanks a lot for registering for {program}. One of our team members will review your registration shortly, and we'll email you to confirm your spot. The schedule, the brief and the joining details follow before the start.\n\n${WHILE_YOU_WAIT.hackathons}\n\nIf you have a question before then, reply to this email.\n\nThe Studio1 team`,
  },
  campus: {
    subject: "We've received your Studio1 Across the Campus application",
    // No {program}: it would be the community name the applicant typed, and
    // this goes out before anyone has checked the address or the entry.
    body: `Hi {first_name},\n\nThanks for applying to Studio1 Across the Campus. Our community team reads every application and will be in touch soon to learn more.\n\nGood to know: we usually support events with people and resources, like talks, mentors, swag, promotion and introductions to devtool teams. Financial support is something we can offer only now and then.\n\n${WHILE_YOU_WAIT.campus}\n\nIf you have a question before then, reply to this email.\n\nThe Studio1 team`,
  },
  // {program} is the event's name from the site's own list (lib/hackathon-forms.ts),
  // never text the person typed.
  waitlist: {
    subject: "You're on the {program} waitlist",
    body: `Hi {first_name},\n\nThanks for joining the {program} waitlist. Registrations aren't open yet. We'll email you the moment they open, along with the dates and venue.\n\nThere's nothing else you need to do for now.\n\nThe Studio1 team`,
  },
  partners: {
    subject: "Thanks for reaching out about {program}",
    body: `Hi {first_name},\n\nThanks for getting in touch about partnering on {program}. We've got your note, and someone from the Studio1 team will reply within a few working days.\n\nIf there's anything you'd like to add, just reply to this email.\n\nThe Studio1 team`,
  },
};

export type EmailVars = { first_name: string; program: string; sender: string };

/** Sample details the template previews and test sends are filled with. */
export const SAMPLE_VARS: Record<FormKey, { first_name: string; program: string }> = {
  jobs: { first_name: "Priya", program: "Growth Lead" },
  cohort: { first_name: "Priya", program: "DevRel Cohort 01" },
  hackathons: { first_name: "Priya", program: "the Studio1 Hackathon" },
  campus: { first_name: "Priya", program: "GDG on Campus JU" },
  waitlist: { first_name: "Priya", program: "Builder House 2027" },
  partners: { first_name: "Priya", program: "Builder House 2027" },
};

/** A pipeline's emails as the templates page lists them: the automatic confirmation first. */
export function templatesFor(pipeline: FormKey): (Omit<EmailTemplate, "group"> & { group: string; automatic?: boolean })[] {
  const confirmation = CONFIRMATION_EMAILS[pipeline];
  return [
    {
      key: "confirmation",
      label: "We've received it",
      group: "Automatic",
      subject: confirmation.subject,
      body: confirmation.body,
      call: false,
      automatic: true,
    },
    ...(EMAIL_TEMPLATES[pipeline] ?? []),
  ];
}

/**
 * Fills {first_name}, {program} and {sender}. Square brackets are dropped
 * from the values, so a stored name can never form a [label](url) link.
 */
export function fillTemplate(text: string, vars: EmailVars) {
  return text.replace(/\{(first_name|program|sender)\}/g, (_, key: keyof EmailVars) =>
    vars[key].replace(/[[\]]/g, ""),
  );
}

/**
 * The name a teammate signs emails with, from their address:
 * "priya.sharma@studio1hq.com" → "Priya". The one rule for the composer,
 * the bulk dialog, the templates page and the server, so a preview and the
 * email that goes out always agree.
 */
export function senderName(staffEmail: string) {
  const name = firstName(staffEmail.split("@")[0].replace(/[._+-]+/g, " "));
  return name === "there" ? "Studio1" : name;
}

/**
 * The template a dashboard email says it was written from, checked against
 * the pipeline's own list: the key picks the header image and is saved in
 * the email log, so it never comes straight from the browser. Nothing sent
 * means "custom"; an unknown pipeline or key gives null.
 */
export function composerTemplate(pipeline: unknown, key: unknown): { pipeline: EmailPipeline; key: string } | null {
  if (!isEmailPipeline(pipeline)) return null;
  const wanted = key === undefined || key === null ? "custom" : key;
  const found = (EMAIL_TEMPLATES[pipeline] ?? []).find((template) => template.key === wanted);
  return found ? { pipeline, key: found.key } : null;
}

/**
 * Parts of a message still waiting to be filled in: "[start time]", not a
 * Markdown link's "[text](url)". A button still waiting for its link,
 * "[[Register now]]([registration link])", counts as the link only. The
 * dialogs won't send while there are any.
 */
export function unfilledParts(text: string) {
  return [...text.replace(BUTTON, "").matchAll(/\[([^\]\n]{2,80})\](?!\(|\]\(\[)/g)].map((match) => match[1]);
}

/** The footer line saying why someone got the email. */
export function reasonFor(form: string, program: string) {
  // Fixed wording: a campus entry's program is text the applicant typed.
  if (form === "campus") return "You're getting this because you applied to Studio1 Across the Campus.";
  if (form === "waitlist") return "You're getting this because you joined the Studio1 hackathon waitlist.";
  if (form === "partners") return "You're getting this because you reached out to Studio1 about partnering on a hackathon.";
  return `You're getting this because you ${form === "hackathons" ? "registered for" : "applied for"} ${program} at Studio1.`;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Studio1 Sans where the mail app loads web fonts (Apple Mail, iOS), else the system face. */
const FONT = "'Studio1 Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

/* Paper palette (lib/paper.ts), spelled out for email clients. */
const INK = "#141414";
const BODY = "#38342f";
const MUTED = "#7d766d";
const FAINT = "#a59e94";
const PAPER = "#f4efe7";
const CELL = "#fbf9f5";
const HAIRLINE = "#e6e0d6";
const PRINT = "#f97316";

/** [label](https://…) links, the only markup a body supports besides "- " lists and buttons. */
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
/** [[label]](https://…) is a button, when a paragraph holds nothing else (else a plain link). */
const BUTTON = /\[\[([^\]\n]+)\]\]\((https?:\/\/[^\s)]+)\)/g;
const BUTTON_ROW = /^\s*(?:\[\[[^\]\n]+\]\]\(https?:\/\/[^\s)]+\)\s*)+$/;

/**
 * For text that came from outside (an emailed invoice's subject, a comment,
 * a post title): takes the [ ] ( ) out so it can't turn into a link in a
 * Studio1 email.
 */
export function withoutLinks(text: string) {
  return text.replace(/[\[\]()]/g, " ").replace(/[ \t]{2,}/g, " ").trim();
}

function inlineHtml(source: string) {
  const text = source.replace(BUTTON, "[$1]($2)");
  let html = "";
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    html += escapeHtml(text.slice(last, match.index));
    html += `<a href="${escapeHtml(match[2])}" target="_blank" style="color:#141414;font-weight:600;text-decoration:underline;text-decoration-color:#f97316;text-underline-offset:3px;">${escapeHtml(match[1])}</a>`;
    last = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
}

/**
 * One pill of a button row: the first is ink like the "Book a call" button,
 * the rest are outlined, each with the orange arrow. Inline blocks, so a
 * row wraps on a phone.
 */
function buttonHtml(label: string, url: string, primary: boolean) {
  const look = primary
    ? `background:${INK};color:${PAPER};border:1px solid ${INK};`
    : `background:${CELL};color:${INK};border:1px solid ${INK};`;
  return `<a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;margin:0 8px 10px 0;padding:5px 5px 5px 20px;font:500 15px/36px ${FONT};${look}text-decoration:none;border-radius:999px;">${escapeHtml(label)}&nbsp;&nbsp;&nbsp;<span style="display:inline-block;width:36px;height:36px;border-radius:999px;background:${PRINT};color:#ffffff;text-align:center;font:600 17px/36px ${FONT};vertical-align:middle;">&#8599;</span></a>`;
}

/**
 * The paper layout, as on studio1hq.com: grainy cream paper, an "01 — Careers"
 * index line, the paper header image (lib/internal/email-banners.ts), then
 * the message on an off-white card with a hairline ring and 6px corners,
 * numbered bullets with print-orange squares, and the ink pill button with
 * the orange arrow. Tables and inline styles, for email clients.
 *
 * Bodies are plain text: blank lines split paragraphs, a paragraph whose
 * lines all start with "- " is a list, a one-line paragraph starting with
 * "## " is a small section heading (reports), [label](https://…) is a
 * link, and a paragraph of only [[label]](https://…) items is a row of
 * buttons.
 */
export function renderEmail({
  body,
  call,
  reason,
  unsubscribeUrl,
  banner,
  program,
  siteUrl = "https://www.studio1hq.com",
  assetBase,
  section: sectionName,
  hideBanner = false,
}: {
  body: string;
  call?: { label: string; url: string } | null;
  reason: string;
  unsubscribeUrl?: string | null;
  /** Which header to show; without it, a "A note from Studio1." header. */
  banner?: { pipeline: EmailPipeline; template: string };
  /** The role, cohort or event, shown on the index line. */
  program?: string;
  siteUrl?: string;
  /** Where images and fonts load from; "" in dashboard previews (this server). */
  assetBase?: string;
  /** The index line's name ("01 — Payroll"), for emails outside the pipelines. */
  section?: string;
  /** Leaves out the header image: team and payment emails have none. */
  hideBanner?: boolean;
}) {
  const assets = assetBase ?? siteUrl;
  const pipeline = banner?.pipeline ?? "jobs";
  const header = bannerFor(pipeline, banner?.template ?? "custom");
  const section = sectionName ?? (banner ? EMAIL_SECTION_NAMES[pipeline] : "Studio1");

  const blocks = body.trim().split(/\n{2,}/);
  const html_blocks = blocks.map((block) => {
    const lines = block.split("\n");
    if (lines.length === 1 && lines[0].startsWith("## ")) {
      // The site's index-line style: small, medium weight, on a hairline.
      return `<p style="margin:14px 0 14px;padding:0 0 8px;border-bottom:1px solid ${HAIRLINE};font:500 12px/20px ${FONT};letter-spacing:0.04em;text-transform:uppercase;color:${MUTED};">${escapeHtml(lines[0].slice(3))}</p>`;
    }
    if (BUTTON_ROW.test(block)) {
      const buttons = [...block.matchAll(BUTTON)].map((match, index) => buttonHtml(match[1], match[2], index === 0));
      return `<div style="margin:4px 0 16px;">${buttons.join("")}</div>`;
    }
    if (!lines.every((line) => line.startsWith("- "))) {
      return `<p style="margin:0 0 18px;font:15.5px/1.7 ${FONT};color:${BODY};">${lines.map(inlineHtml).join("<br>")}</p>`;
    }
    const items = lines
      .map(
        (line, index) =>
          `<tr><td width="30" valign="top" style="padding:0 0 12px;font:500 12px/26px ${FONT};color:${FAINT};">${String(index + 1).padStart(2, "0")}</td><td width="20" valign="top" style="padding:9px 0 12px;"><div style="width:8px;height:8px;background:${PRINT};font-size:0;line-height:0;">&nbsp;</div></td><td valign="top" style="padding:0 0 12px;font:15.5px/1.7 ${FONT};color:${BODY};">${inlineHtml(line.slice(2))}</td></tr>`,
      )
      .join("");
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 10px;">${items}</table>`;
  });

  // The button goes after the paragraph that mentions it ("…with the button
  // below"), else after the second paragraph, where the ask usually is.
  const mention = blocks.findIndex((block) => /\bbutton\b/i.test(block));
  const buttonAt = mention >= 0 ? mention + 1 : Math.min(2, html_blocks.length);
  const button = call
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;"><tr><td style="border-radius:999px;background:${INK};">
<a href="${escapeHtml(call.url)}" target="_blank" style="display:inline-block;padding:6px 6px 6px 22px;font:500 15px/36px ${FONT};color:${PAPER};text-decoration:none;border-radius:999px;">${escapeHtml(call.label)}&nbsp;&nbsp;&nbsp;<span style="display:inline-block;width:36px;height:36px;border-radius:999px;background:${PRINT};color:#ffffff;text-align:center;font:600 17px/36px ${FONT};vertical-align:middle;">&#8599;</span></a>
</td></tr></table>`
    : "";
  const content = html_blocks
    .map((html, index) => (index === buttonAt - 1 ? html + button : html))
    .join("");

  const link = (href: string, label: string) =>
    `<a href="${escapeHtml(href)}" style="color:${MUTED};text-decoration:underline;text-decoration-color:${HAIRLINE};">${label}</a>`;
  const footer = [
    escapeHtml(reason),
    unsubscribeUrl ? link(unsubscribeUrl, "Unsubscribe from Studio1 updates") : "",
  ]
    .filter(Boolean)
    .join(" ");

  const fonts = `@font-face{font-family:'Studio1 Sans';font-weight:400;src:url('${assets}/brand/design-system/fonts/Studio1Sans-Regular.woff2') format('woff2');}@font-face{font-family:'Studio1 Sans';font-weight:500;src:url('${assets}/brand/design-system/fonts/Studio1Sans-Medium.woff2') format('woff2');}`;

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(hideBanner ? section : header.banner.title)}</title><style>${fonts}a{color:${INK};}</style></head>
<body style="margin:0;padding:0;background:${PAPER};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" background="${escapeHtml(assets)}/email/grain.png" style="background:${PAPER} url('${escapeHtml(assets)}/email/grain.png') repeat;"><tr><td align="center" style="padding:32px 12px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
<tr><td style="padding:0 2px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="font:500 13px/20px ${FONT};color:${INK};"><span style="color:${PRINT};">01</span>&nbsp;&nbsp;<span style="color:${FAINT};">&mdash;</span>&nbsp;&nbsp;${escapeHtml(section)}</td>
<td align="right" style="font:13px/20px ${FONT};color:${MUTED};">${escapeHtml(program ?? "studio1hq.com")}</td>
</tr></table>
</td></tr>
${hideBanner ? "" : `<tr><td style="padding:0 0 8px;"><a href="${escapeHtml(header.banner.href ?? siteUrl)}" style="text-decoration:none;"><img src="${escapeHtml(assets)}${header.banner.image ?? bannerPath(header.key)}" width="600" alt="${escapeHtml(header.banner.title)}" style="display:block;width:100%;max-width:600px;height:auto;border:1px solid ${HAIRLINE};border-radius:6px;background:${PAPER};"></a></td></tr>`}
<tr><td style="background:${CELL};border:1px solid ${HAIRLINE};border-radius:6px;padding:34px 36px 18px;">
${content}
</td></tr>
<tr><td style="padding:16px 4px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td valign="top" style="font:12px/1.7 ${FONT};color:${MUTED};">${footer}</td>
<td valign="top" align="right" width="120" style="font:500 12px/1.7 ${FONT};">${link(siteUrl, "studio1hq.com")}</td>
</tr></table>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    body.trim().replace(BUTTON, "$1: $2").replace(LINK, "$1 ($2)").replace(/^## (.+)$/gm, (_, heading: string) => heading.toUpperCase()),
    call ? `${call.label}: ${call.url}` : "",
    "--",
    reason,
    unsubscribeUrl ? `Unsubscribe from Studio1 updates: ${unsubscribeUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return { html, text };
}
