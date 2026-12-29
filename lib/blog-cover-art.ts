/**
 * The illustrations a blog cover can use (drawn in app/blog-cover/cover.tsx),
 * and the rules that pick one from the post's title when the writer hasn't
 * chosen. Plain data, safe for client components: the dashboard's cover
 * picker lists these. A post's frontmatter `coverArt` overrides the rules.
 */

export const COVER_ARTS = [
  { key: "citations", name: "Citations" },
  { key: "answer-box", name: "Answer box" },
  { key: "versus", name: "X vs Y" },
  { key: "benchmarks", name: "Benchmarks" },
  { key: "readme", name: "README file" },
  { key: "trending", name: "Trending list" },
  { key: "metrics", name: "GitHub metrics" },
  { key: "show-hn", name: "Ranked list" },
  { key: "star-history", name: "Star history" },
  { key: "llms-txt", name: "llms.txt file" },
  { key: "tutorial", name: "Tutorial file" },
  { key: "docs-index", name: "Docs index" },
  { key: "quickstart", name: "Quickstart doc" },
  { key: "answer", name: "AI answer" },
  { key: "scorecard", name: "Audit scorecard" },
  { key: "funnel", name: "Funnel" },
  { key: "dx-audit", name: "DX audit checklist" },
  { key: "creator-fit", name: "Reach vs fit" },
  { key: "creator-post", name: "Creator post" },
  { key: "pricing", name: "Pricing table" },
  { key: "checklist", name: "Checklist" },
  { key: "community", name: "Community network" },
  { key: "projects", name: "Project tiles" },
  { key: "calendar", name: "Calendar" },
  { key: "alternatives", name: "Incumbent vs your tool" },
  { key: "cross-post", name: "Cross-posting" },
  { key: "content", name: "Content pages" },
  { key: "launch-video", name: "Launch video suite" },
  { key: "demo-script", name: "Demo script" },
  { key: "video", name: "Video player" },
  { key: "youtube", name: "YouTube channel" },
  { key: "what-is", name: "Terminal: explain" },
  { key: "build", name: "Terminal: build" },
  { key: "hello-world", name: "Terminal: hello world" },
  { key: "devrel", name: "DevRel network" },
  { key: "viral-launch", name: "Viral launch curve" },
  { key: "launch-post", name: "Launch post" },
  { key: "launch-plan", name: "Launch plan" },
  { key: "mcp-server", name: "MCP server listing" },
  { key: "agent-pick", name: "Agent picks a tool" },
  { key: "launch-week", name: "Launch week" },
  { key: "newsletter", name: "Newsletter sponsor slot" },
  { key: "hackathon", name: "Hackathon board" },
  { key: "nano-banana", name: "Gemini image model" },
  { key: "pillars", name: "DevRel pillars" },
  { key: "token-share", name: "Token share chart" },
  { key: "rate-card", name: "Content rate card" },
  { key: "role-card", name: "Job card" },
  { key: "journey", name: "Developer journey" },
  { key: "api-adoption", name: "First API call" },
  { key: "credits", name: "Credits voucher" },
  { key: "thread", name: "Forum thread" },
  { key: "shortlist", name: "Agency shortlist" },
  { key: "search-results", name: "Search results" },
  { key: "template", name: "Sample app repo" },
  { key: "time-zones", name: "Time zones" },
  { key: "integrations", name: "Integrations hub" },
  { key: "ad-slot", name: "Sponsored ad" },
  { key: "open-core", name: "Open core tiers" },
  { key: "graveyard", name: "Startup graveyard" },
  { key: "ai-pricing", name: "Credit economics" },
  { key: "gtm-pipeline", name: "Lead agent pipeline" },
  { key: "growth-loop", name: "Growth loop" },
  { key: "voice-wave", name: "Voice agent waveform" },
  { key: "repo-search", name: "GitHub search results" },
  { key: "awesome-list", name: "Awesome list entry" },
  { key: "star-plateau", name: "Star plateau" },
  { key: "trending-bar", name: "Trending bar by language" },
  { key: "after-trending", name: "Spike after trending" },
  { key: "github-signals", name: "GitHub signals to Slack" },
  { key: "gtm-scorecard", name: "GTM engineer scorecard" },
  { key: "launch-timeline", name: "Launch timeline" },
  { key: "oss-pipeline", name: "Stars to customers" },
  { key: "growth-tools", name: "GitHub growth tools" },
  { key: "gtm-skills", name: "GTM skill file" },
  { key: "growth-loops", name: "Open-source growth loop" },
  { key: "system-diagram", name: "System design diagram" },
  { key: "gtm-plays", name: "GTM playbook" },
  { key: "code-tests", name: "Terminal: sample tests" },
  { key: "docs-test", name: "Docs test notes" },
  { key: "mark", name: "Studio1 mark" },
] as const;

export type CoverArtKey = (typeof COVER_ARTS)[number]["key"];

export function isCoverArt(value: unknown): value is CoverArtKey {
  return typeof value === "string" && COVER_ARTS.some((art) => art.key === value);
}

export function coverArtName(key: CoverArtKey) {
  return COVER_ARTS.find((art) => art.key === key)?.name ?? key;
}

/** The part of a title before its colon: "Bun vs Deno: …" → "Bun vs Deno". */
export function titleLead(title: string) {
  return title.split(":")[0].trim();
}

/** What a cover needs from a post. Dashboard drafts pass the same shape. */
export type CoverPost = { title: string; tags: readonly string[]; coverArt?: string | null };

const withoutReview = (title: string) => titleLead(title).replace(/\s+review$/i, "");

/** The few illustrations that print something from the title, and what they print. */
const WORDS: Partial<Record<CoverArtKey, (title: string) => string>> = {
  versus: (title) => {
    const [left, right] = titleLead(title).split(/\s+vs\.?\s+/i);
    return right ? `${left} vs ${right}` : "";
  },
  benchmarks: withoutReview,
  "nano-banana": withoutReview,
  funnel: (title) => (/devrel/i.test(title) ? "devrel" : /buildathon/i.test(title) ? "buildathon" : ""),
  "what-is": (title) =>
    titleLead(title)
      .replace(/^what is\s+/i, "")
      .replace(/\?.*$/, "")
      .toLowerCase(),
};

/**
 * All an illustration gets to see of the title. It's part of the image's
 * version (lib/blog-cover.ts), so a title edit that doesn't change the
 * drawing doesn't change its URL.
 */
export function coverWords(art: CoverArtKey, title: string) {
  return WORDS[art]?.(title) ?? "";
}

type Rule = [CoverArtKey, (title: string, tags: readonly string[]) => boolean];

// First match wins, so narrow rules sit above broad ones. Two posts that hit
// the same rule get the same cover; the writer can pick another in the dashboard.
const RULES: Rule[] = [
  // The two pillar guides; narrow on purpose so other GEO and AEO posts keep their art.
  ["citations", (t) => /complete guide to geo\b/i.test(t)],
  ["answer-box", (t) => /complete guide to aeo\b/i.test(t)],
  // Narrow on purpose: "Developer Event Marketing: Hackathon and Conference…" keeps its ROI art.
  ["agent-pick", (t) => /agent experience/i.test(t)],
  ["mcp-server", (t) => /\bmcp servers?\b/i.test(t)],
  ["launch-week", (t) => /\blaunch week\b/i.test(t)],
  ["newsletter", (t) => /\bnewsletter/i.test(t)],
  ["hackathon", (t) => /\brun(?:ning)? a hackathon\b/i.test(t)],
  // Google's image model, above "versus" and "benchmarks": its own lockup, not the chart card.
  ["nano-banana", (t) => /nano banana/i.test(t)],
  // Posts from 12 December 2026. Narrow, and above the broad rules, so older posts keep their art.
  ["pillars", (t) => /complete guide/i.test(t) && /devrel|developer relations/i.test(t)],
  ["role-card", (t) => /become an? (developer advocate|devrel)/i.test(t)],
  ["journey", (t) => /developer journey/i.test(t)],
  ["api-adoption", (t) => /go-to-market/i.test(t)],
  // Posts from 17 and 18 December 2026.
  ["gtm-pipeline", (t) => /^gtm engineering\b/i.test(t)],
  ["growth-loop", (t) => /^marketing engineering\b/i.test(t)],
  ["voice-wave", (t) => /\bvoice ai\b/i.test(t)],
  ["system-diagram", (t) => /^system design\b/i.test(t)],
  ["gtm-plays", (t) => /\bgtm strategy examples\b/i.test(t)],
  ["graveyard", (t) => /shutting down|startup graveyard|dead ai startups/i.test(t)],
  ["agent-pick", (t) => /\bb2a\b|buyer is an ai agent/i.test(t)],
  ["ai-pricing", (t) => /\bprice an ai\b|gross vs net/i.test(t)],
  ["credits", (t) => /\bcredits\b/i.test(t)],
  ["token-share", (t) => /quadrillion tokens|ai model usage/i.test(t)],
  ["llms-txt", (t) => /read your docs/i.test(t)],
  ["rate-card", (t) => /\bcosts?\b/i.test(t) && /technical content|tutorial/i.test(t)],
  ["shortlist", (t) => /choose an? .*agency/i.test(t)],
  ["search-results", (t) => /\bseo\b/i.test(t)],
  ["template", (t) => /sample apps?|demo projects?/i.test(t)],
  ["time-zones", (t) => /\bindia/i.test(t)],
  ["integrations", (t) => /\bintegration/i.test(t)],
  ["ad-slot", (t) => /paid ads|advertis/i.test(t)],
  ["open-core", (t) => /paying customers|monetiz/i.test(t)],
  ["versus", (t) => /\bvs\b/i.test(titleLead(t))],
  ["benchmarks", (t) => /\breviews?\b/i.test(t)],
  ["readme", (t) => /\breadme\b/i.test(t)],
  ["trending", (t) => /trending|trendshift/i.test(t)],
  ["metrics", (t) => /\bmetrics\b/i.test(t) && /open[- ]source|github|stars/i.test(t)],
  ["show-hn", (t) => /hacker news|show hn/i.test(t)],
  ["star-history", (t, tags) => /github|open[- ]source/i.test(t) || tags.some((tag) => /^(github|open-source)$/i.test(tag))],
  ["llms-txt", (t) => /llms\.txt/i.test(t)],
  ["tutorial", (t) => /developer tutorial/i.test(t)],
  ["docs-index", (t) => /documentation best practices/i.test(t)],
  ["quickstart", (t) => /\bdocs\b|documentation/i.test(t)],
  ["answer", (t) => /chatgpt|perplexity/i.test(t)],
  ["scorecard", (t) => /visibility/i.test(t)],
  ["funnel", (t) => /\broi\b/i.test(t)],
  ["dx-audit", (t) => /\baudit\b/i.test(t)],
  ["creator-fit", (t) => /influencer/i.test(t) && /\bfit\b/i.test(t)],
  ["creator-post", (t) => /influencer/i.test(t)],
  ["pricing", (t) => /\bcosts?\b/i.test(t)],
  ["checklist", (t) => /mistake/i.test(t)],
  ["community", (t) => /communit/i.test(t)],
  ["projects", (t) => /projects/i.test(t)],
  ["calendar", (t) => /calendar/i.test(t)],
  ["alternatives", (t) => /alternatives?\b|comparison/i.test(t)],
  ["cross-post", (t) => /cross-post|hashnode/i.test(t)],
  ["content", (t) => /content/i.test(t)],
  ["launch-video", (t) => /\blaunch videos?\b/i.test(t)],
  ["demo-script", (t) => /\bscript\b/i.test(t)],
  ["video", (t) => /\bvideos?\b/i.test(t)],
  ["youtube", (t) => /youtube/i.test(t)],
  ["what-is", (t) => /^what is/i.test(t)],
  ["build", (t) => /^build\b|step-by-step/i.test(t)],
  ["hello-world", (t) => /hello world/i.test(t)],
  ["devrel", (t) => /devrel for startups/i.test(t)],
  ["viral-launch", (t) => /\bviral\b/i.test(t) && /\blaunch/i.test(t)],
  ["launch-post", (t) => /\blaunch/i.test(t) && /\bon x\b|twitter/i.test(t)],
  ["launch-plan", (t) => /\blaunch/i.test(t)],
  ["thread", (t) => /reddit/i.test(t)],
];

/** The illustration the title picks, or the Studio1 mark when nothing matches. */
export function autoCoverArt(title: string, tags: readonly string[] = []): CoverArtKey {
  return RULES.find(([, test]) => test(title, tags))?.[0] ?? "mark";
}

/** The writer's choice when it's valid, else the title's pick. */
export function coverArtFor(post: CoverPost): CoverArtKey {
  return isCoverArt(post.coverArt) ? post.coverArt : autoCoverArt(post.title, post.tags);
}
