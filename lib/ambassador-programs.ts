import {
  AMBASSADOR_PROGRAMS,
  AMBASSADORS_UPDATED_AT,
} from "@/data/ambassador-programs";

/**
 * Ambassador, campus and creator programs from AI and developer-tool
 * companies that are open right now (/ambassador-programs). The list lives in
 * data/ambassador-programs.ts; each program was checked on the company's own
 * page on the date it shows. Studio1's own program leads the page as a
 * waitlist and isn't in the list.
 */

export const AMBASSADORS_PATH = "/ambassador-programs";

export const AMBASSADOR_TYPES = {
  student: { label: "Students", noun: "Campus" },
  creator: { label: "Creators", noun: "Creator" },
  community: { label: "Community leaders", noun: "Community" },
  developer: { label: "Developers", noun: "Developer" },
} as const;

export type AmbassadorType = keyof typeof AMBASSADOR_TYPES;

export type AmbassadorProgram = {
  id: string;
  company: string;
  /** The program's official name. */
  program: string;
  /** Its official page, where you apply. */
  url: string;
  /** The company's own domain, for its logo. */
  domain: string;
  /** The program page's own share image (its og:image), shown as the card banner. */
  banner?: string;
  /** "contain" for a square badge or logo that must show whole on the brand colour. */
  bannerFit?: "contain";
  type: AmbassadorType;
  /** What ambassadors get, in a line. */
  perks: string;
  /** True when the company pays cash: a stipend, per post or per event. */
  paid: boolean;
  whoCanApply: string;
  /** "Global", or where it's open. */
  region: string;
  /** True when it only takes waitlist or next-cohort sign-ups right now. */
  waitlist?: boolean;
  /** The last day applications are taken, when the page says: "2027-01-05". */
  closesOn?: string;
  /** When it was last checked on the official page: "2026-12-15". */
  checkedOn: string;
};

/**
 * The programs still open on `today`: one whose closing date has passed drops
 * off by itself (the page rebuilds daily).
 */
export function openPrograms(
  today = new Date().toISOString().slice(0, 10),
  programs = AMBASSADOR_PROGRAMS,
) {
  return programs.filter(
    (program) => !program.closesOn || program.closesOn >= today,
  );
}

export const AMBASSADORS = {
  updatedAt: AMBASSADORS_UPDATED_AT,
  get programs() {
    return openPrograms();
  },
};

/** Programs closing soonest first: the ones with a stated last day. */
export function closingSoon(
  programs: readonly AmbassadorProgram[] = openPrograms(),
) {
  return programs
    .filter((program) => program.closesOn)
    .sort((a, b) => (a.closesOn ?? "").localeCompare(b.closesOn ?? ""));
}

/** Programs by company name. */
export function sortedPrograms(
  programs: readonly AmbassadorProgram[] = openPrograms(),
) {
  return [...programs].sort((a, b) => a.company.localeCompare(b.company));
}

export function ambassadorSummary(
  programs: readonly AmbassadorProgram[] = openPrograms(),
) {
  return {
    count: programs.length,
    companies: new Set(programs.map((program) => program.company)).size,
    paid: programs.filter((program) => program.paid).length,
    students: programs.filter((program) => program.type === "student").length,
    global: programs.filter((program) =>
      /global|worldwide/i.test(program.region),
    ).length,
  };
}

/** How many programs of each type, in AMBASSADOR_TYPES order, leaving out empty ones. */
export function typeCounts(
  programs: readonly AmbassadorProgram[] = openPrograms(),
) {
  return (Object.keys(AMBASSADOR_TYPES) as AmbassadorType[])
    .map((type) => ({
      type,
      count: programs.filter((program) => program.type === type).length,
    }))
    .filter((entry) => entry.count > 0);
}

/** Matches a search box: company, program, perks, who can apply or region. */
export function matchesSearch(program: AmbassadorProgram, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [
    program.company,
    program.program,
    program.perks,
    program.whoCanApply,
    program.region,
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

export function formatCheckedDate(day: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * A program's benefits as a list, from the one-line summary: split at commas
 * and the final "and", each item starting with a capital.
 */
export function perkList(perks: string) {
  const parts = perks.split(/,\s+/);
  const last = parts.pop() ?? "";
  const tail = last.split(/\s+and\s+/);
  // Only the last clause's "and" joins two items; earlier ones belong to the item.
  const items = parts.length
    ? [...parts, tail.slice(0, -1).join(" and "), tail[tail.length - 1]]
    : tail.length > 1
      ? [tail.slice(0, -1).join(" and "), tail[tail.length - 1]]
      : [last];
  return items
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => item.charAt(0).toUpperCase() + item.slice(1));
}

/** Whole days from today until a program closes. */
export function daysUntil(
  day: string,
  today = new Date().toISOString().slice(0, 10),
) {
  return Math.round(
    (Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) /
      86_400_000,
  );
}

/**
 * Each company's main brand colour, for the banner on its program card.
 * Approximate public brand colours; anything missing falls back to ink.
 */
const BRAND_COLOURS: Record<string, string> = {
  Datadog: "#632ca6",
  "Akash Network": "#ff414c",
  Weaviate: "#7ac143",
  Runpod: "#0b0b2a",
  TinyFish: "#121008",
  MuleRun: "#202020",
  Adaption: "#003040",
  Bolt: "#0a0a0a",
  Base44: "#3050f0",
  Google: "#1a73e8",
  Modal: "#0b0d0b",
  Cloudflare: "#f38020",
  Swytchcode: "#111827",
  Agora: "#099dfd",
  Qdrant: "#dc244c",
  Pinecone: "#000000",
  deepset: "#1b1f3b",
  Neo4j: "#014063",
  "Grafana Labs": "#f46800",
  Nx: "#143055",
  GitKraken: "#179287",
  "OpenSearch Software Foundation": "#005eb8",
  Streamlit: "#ff4b4b",
  Adobe: "#eb1000",
  Arm: "#0091bd",
  "Edge Impulse": "#1d2939",
  Kong: "#0c2415",
  Zilliz: "#0a1f44",
  AWS: "#232f3e",
  "Agentic AI Foundation": "#1f2937",
  Anthropic: "#d97757",
  Capy: "#2d2a26",
  Cerebras: "#f15a29",
  Cursor: "#0a0a0a",
  Docker: "#1d63ed",
  ElevenLabs: "#111111",
  Firecrawl: "#fa5d19",
  Grok: "#000000",
  HeyGen: "#7559ff",
  Higgsfield: "#c9f73a",
  Kimi: "#16191d",
  Kiro: "#7c3aed",
  Lovable: "#f25d73",
  "Luma AI": "#18181b",
  Manus: "#2b2b2b",
  Microsoft: "#0078d4",
  "Mistral AI": "#fa520f",
  NVIDIA: "#76b900",
  OpenAI: "#0d0d0d",
  Raycast: "#ff6363",
  Replit: "#f26207",
  Runway: "#111111",
  Twilio: "#f22f46",
  Zed: "#084ccf",
  n8n: "#ea4b71",
};

/** The banner colour for a company, and whether its text should be dark. */
export function brandColour(company: string) {
  const hex = BRAND_COLOURS[company] ?? "#141414";
  const [r, g, b] = [1, 3, 5].map(
    (at) => parseInt(hex.slice(at, at + 2), 16) / 255,
  );
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { hex, darkText: lum > 0.6 };
}

/** The role a program gives you, in one word or two, for its card banner. */
export function bannerRole(program: string) {
  const roles: [RegExp, string][] = [
    [/campus leaders/i, "Campus Leaders"],
    [/campus lead/i, "Campus Lead"],
    [/champions/i, "Champions"],
    [/captains/i, "Captains"],
    [/fellow/i, "Fellows"],
    [/collective/i, "Collective"],
    [/partner/i, "Partners"],
    [/builders?\b/i, "Builders"],
    [/creator/i, "Creators"],
    [/ambassador/i, "Ambassadors"],
  ];
  return roles.find(([pattern]) => pattern.test(program))?.[1] ?? "Ambassadors";
}
