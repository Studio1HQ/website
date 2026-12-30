/**
 * Facts and links in the hackathon brochure (/event-brochure). It is about all
 * our hackathons, not one of them. Links are full addresses, so they also work
 * in the PDF made from the page (scripts/prospectus-pdf.mjs). Run that script
 * again after a change here.
 */

const SITE = "https://www.studio1hq.com";
const BUILDATHON = "https://www.buildathon.studio1hq.com/buildathon-2026";

export const EMAIL = "community@studio1hq.com";
/** A new name with every new PDF: browsers keep /assets files for a day. */
export const PDF = "/assets/prospectus/studio1-hackathon-brochure-2027.pdf";

function mail(subject: string, lines: string[] = []) {
  const body = lines.length
    ? `&body=${encodeURIComponent(lines.join("\n"))}`
    : "";
  return `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}${body}`;
}

export const MAIL = {
  sponsor: mail("Sponsoring a Studio1 hackathon", [
    "Hi Studio1,",
    "",
    "Company:",
    "Product:",
    "What we'd like developers to do with it:",
    "Which hackathon, or when:",
    "",
  ]),
  host: mail("Hosting a hackathon with Studio1", [
    "Hi Studio1,",
    "",
    "Company or college:",
    "Online, in person or both:",
    "When:",
    "What we'd like to get out of it:",
    "",
  ]),
  quote: mail("Quote for a hackathon sponsorship", [
    "Hi Studio1,",
    "",
    "Company:",
    "Tier we're looking at:",
    "What we'd like from it:",
    "",
  ]),
  next: mail("Joining an upcoming Studio1 hackathon"),
  inKind: mail("In-kind support for a Studio1 hackathon"),
  partner: mail("Community partner for a Studio1 hackathon"),
};

/** A link as it is written on paper: the address without "https://www". */
export function written(href: string) {
  return href.startsWith("mailto:")
    ? EMAIL
    : href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}

export const LINKS = {
  site: SITE,
  prospectus: `${SITE}/event-brochure`,
  hackathons: `${SITE}/hackathons`,
  events: `${SITE}/events`,
  caseStudies: `${SITE}/case-studies`,
  community: `${SITE}/community`,
  campus: `${SITE}/community/campus`,
  howWeRanIt: `${SITE}/blog/how-to-host-a-buildathon`,
  call: "https://cal.com/studio1/collab",
  discord: "https://discord.gg/cCbjnxVhzx",
  luma: "https://luma.com/studio1",
  linkedin: "https://www.linkedin.com/company/studio1hq/",
  x: "https://x.com/Studio1HQ",
  instagram: "https://www.instagram.com/studio1_hq/",
  buildathon: BUILDATHON,
  problems: `${BUILDATHON}/problem-statements`,
  rulebook: `${BUILDATHON}/rulebook`,
  leaderboard: `${BUILDATHON}/leaderboard`,
  hallOfFame: `${BUILDATHON}/hall-of-fame`,
  forms: "https://forms.studio1hq.com",
  certificates: "https://certificates.studio1hq.com",
  newYearsHack: "https://www.buildathon.studio1hq.com/",
  builderHouse: "https://builderhouse.studio1hq.com",
  study:
    "https://business.rice.edu/wisdom/peer-reviewed-research/tech-companies-should-sponsor-hackathons",
};

/**
 * Hackathons so far. Our own comes first; for the others, what we did there is
 * what data/hackathon-lineup.ts says (content.test.ts keeps the two the same).
 */
export const OURS = {
  name: "Buildathon 2026",
  dates: "12 to 26 December 2026",
  text: "A week of building online, then one day together in Kolkata to finish it live and demo. Every project had to use the main sponsor’s product, and we checked that before judging.",
  numbers: [
    ["500+", "registrations"],
    ["100+", "projects submitted"],
    ["30+", "teams in the final"],
  ],
} as const;

export const JOINED_HACKATHONS = [
  {
    photo: "aki",
    keep: "50% 35%",
    name: "AKI Hacks",
    role: "Title sponsor",
    when: "Oct 2026",
  },
  {
    photo: "spire",
    keep: "50% 40%",
    name: "Hackspire",
    role: "Talk and mentoring",
    when: "Oct 2026",
  },
  {
    photo: "scee",
    keep: "50% 30%",
    name: "SCEE Hackathon",
    role: "Talk",
    when: "Oct 2026",
  },
  {
    photo: "sync",
    keep: "50% 30%",
    name: "Synchronicity S2",
    role: "With Jadavpur University ACM",
    when: "May 2026",
  },
] as const;

/** Named without a photo. */
export const ALSO_AT_HACKATHONS = [
  "Hacktropica",
  "Hacktoberfest Hack Day Kalyani",
  "BuildX",
  "GDG Hackathon",
  "HackByte 4.0",
  "Hacknovate 7.0",
];

/** How we run a hackathon, from the first call to the report. */
export const STEPS: { title: string; text: string }[] = [
  {
    title: "Plan",
    text: "We write the challenge, the rules and the score sheet with you, and set up the event site.",
  },
  {
    title: "Sign-ups",
    text: "Registration opens. Our Discord, campus clubs and community partners bring the builders.",
  },
  {
    title: "Building starts",
    text: "Teams pick a problem statement or the open track, and build with your product.",
  },
  {
    title: "Halfway check",
    text: "We ask builders where they got stuck, and send you the answers while there’s still time to fix things.",
  },
  {
    title: "Submissions",
    text: "Every project first has to show your product really working. Then the judges score it.",
  },
  {
    title: "Results and final",
    text: "The leaderboard goes public. The top teams demo to the judges, online or in person.",
  },
  {
    title: "After",
    text: "Certificates go out, the winning projects stay online, and you get a written report.",
  },
];

/** The score sheet from our last rule book. The weights are set again for each event. */
export const SCORES = [
  { name: "Depth of product use", share: 30 },
  { name: "Technical execution", share: 20 },
  { name: "Problem and impact", share: 20 },
  { name: "Key moment and demo", share: 15 },
  { name: "Design and creativity", share: 15 },
];

export type Cell = boolean | number;

/**
 * What each tier includes. Tier names are the ones the dashboard uses for
 * sponsors. There are no prices: each event is quoted on its own.
 */
export const TIERS = ["Title", "Gold", "Silver", "Bronze"] as const;

export const TIER_ROWS: {
  group: string;
  rows: { name: string; cells: [Cell, Cell, Cell, Cell] }[];
}[] = [
  {
    group: "Be seen",
    rows: [
      {
        name: "Logo on the event site and in our posts",
        cells: [true, true, true, true],
      },
      {
        name: "Thanked at the opening and closing",
        cells: [true, true, true, true],
      },
      {
        name: "Logo on T-shirts and lanyards",
        cells: [true, true, false, false],
      },
      {
        name: "Your name next to the event’s name",
        cells: [true, false, false, false],
      },
    ],
  },
  {
    group: "Be part of the build",
    rows: [
      {
        name: "Every project has to use your product",
        cells: [true, false, false, false],
      },
      {
        name: "Your own track, written with you",
        cells: [true, true, false, false],
      },
      { name: "A prize in your name", cells: [true, true, true, false] },
      {
        name: "A workshop before building starts",
        cells: [true, true, false, false],
      },
    ],
  },
  {
    group: "Meet the builders",
    rows: [
      { name: "Judges from your team", cells: [2, 1, false, false] },
      { name: "Mentors from your team", cells: [2, 2, 1, false] },
      {
        name: "A table at the in-person final",
        cells: [true, true, false, false],
      },
      {
        name: "Introductions to builders who say yes",
        cells: [true, true, false, false],
      },
    ],
  },
  {
    group: "After the event",
    rows: [
      {
        name: "Product feedback from builders",
        cells: [true, true, true, false],
      },
      {
        name: "A written report after the event",
        cells: [true, true, true, true],
      },
    ],
  },
];
