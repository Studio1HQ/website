/**
 * Logos in the brochure. `w` and `h` are the size each one is shown at, worked
 * out from its shape so none looks bigger than its neighbours.
 */
export type SizedLogo = { name: string; src: string; w: number; h: number };

/** Community partners of Buildathon 2026, as listed on its site. */
export const COMMUNITY_PARTNERS: SizedLogo[] = [
  {
    name: "React Kolkata",
    src: "/assets/prospectus/logos/react-kolkata.webp",
    w: 132,
    h: 42,
  },
  {
    name: "Caltech Circle",
    src: "/assets/prospectus/logos/caltech-circle.webp",
    w: 78,
    h: 66,
  },
  {
    name: "GDG on Campus FIEM",
    src: "/assets/prospectus/logos/gdg-on-campus-fiem.webp",
    w: 52,
    h: 66,
  },
  {
    name: "NexBuildOn Community",
    src: "/assets/prospectus/logos/nexbuildon-community.webp",
    w: 61,
    h: 66,
  },
  {
    name: "ACM Student Chapter FIEM",
    src: "/assets/prospectus/logos/acm-student-chapter-fiem.webp",
    w: 85,
    h: 66,
  },
  {
    name: "GDG on Campus GCELT",
    src: "/assets/prospectus/logos/gdg-on-campus-gcelt.webp",
    w: 132,
    h: 56,
  },
  {
    name: "GDG on Campus RCCIIT",
    src: "/assets/prospectus/logos/gdg-on-campus-rcciit.webp",
    w: 132,
    h: 14,
  },
  {
    name: "Titanium Robotics Community",
    src: "/assets/prospectus/logos/titanium-robotics-community.webp",
    w: 87,
    h: 66,
  },
  { name: "C0DE", src: "/assets/prospectus/logos/c0de.webp", w: 132, h: 26 },
  {
    name: "Coding Club JISCE",
    src: "/assets/prospectus/logos/coding-club-jisce.webp",
    w: 66,
    h: 66,
  },
  {
    name: "IEI Students’ Chapter CSE",
    src: "/assets/prospectus/logos/iei-students-chapter-cse.webp",
    w: 123,
    h: 55,
  },
  {
    name: "HackerRank Campus Crew AEC",
    src: "/assets/prospectus/logos/hackerrank-campus-crew-aec.webp",
    w: 48,
    h: 66,
  },
  {
    name: "GDG on Campus MSIT",
    src: "/assets/prospectus/logos/gdg-on-campus-msit.webp",
    w: 132,
    h: 16,
  },
  {
    name: "GDG on Campus TIU",
    src: "/assets/prospectus/logos/gdg-on-campus-tiu.webp",
    w: 132,
    h: 48,
  },
  {
    name: "The Code Bird",
    src: "/assets/prospectus/logos/the-code-bird.webp",
    w: 66,
    h: 66,
  },
  {
    name: "IEI Students’ Chapter ECE",
    src: "/assets/prospectus/logos/iei-students-chapter-ece.webp",
    w: 104,
    h: 56,
  },
  {
    name: "RCCTechZ RCCIIT",
    src: "/assets/prospectus/logos/rcctechz-rcciit.webp",
    w: 76,
    h: 66,
  },
  {
    name: "ByteMonk GCECT",
    src: "/assets/prospectus/logos/bytemonk-gcect.webp",
    w: 62,
    h: 66,
  },
  {
    name: "HackTropica",
    src: "/assets/prospectus/logos/hacktropica.webp",
    w: 132,
    h: 24,
  },
  {
    name: "IEEE SB AOT",
    src: "/assets/prospectus/logos/ieee-sb-aot.webp",
    w: 132,
    h: 36,
  },
  {
    name: "GDG on Campus KGEC",
    src: "/assets/prospectus/logos/gdg-on-campus-kgec.webp",
    w: 132,
    h: 15,
  },
  {
    name: "InnovateX Engineers Community",
    src: "/assets/prospectus/logos/innovatex-engineers-community.webp",
    w: 132,
    h: 33,
  },
  {
    name: "GDG on Campus IEM",
    src: "/assets/prospectus/logos/gdg-on-campus-iem.webp",
    w: 132,
    h: 15,
  },
  {
    name: "CommitX",
    src: "/assets/prospectus/logos/commitx.webp",
    w: 132,
    h: 44,
  },
];

/** Devtool teams Studio1 has worked with, printed in one ink. */
export const TEAMS: SizedLogo[] = [
  {
    name: "InsForge",
    src: "/assets/prospectus/logos/insforge.webp",
    w: 124,
    h: 27,
  },
  {
    name: "Weaviate",
    src: "/assets/prospectus/logos/weaviate.webp",
    w: 124,
    h: 18,
  },
  {
    name: "CopilotKit",
    src: "/assets/prospectus/logos/copilotkit.webp",
    w: 124,
    h: 23,
  },
  {
    name: "Stream",
    src: "/assets/prospectus/logos/stream.webp",
    w: 124,
    h: 23,
  },
  {
    name: "Permit.io",
    src: "/assets/prospectus/logos/permit-io.webp",
    w: 111,
    h: 36,
  },
  {
    name: "TestMu AI",
    src: "/assets/prospectus/logos/testmu-ai.webp",
    w: 114,
    h: 36,
  },
  {
    name: "Memori",
    src: "/assets/prospectus/logos/memori.webp",
    w: 124,
    h: 27,
  },
  { name: "Motia", src: "/assets/prospectus/logos/motia.webp", w: 124, h: 27 },
  {
    name: "Graphite",
    src: "/assets/prospectus/logos/graphite.webp",
    w: 124,
    h: 24,
  },
  {
    name: "Eachlabs",
    src: "/assets/prospectus/logos/eachlabs.webp",
    w: 124,
    h: 20,
  },
  {
    name: "Entelligence",
    src: "/assets/prospectus/logos/entelligence.webp",
    w: 124,
    h: 19,
  },
  {
    name: "Latitude",
    src: "/assets/prospectus/logos/latitude.webp",
    w: 124,
    h: 22,
  },
  { name: "Ragie", src: "/assets/prospectus/logos/ragie.webp", w: 124, h: 24 },
  {
    name: "Encore",
    src: "/assets/prospectus/logos/encore.webp",
    w: 124,
    h: 24,
  },
  {
    name: "ReadySet",
    src: "/assets/prospectus/logos/readyset.webp",
    w: 124,
    h: 27,
  },
  {
    name: "Crawlee",
    src: "/assets/prospectus/logos/crawlee.webp",
    w: 124,
    h: 30,
  },
  {
    name: "Tolgee",
    src: "/assets/prospectus/logos/tolgee.webp",
    w: 103,
    h: 38,
  },
  {
    name: "Nitric",
    src: "/assets/prospectus/logos/nitric.webp",
    w: 117,
    h: 32,
  },
  {
    name: "WebCrumbs",
    src: "/assets/prospectus/logos/webcrumbs.webp",
    w: 124,
    h: 16,
  },
  {
    name: "SwytchCode",
    src: "/assets/prospectus/logos/swytchcode.webp",
    w: 124,
    h: 27,
  },
  {
    name: "Maxim AI",
    src: "/assets/prospectus/logos/maxim-ai.webp",
    w: 124,
    h: 28,
  },
  {
    name: "Interact AI",
    src: "/assets/prospectus/logos/interact-ai.webp",
    w: 124,
    h: 23,
  },
  { name: "Puck", src: "/assets/prospectus/logos/puck.webp", w: 124, h: 31 },
  {
    name: "CodeRabbit",
    src: "/assets/prospectus/logos/coderabbit.webp",
    w: 124,
    h: 23,
  },
  { name: "Jozu", src: "/assets/prospectus/logos/jozu.webp", w: 113, h: 37 },
  { name: "Velt", src: "/assets/prospectus/logos/velt.webp", w: 109, h: 33 },
  {
    name: "StackQL",
    src: "/assets/prospectus/logos/stackql.webp",
    w: 124,
    h: 18,
  },
  {
    name: "Ittybit",
    src: "/assets/prospectus/logos/ittybit.webp",
    w: 100,
    h: 33,
  },
];

/** Companies that have sponsored our hackathons. */
export const SPONSOR_LOGOS = {
  Geniffy: {
    name: "Geniffy",
    src: "/assets/prospectus/logos/geniffy.webp",
    w: 198,
    h: 46,
  },
  Taku: {
    name: "Taku",
    src: "/assets/prospectus/logos/taku.webp",
    w: 168,
    h: 43,
  },
  "Future AGI": {
    name: "Future AGI",
    src: "/assets/prospectus/logos/future-agi.webp",
    w: 188,
    h: 46,
  },
  Busbar: {
    name: "Busbar",
    src: "/assets/prospectus/logos/busbar-ink.webp",
    w: 150,
    h: 46,
  },
  CybeDefend: {
    name: "CybeDefend",
    src: "/assets/prospectus/logos/cybedefend-ink.webp",
    w: 200,
    h: 34,
  },
  "Anchor Browser": {
    name: "Anchor Browser",
    src: "/assets/prospectus/logos/anchor-browser-ink.webp",
    w: 200,
    h: 33,
  },
} satisfies Record<string, SizedLogo>;

/**
 * Colleges we have held a session at, each with its own seal: `w` and `h` are
 * the shape of the file. The two seals are the drawings on Wikipedia, the
 * RCCIIT mark is the one on rcciit.org.
 */
export const COLLEGES = {
  "RCC Institute of Information Technology": {
    name: "RCC Institute of Information Technology",
    src: "/assets/prospectus/logos/rcciit.webp",
    w: 160,
    h: 284,
  },
  "Jadavpur University": {
    name: "Jadavpur University",
    src: "/assets/prospectus/logos/jadavpur-university.svg",
    w: 518,
    h: 509,
  },
  "University of Calcutta": {
    name: "University of Calcutta",
    src: "/assets/prospectus/logos/university-of-calcutta.svg",
    w: 316,
    h: 316,
  },
} satisfies Record<string, SizedLogo>;
