import { AMBASSADOR_PROGRAMS, AMBASSADORS_UPDATED_AT } from "@/data/ambassador-programs";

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
export function openPrograms(today = new Date().toISOString().slice(0, 10), programs = AMBASSADOR_PROGRAMS) {
  return programs.filter((program) => !program.closesOn || program.closesOn >= today);
}

export const AMBASSADORS = {
  updatedAt: AMBASSADORS_UPDATED_AT,
  get programs() {
    return openPrograms();
  },
};

/** Programs closing soonest first: the ones with a stated last day. */
export function closingSoon(programs: readonly AmbassadorProgram[] = openPrograms()) {
  return programs
    .filter((program) => program.closesOn)
    .sort((a, b) => (a.closesOn ?? "").localeCompare(b.closesOn ?? ""));
}

/** Programs by company name. */
export function sortedPrograms(programs: readonly AmbassadorProgram[] = openPrograms()) {
  return [...programs].sort((a, b) => a.company.localeCompare(b.company));
}

export function ambassadorSummary(programs: readonly AmbassadorProgram[] = openPrograms()) {
  return {
    count: programs.length,
    companies: new Set(programs.map((program) => program.company)).size,
    paid: programs.filter((program) => program.paid).length,
    students: programs.filter((program) => program.type === "student").length,
    global: programs.filter((program) => /global|worldwide/i.test(program.region)).length,
  };
}

/** How many programs of each type, in AMBASSADOR_TYPES order, leaving out empty ones. */
export function typeCounts(programs: readonly AmbassadorProgram[] = openPrograms()) {
  return (Object.keys(AMBASSADOR_TYPES) as AmbassadorType[])
    .map((type) => ({ type, count: programs.filter((program) => program.type === type).length }))
    .filter((entry) => entry.count > 0);
}

/** Matches a search box: company, program, perks, who can apply or region. */
export function matchesSearch(program: AmbassadorProgram, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [program.company, program.program, program.perks, program.whoCanApply, program.region]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

export function formatCheckedDate(day: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
}
