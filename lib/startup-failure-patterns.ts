import type { GraveyardCause } from "@/lib/ai-startup-graveyard";

/**
 * The ways tech startups die, written by Studio1 and mapped to the cause tags
 * used in the graveyard data, plus a growth self-test that points each
 * problem at the Studio1 service that fixes it. Pure data and scoring.
 */

export type FailurePattern = {
  slug: string;
  title: string;
  /** One line: how this death happens. */
  summary: string;
  /** Things founders notice before it is too late. */
  signs: [string, string];
  /** What tends to help, in one line. */
  fix: string;
  causes: GraveyardCause[];
};

export const FAILURE_PATTERNS: FailurePattern[] = [
  {
    slug: "runway",
    title: "Ran out of money",
    summary: "The company spent ahead of a funding round that never came.",
    signs: ["Hiring ahead of revenue because a raise feels close", "Runway counted in months you can't name"],
    fix: "Plan for the raise to slip by six months, and know which costs go first.",
    causes: ["ran-out-of-money"],
  },
  {
    slug: "no-demand",
    title: "Not enough demand",
    summary: "People tried the product, said nice things and stopped using it.",
    signs: ["Sign-ups grow but weekly use stays flat", "Users say it's cool but won't pay for it"],
    fix: "Find the small group that would be upset if you vanished, and build only for them.",
    causes: ["no-pmf"],
  },
  {
    slug: "out-shipped",
    title: "A bigger company shipped it",
    summary: "An incumbent or model lab added the core feature to a product people already had.",
    signs: ["Your main feature fits in a big platform's settings page", "Prospects ask how you're different from a free tool"],
    fix: "Own a workflow, data or audience the platform won't bother with.",
    causes: ["competition", "killed-by-model-provider"],
  },
  {
    slug: "bad-math",
    title: "Lost money on every sale",
    summary: "Growth looked great, but each customer cost more to win and serve than they paid.",
    signs: ["Discounts or subsidies drive most new users", "Gross margin falls as you grow"],
    fix: "Prove one customer is profitable before paying to find the next thousand.",
    causes: ["unit-economics"],
  },
  {
    slug: "hardware",
    title: "Hardware costs too much",
    summary: "Factories, recalls and inventory needed far more cash and time than the plan allowed.",
    signs: ["Launch dates keep moving for manufacturing reasons", "Each unit sold costs more than its price"],
    fix: "Start with the software or a service on existing hardware, and build devices later.",
    causes: ["hardware"],
  },
  {
    slug: "rules",
    title: "Legal or regulatory trouble",
    summary: "A regulator, court or licence decided the business couldn't run as designed.",
    signs: ["The model depends on a grey area staying grey", "Compliance is a later problem"],
    fix: "Get the licence or legal read before scaling, not after the first letter arrives.",
    causes: ["legal"],
  },
  {
    slug: "team",
    title: "Team problems",
    summary: "Founder conflict, a key departure or a scandal ended the company before the market did.",
    signs: ["Founders disagree on what you're building", "One person holds every key relationship"],
    fix: "Agree roles, decision rights and vesting early, while it's still easy.",
    causes: ["team"],
  },
  {
    slug: "sold",
    title: "Sold before it could grow",
    summary: "A bigger company bought the team or the tech and closed the product.",
    signs: ["Growth stalls while big companies keep calling", "The team is worth more than the product"],
    fix: "Decide early what outcome you'd accept, so a buyer doesn't decide for you.",
    causes: ["acqui-hire", "consolidation"],
  },
];

export type Answer = 0 | 1 | 2;
export const ANSWER_LABELS: Record<Answer, string> = { 2: "Yes", 1: "Not sure", 0: "No" };

/** Growth problems the self-test looks for, each with the Studio1 service that fixes it. */
export type GrowthArea = {
  slug: string;
  title: string;
  problem: string;
  fix: string;
  service: { label: string; href: string };
  /** The failure pattern this problem tends to end in, for graveyard examples. */
  pattern: string;
};

export const GROWTH_AREAS: GrowthArea[] = [
  {
    slug: "discovery",
    title: "Developers can't find you",
    problem: "Search, AI assistants and dev communities don't bring you up, so growth stops at the people you reach yourself.",
    fix: "Publish the tutorials, comparisons and answers developers search for, and get AI assistants to cite them.",
    service: { label: "Technical content marketing", href: "/technical-content-marketing" },
    pattern: "out-shipped",
  },
  {
    slug: "first-run",
    title: "Visitors don't try it",
    problem: "People land on the site or docs, but the path to a first working result is too long or unclear.",
    fix: "Get the time from homepage to first working call under five minutes, with a copy-paste quickstart.",
    service: { label: "Documentation & DX audit", href: "/developer-documentation-dx-audit" },
    pattern: "no-demand",
  },
  {
    slug: "activation",
    title: "Sign-ups don't stick",
    problem: "Developers try it once, hit a wall, and never come back.",
    fix: "Give every sign-up a working example for their stack and a reason to return in the first week.",
    service: { label: "DevRel growth campaigns", href: "/developer-relations-growth-campaigns" },
    pattern: "no-demand",
  },
  {
    slug: "word-of-mouth",
    title: "Nobody talks about you",
    problem: "Users don't share you, star you or answer each other, so every new user costs the same effort.",
    fix: "Give developers something worth sharing: an open-source repo, a sharp demo, a place to get help.",
    service: { label: "GitHub & open-source growth", href: "/github-growth-agency" },
    pattern: "out-shipped",
  },
  {
    slug: "launches",
    title: "Launches land flat",
    problem: "Big releases get a day of attention and then sign-ups fall back to normal.",
    fix: "Plan each launch weeks ahead across Hacker News, Product Hunt, Reddit and the communities your users read.",
    service: { label: "Product launch service", href: "/product-launch-service" },
    pattern: "no-demand",
  },
  {
    slug: "paid",
    title: "Growth only comes from ads",
    problem: "Turn off paid ads or outbound and new users stop, while each one costs more over time.",
    fix: "Build content and distribution that compound, so each new user costs less than the last.",
    service: { label: "Developer content distribution", href: "/developer-content-distribution" },
    pattern: "bad-math",
  },
];

export type CheckQuestion = { id: string; text: string; areas: string[] };

/** "Yes" always means a growth problem. */
export const CHECK_QUESTIONS: CheckQuestion[] = [
  { id: "search", text: "Would a developer searching for the problem you solve miss you on Google's first page?", areas: ["discovery"] },
  { id: "ai", text: "When you ask ChatGPT or Claude for tools like yours, are you left out of the answer?", areas: ["discovery"] },
  { id: "content", text: "Do you publish less than one useful tutorial, guide or video a month?", areas: ["discovery", "paid"] },
  { id: "first-run", text: "Does it take more than 10 minutes to go from your homepage to a first working result?", areas: ["first-run"] },
  { id: "quickstart", text: "Are your docs missing a copy-paste quickstart for the stacks your users work in?", areas: ["first-run"] },
  { id: "return", text: "Do most new sign-ups never come back after their first session?", areas: ["activation"] },
  { id: "examples", text: "Are there no example apps or templates people can fork and run?", areas: ["activation", "first-run"] },
  { id: "referrals", text: "Do fewer than 1 in 5 new users come from referrals, GitHub or community?", areas: ["word-of-mouth"] },
  { id: "community", text: "Is there nowhere (Discord, GitHub Discussions, a forum) where users help each other?", areas: ["word-of-mouth"] },
  { id: "launch", text: "Did your last launch or big release bring less than a week of extra sign-ups?", areas: ["launches"] },
  { id: "ads", text: "Does most of your growth come from paid ads or outbound sales?", areas: ["paid"] },
];

export type AreaScore = { area: GrowthArea; score: number; max: number; level: "high" | "medium" | "low" };

/** Scores each growth area from the answers given; unanswered questions count as "No". */
export function scoreCheck(answers: Partial<Record<string, Answer>>): AreaScore[] {
  return GROWTH_AREAS.map((area) => {
    const questions = CHECK_QUESTIONS.filter((question) => question.areas.includes(area.slug));
    const max = questions.length * 2;
    const score = questions.reduce((sum, question) => sum + (answers[question.id] ?? 0), 0);
    const share = max ? score / max : 0;
    return { area, score, max, level: share >= 0.75 ? "high" : share >= 0.4 ? "medium" : "low" } as AreaScore;
  })
    .filter((result) => result.max > 0)
    .sort((a, b) => b.score / b.max - a.score / a.max || b.score - a.score);
}

/** The pattern for a cause tag, if any. */
export function patternForCause(cause: GraveyardCause) {
  return FAILURE_PATTERNS.find((pattern) => pattern.causes.includes(cause));
}
