/** The brochure's photos, in public/assets/prospectus, with their size in pixels. */
export const PHOTOS = {
  stage: {
    w: 1600,
    h: 1000,
    alt: "A Studio1 speaker on stage beside a Studio1 Community banner, with a full hall watching",
  },
  speaker: {
    w: 1040,
    h: 1300,
    alt: "A Studio1 speaker at the podium during the session at RCCIIT, Kolkata",
  },
  swag: { w: 1600, h: 941, alt: "Two people holding up a Studio1 T-shirt" },
  hall: {
    w: 1000,
    h: 588,
    alt: "Everyone at the Studio1 session at RCCIIT, Kolkata",
  },
  everyone: {
    w: 1200,
    h: 750,
    alt: "Everyone at the Buildathon 2026 final, together in front of the screen",
  },
  mac: { w: 1000, h: 1075, alt: "A builder typing at the Buildathon final" },
  think: {
    w: 1000,
    h: 1333,
    alt: "A builder thinking over a problem at the Buildathon final",
  },
  focus: {
    w: 1000,
    h: 1250,
    alt: "A builder at work on a laptop at the Buildathon final",
  },
  yours: { w: 860, h: 538, alt: "A builder at work at the Buildathon final" },
  talk: {
    w: 1200,
    h: 960,
    alt: "A Studio1 speaker giving a talk at Hackspire",
  },
  akig: {
    w: 1333,
    h: 1066,
    alt: "Builders and mentors at AKI Hacks, all in one photo",
  },
  sync: { w: 946, h: 711, alt: "A team around one laptop at Synchronicity S2" },
  spire: { w: 1200, h: 902, alt: "Mentors with a team at Hackspire" },
  blr: {
    w: 1300,
    h: 977,
    alt: "A full terrace at the Bengaluru Cloud and AI meetup",
  },
  athens: { w: 1200, h: 902, alt: "A workshop group at CityJS Athens" },
  alicante: { w: 1200, h: 902, alt: "Speakers together at React Alicante" },
  nyh: {
    w: 1280,
    h: 800,
    alt: "New Year’s Hack 2027 by Studio1: a snowy mountain printed in white on blue",
  },
  bh: {
    w: 1280,
    h: 800,
    alt: "Builder House ’27: a pixel-art Earth, planets and an astronaut",
  },
  aki: {
    w: 1200,
    h: 961,
    alt: "Mentors around a team at their laptops at AKI Hacks",
  },
  scee: {
    w: 1200,
    h: 961,
    alt: "A Studio1 talk at SCEE Hackathon, with “Ship it. Together.” on the screen",
  },
  audience: {
    w: 1300,
    h: 866,
    alt: "Students listening at the Studio1 session at RCCIIT, Kolkata",
  },
} as const;

export type PhotoName = keyof typeof PHOTOS;
