/**
 * What /hackathons shows: the hackathons Studio1 hosts, the ones it has
 * joined, and client work that included one.
 *
 * To announce a hackathon, add it to LINEUP. With dates it sits under "Coming
 * up" until its last day (IST) is over, then moves to "What we've hosted" by
 * itself; without dates it stays under "Coming up". Fill in `results` once the
 * numbers are public.
 */

export type LineupPhoto = { src: string; alt: string };

export type LineupEvent = {
  slug: string;
  name: string;
  summary: string;
  /** First and last day, "YYYY-MM-DD" in IST. Left out until announced. */
  startDate?: string;
  endDate?: string;
  /** The dates as written on the card. */
  dates: string;
  place: string;
  /** Who builds: alone, in twos, in teams. */
  teams: string;
  cover: LineupPhoto;
  /** The event's own site. */
  href: string;
  /** The button on its card while it's coming up. */
  action: string;
  results?: {
    stats: { value: string; label: string }[];
    /** Prize giving. The photos aren't matched to the places below. */
    photos: LineupPhoto[];
    final: string;
    winners: { place: string; team: string; project: string }[];
    winnersHref: string;
    /** The post on how it was run. */
    story?: string;
  };
};

const PHOTOS = "/assets/community/buildathon-2026";
const BUILDATHON = "https://www.buildathon.studio1hq.com/buildathon-2026";

export const LINEUP: LineupEvent[] = [
  {
    slug: "new-years-hack-2027",
    name: "New Year’s Hack 2027",
    summary:
      "Start the year by building. Finish an old project or start a new one, on your own, from anywhere.",
    startDate: "2027-01-16",
    endDate: "2027-01-31",
    dates: "16–31 Jan 2027",
    place: "Online",
    teams: "On your own",
    cover: {
      src: "/assets/hackathons/new-years-hack-cover.webp",
      alt: "New Year’s Hack 2027 by Studio1: the title beside a snowy mountain printed in white on blue",
    },
    href: "https://www.buildathon.studio1hq.com/",
    action: "RSVP",
  },
  {
    // Runs on its own site. Keep track names and prize amounts out of here
    // until they're revealed there.
    slug: "builder-house-27",
    name: "Builder House ’27",
    summary:
      "For people who ship: 48 hours of building online, then a 12-hour final in person.",
    dates: "Dates coming soon",
    place: "Online, then Kolkata",
    teams: "Teams of 2 to 4",
    cover: {
      src: "/assets/hackathons/builder-house.webp",
      alt: "The Builder House ’27 site: the title over a pixel-art Earth, planets and an astronaut",
    },
    href: "https://builderhouse.studio1hq.com",
    action: "Join the waitlist",
  },
  {
    slug: "buildathon-2026",
    name: "Buildathon 2026",
    summary:
      "A week of building online, then one day together in Kolkata to finish it live and demo. Every project had to use the sponsor’s product, and we checked that before judging.",
    startDate: "2026-12-12",
    endDate: "2026-12-26",
    dates: "12–26 Dec 2026",
    place: "Online, then Kolkata",
    teams: "Teams of 1 or 2",
    cover: {
      src: "/assets/hackathons/buildathon.webp",
      alt: "Buildathon 2026 by Studio1: the Buildathon wordmark beside the Victoria Memorial, Kolkata",
    },
    href: BUILDATHON,
    action: "Visit the site",
    results: {
      // The numbers are from the post below and the public results page.
      stats: [
        { value: "500+", label: "registrations" },
        { value: "100+", label: "project submissions" },
        { value: "30+", label: "teams in the final" },
      ],
      photos: [
        {
          src: `${PHOTOS}/prize-1.webp`,
          alt: "A winner receiving a Buildathon trophy on stage",
        },
        {
          src: `${PHOTOS}/prize-2.webp`,
          alt: "A winning team holding its Buildathon trophy with the host",
        },
        {
          src: `${PHOTOS}/prize-3.webp`,
          alt: "Two teammates receiving their Buildathon trophy",
        },
      ],
      final: "Grand Finale",
      winners: [
        { place: "1st", team: "Hell Code", project: "Oryo" },
        { place: "2nd", team: "Virtual Valley", project: "Security Valley" },
        { place: "3rd", team: "Team RavenX", project: "SmritiX" },
      ],
      winnersHref: `${BUILDATHON}/leaderboard`,
      story: "/blog/how-to-host-a-buildathon",
    },
  },
];

/**
 * Other people's hackathons and student events the team took part in, from
 * data/events.ts. What Studio1 did there is only what the photos and the
 * record show: the AKI Hacks banner, the Hacktropica mentor badge, the talks.
 */
export const JOINED: {
  name: string;
  role: string;
  when: string;
  /** Shown whole at 5:4, so pick a photo in that shape. */
  photo: LineupPhoto;
}[] = [
  {
    name: "AKI Hacks",
    role: "Title sponsor",
    when: "Oct 2026",
    photo: {
      src: "/assets/events/aki-hacks/03.webp",
      alt: "Builders and mentors at AKI Hacks, all in one photo between the sponsor banners",
    },
  },
  {
    name: "Hackspire",
    role: "Talk and mentoring",
    when: "Oct 2026",
    photo: {
      src: "/assets/hackathons/joined-hackspire.webp",
      alt: "Two people in lanyards holding a Hackspire T-shirt",
    },
  },
  {
    name: "SCEE Hackathon",
    role: "Talk",
    when: "Oct 2026",
    photo: {
      src: "/assets/events/scee-hackathon/03.webp",
      alt: "A plaque being handed over in front of the screen at SCEE Hackathon",
    },
  },
  {
    name: "Synchronicity S2",
    role: "With Jadavpur University ACM",
    when: "May 2026",
    photo: {
      src: "/assets/events/synchronicity-s2/02.webp",
      alt: "A certificate and a medal being handed over at Synchronicity S2",
    },
  },
  {
    name: "Hacktropica",
    role: "Mentor",
    when: "Apr 2026",
    photo: {
      src: "/assets/events/hacktropica/01.webp",
      alt: "A mentor badge from Hacktropica 2026",
    },
  },
];

/** More hackathons from data/events.ts, named without photos. */
export const ALSO_AT = [
  "Hacktoberfest Hack Day Kalyani",
  "BuildX",
  "GDG Hackathon",
  "HackByte 4.0",
  "Hacknovate 7.0",
];

/**
 * All our hackathons so far in four numbers, for the top of the page. Each one
 * is rounded down and shown with a +. The hackathons are the finished ones in
 * LINEUP plus JOINED and ALSO_AT; the other three are from Buildathon 2026.
 */
export const SO_FAR = [
  { atLeast: 10, label: "hackathons run or joined" },
  { atLeast: 500, label: "builder registrations" },
  { atLeast: 100, label: "projects submitted" },
  { atLeast: 24, label: "community partners" },
];

/**
 * Client work that included hackathons. The results are from the case studies
 * and came from all of the work, not from the hackathons alone.
 */
export const CLIENT_WORK = [
  {
    name: "Corsair",
    logo: "/case-studies/corsair/corsair-logo.webp",
    result: "2,000",
    label: "GitHub stars in five weeks, up from about 300",
    detail:
      "Student hackathons with a Corsair track of their own, next to example projects and community posts.",
    href: "/case-studies/corsair",
  },
  {
    name: "OpenLore",
    logo: "/case-studies/openlore/openlore-logo.webp",
    result: "1,700+",
    label: "GitHub stars in one month, up from about 135",
    detail:
      "Talks and hackathon sessions that put the product in builders’ hands, with content and demos around them.",
    href: "/case-studies/openlore",
  },
  {
    name: "InsForge",
    logo: "/assets/logos/insforge.webp",
    result: "10x",
    label: "GitHub stars while we worked together, from 1.3K to 12.7K",
    detail:
      "Workshops for student builders at hackathons, next to Launch Week content and distribution.",
    href: "/case-studies/insforge",
  },
];
