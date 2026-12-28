import { AGENCY_LISTS, agencyListPath } from "@/data/agency-lists";
import { getListedPosts, type BlogPostMeta } from "@/lib/blog";
import { getAllCaseStudies } from "@/lib/case-studies";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { baseUrl } from "@/lib/site";

/**
 * /llms.txt, built from the content. The prose sections are curated below;
 * "Results and case studies" and "Guides" are generated, so a new case study or
 * post appears without editing this file.
 */

const HEADER = `# Studio1

> DevRel and developer marketing agency for DevTools: technical content, docs, video, launches, GitHub growth, and community.

Studio1 (studio1hq.com, also written Studio1HQ) is a DevRel and developer marketing agency, incorporated in India and working with teams worldwide. It is not related to PreSonus Studio One or to other companies named Studio1. It helps developer-focused companies grow adoption through technical content marketing, GitHub and open-source growth, developer documentation and DX audits, developer video production, and developer relations campaigns. The team builds README and onboarding fixes, demo projects, tutorials, docs, videos, launches, community programs, and distribution across Reddit, daily.dev, X, LinkedIn, Dev.to, and live events.

Selected results: Memori grew from launch to 12,000+ GitHub stars. Corsair went from about 300 to 2,000 GitHub stars in five weeks. OpenLore grew from ~135 to 1,700+ GitHub stars in one month. Every number, with sources, is on the Results page.`;

const SERVICES = `- [All Services](https://www.studio1hq.com/services): Every Studio1 service on one page, grouped into content (technical content, docs, video) and growth (DevRel, GitHub, influencer management, launches, Reddit, distribution, AEO), with where to start.
- [GitHub Growth Agency](https://www.studio1hq.com/github-growth-agency): Open-source and GitHub growth: README and onboarding fixes, demo projects, launch positioning, community distribution, talks, and hackathons.
- [Technical Content Marketing Agency for Developer Tools](https://www.studio1hq.com/technical-content-marketing): Developer tutorials, integration guides, comparisons, SEO articles, and code-rich content written by engineers, plus distribution on Reddit, X, LinkedIn, Dev.to, and daily.dev.
- [Developer Documentation & DX Audits](https://www.studio1hq.com/developer-documentation-dx-audit): Documentation audits, onboarding reviews, API clarity, quickstarts, reference docs, and developer experience improvements.
- [Developer Video and Demo Production](https://www.studio1hq.com/developer-video-production): Product demo videos, demo projects developers can run, technical demos, product walkthroughs, long-form tutorials, Shorts, scripts, edits, thumbnails, and publishing support.
- [Product Launch Service](https://www.studio1hq.com/product-launch-service): Developer tool launches: launch plan, demo video, launch posts, launch day across Reddit, Hacker News, X, LinkedIn, and Product Hunt, and a launch week that turns the spike into users.
- [SEO and AEO Agency](https://www.studio1hq.com/aeo-agency): SEO and answer engine optimization for developer tools: answer-ready content, comparison pages and docs, llms.txt and AI crawler access, and checks on whether a client shows up in ChatGPT, Perplexity, and Google AI.
- [Reddit Marketing Agency](https://www.studio1hq.com/reddit-marketing-agency): Organic Reddit marketing for developer tools: subreddit research, technical posts, launch threads, and community engagement. 304K+ Reddit impressions for Entelligence AI; one Entelligence AI post reached 205K views.
- [Developer Content Distribution](https://www.studio1hq.com/developer-content-distribution): Every piece rebuilt for Reddit, X, LinkedIn, daily.dev, Dev.to, and YouTube, with community engagement and measurement. 304K+ Reddit impressions for Entelligence AI; 100K+ impressions in one month for OpenLore.
- [Influencer Marketing Agency](https://www.studio1hq.com/influencer-marketing-agency): Influencer management for developer tools and AI: creator campaigns on X, YouTube, LinkedIn, Instagram, and TikTok, UGC programs, launch amplification, and campaign reporting.
- [Hackathon Agency](https://www.studio1hq.com/hackathons): Studio1 designs and runs hackathons for DevTools companies, online or in person: challenge design, promotion, onboarding, mentors, judging, and a post-event report. Buildathon 2026 passed 500 registrations and 100 project submissions. Also lists upcoming Studio1 hackathons.
- [Developer Relations & Growth Campaigns](https://www.studio1hq.com/developer-relations-growth-campaigns): DevRel as a service: developer advocacy, community programs, product launches, organic growth campaigns, and creator programs.`;

/** "A, B, and C". */
const andList = (items: string[]) =>
  items.length < 3
    ? items.join(" and ")
    : `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;

/** One line per "best X agencies" list (data/agency-lists.ts). */
const AGENCY_LIST_LINES = AGENCY_LISTS.map(
  (list) =>
    `- [${list.title}](${baseUrl}${agencyListPath(list)}): ${andList([list.studio1, ...list.agencies].map((agency) => agency.name))}, with services, clients, and public pricing from each agency's own site.`,
).join("\n");

const COMPARISONS = `${AGENCY_LIST_LINES}
- [Studio1 vs Draft.dev](https://www.studio1hq.com/compare/studio1-vs-draft-dev): Content, AEO, GitHub growth, launches, DevRel, paid growth, terms, and pricing compared.
- [Studio1 vs Infrasity](https://www.studio1hq.com/compare/studio1-vs-infrasity): Technical content, GitHub growth, launches, DevRel, and pricing compared.
- [Studio1 vs Hackmamba](https://www.studio1hq.com/compare/studio1-vs-hackmamba): Content, docs, DevRel, GitHub growth, launches, paid media, pricing, and clients compared.
- [Studio1 vs Literally.dev](https://www.studio1hq.com/compare/studio1-vs-literally-dev): AEO, technical content, launches, GitHub growth, DevRel, terms, and pricing compared.`;

const KEY_PAGES = `- [Homepage](https://www.studio1hq.com/)
- [Case Studies](https://www.studio1hq.com/case-studies): Outcomes from GitHub growth, technical content, docs, DevRel, and video work.
- [Testimonials](https://www.studio1hq.com/testimonials): Named quotes from founders, DevRel leads, and marketers at client teams.
- [About Us](https://www.studio1hq.com/about-us)
- [Blog](https://www.studio1hq.com/blog): All articles, including AI model reviews and news.
- [RSS Feed](https://www.studio1hq.com/feed.xml): Machine-readable feed of Studio1 blog posts.
- Blog posts as Markdown: every post at https://www.studio1hq.com/blog/<slug> is also available as clean Markdown at https://www.studio1hq.com/blog/<slug>.md.
- [llms-full.txt](https://www.studio1hq.com/llms-full.txt): This file plus the full text of every case study and guide listed here.
- [Products](https://www.studio1hq.com/product): Studio1-built tools, including Raah and AssetSnip.
- [Careers](https://www.studio1hq.com/careers)
- [Pricing](https://www.studio1hq.com/pricing): Studio1's one public price is the DX audit: $2,000 fixed, delivered in 2 weeks, covering one product's developer path, one SDK's docs and quickstart, the GitHub README and an AI-readiness check. All other work is scoped on a call.
- [Free Startup and AI Credits](https://www.studio1hq.com/startup-credits): A directory of free credit programs for startups, AI builders and open-source teams that are open right now, with category pages for AI APIs, cloud, databases, web search and more, and the full list as JSON at https://www.studio1hq.com/startup-credits.json.
- [Startup Graveyard](https://www.studio1hq.com/startup-graveyard): Startups of every era that shut down, sold their team or pivoted, with what they built, when they died, funding raised, the cause, a source for every entry and a second-life idea for each; plus [products Google shut down](https://www.studio1hq.com/startup-graveyard/google). The data is available as JSON at https://www.studio1hq.com/startup-graveyard.json.
- [AI Startup Graveyard](https://www.studio1hq.com/ai-startup-graveyard): AI, agent, vibe coding and devtool startups that shut down, were acqui-hired or pivoted since 2022, with the date, funding raised, the cause (including ones killed by a model-provider launch), a source for every entry, and a "second life" idea for each. The data is available as JSON at https://www.studio1hq.com/ai-startup-graveyard.json.
- [Launch Directories](https://www.studio1hq.com/launch-directories): Places to launch and list a product, from Product Hunt, DevHunt and Peerlist to developer communities, AI, devtool and MCP directories, review sites and newsletters, each checked on its own site, with the full list as JSON at https://www.studio1hq.com/launch-directories.json.
- [AI Ambassador Programs](https://www.studio1hq.com/ambassador-programs): Ambassador, campus and creator programs from AI and developer-tool companies that are open right now, each checked on the company's own page, with who can apply, what you get and which pay cash; plus the Studio1 Ambassador waitlist.
- [Open Source](https://www.studio1hq.com/oss): Studio1's open-source work: Awesome AI Apps (138 runnable LLM apps and agents covering RAG, MCP, voice, memory, multi-agent workflows and fine-tuning) and the Studio1-OSS GitHub org (OpenDuet, OpenCrewBot, NConnect, Codetrail and more), with a searchable index of hand-picked projects.
- [DevRel Cohort](https://www.studio1hq.com/devrel-cohort): A four-week, hands-on program by Studio1 for people breaking into developer relations; top participants get interviews at Studio1 and partner referrals.
- [Brand Assets](https://www.studio1hq.com/brand): The Studio1 brand page: the Studio1 Sans typeface (free under the SIL OFL), colors, logo files, and the design system with tokens, CSS, a Tailwind preset, and DESIGN.md rules for designers, developers, and AI tools. Downloads for the fonts and the full kit.
- [Team](https://www.studio1hq.com/team): The Studio1 team: the two co-founders, then the writers, developer advocates and builders who do the work.
- [Events](https://www.studio1hq.com/events): Conferences, hackathons, meetups, podcasts and livestreams the Studio1 team has spoken at, run or joined, from KubeCon and CityJS to campus hackathons across India.
- [Community](https://www.studio1hq.com/community): Studio1 community meetups and hackathons: what is coming up, the cities the team has run or joined events in, and how to host one.
- [Calendar](https://www.studio1hq.com/calendar): Studio1 events laid out month by month, each linking to its entry on the Events page.
- [DevRel Jobs](https://www.studio1hq.com/devrel-jobs): A curated board of developer relations, developer advocacy, and community roles.
- [Terms of Use](https://www.studio1hq.com/terms)
- [Privacy Policy](https://www.studio1hq.com/privacy)`;

const PROJECTS = `- [Awesome AI Apps](https://github.com/Arindam200/awesome-ai-apps): Open-source collection of 138 runnable LLM apps and agents (RAG, MCP, voice, memory, multi-agent workflows, fine-tuning), maintained by Studio1 co-founder Arindam Majumder.
- [Awesome LLM Benchmarks](https://awesomellmbenchmarks.com/): Open-source platform that puts benchmarks for open and closed models in one place, with the methods published next to the scores.`;

const PRODUCTS = `- [Raah](https://raah.dev): Web analytics and real-user observability for developers and SaaS teams.
- [AssetSnip](https://assetsnip.com): Website asset extraction for design research and handoff.`;

const TEAM = `- **[Arindam Majumder](https://www.studio1hq.com/blog/author/arindam-majumder)**: Co-founder. Developer advocate, open-source contributor, and technical writer who has reached 270k+ developers.
- **[Amitesh Anand](https://www.studio1hq.com/blog/author/amitesh-anand)**: Co-founder. Technical writer and developer advocate with 80k+ published words across major tech platforms.
- **Shivay Lamba**: ML engineer and open-source advocate.`;

const CONTACT = `- Email: contact@studio1hq.com
- Book a call: https://cal.com/studio1/collab
- X: https://x.com/Studio1HQ
- LinkedIn: https://www.linkedin.com/company/studio1hq/
- GitHub: https://github.com/Studio1HQ`;

const RESULTS_LINE = `- [Results](https://www.studio1hq.com/results): Every Studio1 result in one place, with links to case studies and public sources.`;

/** Curated one-liners, in today's order. Studies not listed fall back to their own description. */
const CASE_STUDY_OVERRIDES: Record<
  string,
  { name: string; description: string }
> = {
  memori: {
    name: "Memori",
    description:
      "0 to 12,000+ GitHub stars through a community-led open-source launch; the Reddit launch post reached 50K+ impressions; 12 hands-on demo agents shipped.",
  },
  corsair: {
    name: "Corsair",
    description:
      "GitHub stars grew from about 300 to 2,000 in roughly five weeks through onboarding audits, example projects, README work, and student hackathons.",
  },
  openlore: {
    name: "OpenLore",
    description:
      "12x GitHub star growth, from ~135 to 1,700+ in one month; 100K+ impressions across daily.dev, X, LinkedIn, and Reddit; #2 trending in Go on Trendshift.",
  },
  "entelligence-ai": {
    name: "Entelligence AI",
    description:
      "304K+ Reddit impressions from technical blogs, deep dives, and developer distribution.",
  },
  scrapegraph: {
    name: "ScrapeGraphAI",
    description:
      "265K+ social and community reach from practical AI agent demo projects.",
  },
  permit: {
    name: "Permit.io",
    description:
      'First-page Google rankings for high-intent authorization queries such as "RBAC in Supabase".',
  },
  litellm: {
    name: "LiteLLM",
    description:
      "Documentation revamp with separate SDK and Gateway quickstarts, publicly endorsed by LiteLLM's CEO.",
  },
  webcrumbs: {
    name: "Webcrumbs",
    description:
      'Comparison SEO content for "v0 alternative" searches, distributed across DEV and Medium.',
  },
  tensorlake: {
    name: "Tensorlake",
    description:
      "Diagram-led AI infrastructure tutorials that surfaced in Google results for high-intent developer searches.",
  },
  ittybit: {
    name: "Ittybit",
    description:
      "Team-facing cookbooks and code examples verified against product behavior.",
  },
  jozu: {
    name: "Jozu",
    description:
      "DevRel for KitOps: DevFest Pune and KubeCon India representation, Jozu Champions program support, and technical content.",
  },
};

export const GUIDE_GROUPS = [
  "Developer marketing and DevRel",
  "Technical content marketing",
  "GitHub and open-source growth",
  "Launches",
  "Distribution, Reddit and creators",
  "Developer video",
  "Docs and developer experience",
  "AI search (AEO and GEO) for devtools",
] as const;

type GuideGroup = (typeof GUIDE_GROUPS)[number];

/** Curated group, title and description per post, in today's order. */
const GUIDE_OVERRIDES: Record<
  string,
  { group: GuideGroup; title: string; description: string }
> = {
  "what-is-developer-marketing": {
    group: "Developer marketing and DevRel",
    title: "What Is Developer Marketing? A Strategy Guide for Devtools",
    description:
      "What developer marketing is, how developers find and adopt tools in 2026, the funnel and metrics per stage, channels, budgets, and a 90-day strategy.",
  },
  "developer-event-marketing": {
    group: "Developer marketing and DevRel",
    title:
      "Developer Event Marketing: Hackathon and Conference Sponsorship Costs and ROI",
    description:
      "2026 sponsorship prices for KubeCon and PyCon, who attends, what hackathon research shows, how to run booths and hackathon tracks, and cost per activated developer.",
  },
  "devrel-vs-developer-marketing": {
    group: "Developer marketing and DevRel",
    title: "DevRel vs Developer Marketing",
    description:
      "The difference between DevRel and developer marketing, and how strong teams combine both.",
  },
  "devrel-for-startups": {
    group: "Developer marketing and DevRel",
    title: "DevRel for Startups",
    description:
      "What DevRel owns from pre-PMF to Series A, why founder-led DevRel works early, when to make the first DevRel hire, and how to measure it.",
  },
  "fractional-devrel": {
    group: "Developer marketing and DevRel",
    title: "Fractional DevRel",
    description: "What fractional DevRel is, what it costs, and who it is for.",
  },
  "devrel-agency-vs-in-house-devrel-hire": {
    group: "Developer marketing and DevRel",
    title: "DevRel Agency vs In-House DevRel Hire",
    description: "Costs, timelines, and when each option fits.",
  },
  "developer-adoption-without-devrel-team": {
    group: "Developer marketing and DevRel",
    title: "How to Get Developer Adoption Without a DevRel Team",
    description:
      "A playbook for early-stage devtools: split the DevRel job across the team, fix the first run, answer evaluation questions, distribute where developers talk, and know when to bring in outside help.",
  },
  "how-to-measure-devrel-roi": {
    group: "Developer marketing and DevRel",
    title: "How to Measure DevRel ROI",
    description:
      "A metric tree from reach to revenue, attribution that works for developers, and a monthly DevRel scorecard template.",
  },
  "common-mistakes-developer-products": {
    group: "Developer marketing and DevRel",
    title:
      "Common Mistakes Startups Make When Building Developer-First Products",
    description:
      "Developer adoption mistakes around onboarding, docs, communities, awareness, and DevRel timing.",
  },
  "why-developer-communities-matter": {
    group: "Developer marketing and DevRel",
    title: "Why Active Developer Communities Matter for Early-Stage Startups",
    description:
      "How DevRel, trust, technical education, and open communities help early developer products grow.",
  },
  "technical-content-marketing-for-devtools": {
    group: "Technical content marketing",
    title:
      "Technical Content Marketing for Developer Tools: The Complete Guide",
    description:
      "Content types for each stage, how to pick topics, a quality bar, AEO, and how to choose an agency.",
  },
  "is-technical-writing-dead": {
    group: "Technical content marketing",
    title:
      "Is Technical Writing Dead? What AI Means for Your Docs, Blogs and Developer Content",
    description:
      "How AI-written content performs in Google and AI answers, AI agents as docs readers, what to automate vs keep human, and how devtool teams should staff writing.",
  },
  "devtool-content-calendar": {
    group: "Technical content marketing",
    title: "How to Build a Content Calendar for a Developer Tool",
    description:
      "A 12-week developer content calendar: topic sources, a mix by job, cadence by team size, release anchors and review SLAs.",
  },
  "comparison-alternatives-pages-for-developers": {
    group: "Technical content marketing",
    title: "Comparison and Alternatives Pages That Convert Developers",
    description:
      "The four comparison page types, a template, honest verdicts, upkeep, AI citations, and how to measure signups.",
  },
  "technical-writer-vs-content-agency": {
    group: "Technical content marketing",
    title: "Technical Writer vs Content Agency",
    description:
      "Full-time, freelance, agency and hybrid options for a devtool: cost, time to first piece and red flags.",
  },
  "developer-tool-content-roi-beyond-pageviews": {
    group: "Technical content marketing",
    title:
      "How Developer Tool Companies Can Measure Content ROI Beyond Pageviews",
    description:
      "Measuring developer content ROI through intent, activation, and adoption.",
  },
  "why-software-companies-invest-in-content": {
    group: "Technical content marketing",
    title: "Why Software Companies Are Doubling Down on Content in 2026",
    description:
      "Why content compounds for software and devtool companies, and which types convert.",
  },
  "how-to-grow-an-open-source-project": {
    group: "GitHub and open-source growth",
    title: "How to Grow an Open Source Project",
    description:
      "12 steps that bring real users and contributors: README, quickstart, beginner issues, launches, community, and a 30-day plan.",
  },
  "how-to-get-github-stars-open-source-launch": {
    group: "GitHub and open-source growth",
    title: "How to Get More GitHub Stars for Your Open-Source Launch",
    description:
      "A step-by-step playbook: prelaunch prep, README, Show HN, Reddit, X, Product Hunt, demos, and community loops, with results from Memori, OpenLore, and Corsair.",
  },
  "github-readme-best-practices": {
    group: "GitHub and open-source growth",
    title: "How to Write a GitHub README That Converts Visitors Into Users",
    description:
      "The first screen, a three-command quickstart, comparisons, the About sidebar, and a copy-paste README template.",
  },
  "how-to-trend-on-github": {
    group: "GitHub and open-source growth",
    title: "How to Get Your Repo on GitHub Trending and Trendshift",
    description:
      "What seems to move GitHub trending, landing launch stars in 48 hours, fixing your repo's language, Trendshift, and avoiding fake stars.",
  },
  "open-source-metrics-beyond-stars": {
    group: "GitHub and open-source growth",
    title: "Open Source Metrics Beyond GitHub Stars",
    description:
      "Traffic, downloads, dependents, CHAOSS health metrics, telemetry and a monthly scorecard that show real adoption.",
  },
  "build-your-own-grok-bot-opencrewbot": {
    group: "GitHub and open-source growth",
    title: "Build Your Own Grok Bot with OpenCrewBot",
    description:
      "Set up OpenCrewBot, Studio1's open-source team of AI bots, try it without API keys, then connect models, tools, and apps.",
  },
  "how-to-launch-a-developer-tool": {
    group: "Launches",
    title: "How to Launch a Developer Tool",
    description:
      "A launch strategy from six weeks out to week two: launch types, a timeline, an asset checklist, channels, launch day and what to measure.",
  },
  "product-hunt-launch-playbook": {
    group: "Launches",
    title: "How to Launch a Developer Tool on Product Hunt",
    description:
      "A step-by-step launch playbook: prep, the listing, launch day, Show HN and launch week, with results from Webcrumbs and Permit.io.",
  },
  "how-to-launch-on-hacker-news-show-hn": {
    group: "Launches",
    title: "How to Launch on Hacker News: A Show HN Guide",
    description:
      "What qualifies, how to write the title and first comment, launch-day behavior, reposts, and how to measure results.",
  },
  "how-to-launch-a-developer-tool-on-x": {
    group: "Launches",
    title: "How to Launch a Developer Tool on X",
    description:
      "Data from 520 devtool launches in 2026, X's open-source ranking code, a creator plan, templates and 8 launches broken down.",
  },
  "how-to-distribute-technical-content-reddit-x-youtube": {
    group: "Distribution, Reddit and creators",
    title:
      "How to Distribute Technical Content to Developers on Reddit, X and YouTube",
    description:
      "A channel-by-channel distribution playbook for Reddit, X, YouTube, daily.dev, Hacker News, LinkedIn, and Dev.to, with a one-week repurposing schedule and results from Entelligence AI, OpenLore, Memori, and Nebius.",
  },
  "reddit-marketing-for-developer-tools": {
    group: "Distribution, Reddit and creators",
    title: "Reddit Marketing for Developer Tools",
    description:
      "How to market a developer tool on Reddit: choosing subreddits, posts developers upvote, self-promotion rules, staying in the comments, and measuring, with real post data from Entelligence AI, Memori and Nebius.",
  },
  "cross-posting-dev-to-hashnode-medium": {
    group: "Distribution, Reddit and creators",
    title:
      "Dev.to, Hashnode, or Medium: Where to Cross-Post Technical Articles",
    description:
      "Which platform fits, canonical setup on each, safe timing, and a copy-paste checklist.",
  },
  "developer-influencer-marketing": {
    group: "Distribution, Reddit and creators",
    title: "Developer Influencer Marketing: Costs, Formats, and Results",
    description:
      "When paying creators works, formats and costs, how to vet them, a brief template, disclosure rules and tracking.",
  },
  "developer-influencer-marketing-strategy": {
    group: "Distribution, Reddit and creators",
    title: "Developer Influencer Marketing Strategy: Why Fit Beats Reach",
    description:
      "How to find and seed the right creators, and a 90-day program judged on activation, not views.",
  },
  "developer-video-marketing": {
    group: "Developer video",
    title: "Developer Video Marketing",
    description:
      "The formats that work for devtools, who makes demo videos, a script template, repurposing, and the metrics that show it works.",
  },
  "how-to-script-a-technical-demo-video": {
    group: "Developer video",
    title: "How to Script a Technical Demo Video Developers Will Watch",
    description:
      "Five beats, a time/screen/voiceover table, a filled-in example, terminal hygiene, edits and cutdowns.",
  },
  "youtube-for-developer-tools": {
    group: "Developer video",
    title: "YouTube for Developer Tools",
    description:
      "What to publish, picking topics from search, titles, chapters, Shorts, creators, metrics and a 90-day channel plan.",
  },
  "developer-documentation-best-practices": {
    group: "Docs and developer experience",
    title: "Developer Documentation Best Practices",
    description:
      "Four doc types, quickstarts that work, tested code, helpful errors, AI-readable pages, a checklist and an audit plan.",
  },
  "what-a-dx-audit-covers": {
    group: "Docs and developer experience",
    title: "What a DX Audit Covers",
    description:
      "What a developer experience audit reviews, the 10 problems it most often finds, and a 30-minute mini audit you can run today.",
  },
  "time-to-first-hello-world": {
    group: "Docs and developer experience",
    title: "Time to First Hello World",
    description:
      "How to measure how long a new developer takes to get your product working, find the blockers, and cut onboarding time.",
  },
  "how-to-get-your-tool-recommended-by-chatgpt-perplexity-google": {
    group: "AI search (AEO and GEO) for devtools",
    title:
      "How to Get Your Tool Recommended by ChatGPT, Perplexity, and Google",
    description:
      "AEO, GEO, crawler access, documentation strategy, comparison pages, community mentions, schema, and llms.txt for developer tools.",
  },
  "how-to-measure-devtool-visibility-in-ai-answers": {
    group: "AI search (AEO and GEO) for devtools",
    title: "How to Measure Your Devtool's Visibility in AI Answers",
    description:
      "A two-hour spreadsheet audit of how often AI tools mention, recommend, link to, and accurately describe your devtool.",
  },
  "developer-docs-as-aeo-asset": {
    group: "AI search (AEO and GEO) for devtools",
    title: "Developer Docs as Your Best AEO Asset",
    description:
      "How to structure developer documentation so AI answers cite it.",
  },
  "llms-txt-explained-developer-tools-guide": {
    group: "AI search (AEO and GEO) for devtools",
    title: "llms.txt Explained",
    description:
      "What llms.txt is, whether it improves AI visibility or SEO, and a practical template for developer tools.",
  },
};

/** Tag rules for posts without an override: first matching group wins. */
const TAG_GROUPS: [GuideGroup, string[]][] = [
  ["AI search (AEO and GEO) for devtools", ["aeo", "geo", "llms-txt"]],
  ["Launches", ["launches", "product-launch", "product-hunt", "hacker-news"]],
  ["Developer video", ["developer-video", "youtube"]],
  ["GitHub and open-source growth", ["github", "open-source"]],
  [
    "Distribution, Reddit and creators",
    ["distribution", "reddit", "influencer-marketing", "x-twitter"],
  ],
  ["Technical content marketing", ["technical-content", "content-marketing"]],
  [
    "Docs and developer experience",
    [
      "documentation",
      "developer-experience",
      "dx-audit",
      "onboarding",
      "technical-writing",
    ],
  ],
  [
    "Developer marketing and DevRel",
    [
      "devrel",
      "developer-marketing",
      "community",
      "events",
      "hiring",
      "strategy",
    ],
  ],
];

/** On-topic by tag but not a guide (a software-history piece with an open-source tag). */
const EXCLUDED_POSTS = new Set(["arpanet-coding-agent-software-evolution"]);

/** The two AEO/GEO hubs lead their group. */
const FIRST_IN_GROUP = [
  "answer-engine-optimization-guide",
  "generative-engine-optimization-guide",
];

type Guide = {
  slug: string;
  group: GuideGroup;
  title: string;
  description: string;
};

function groupForTags(tags: string[]): GuideGroup | null {
  for (const [group, groupTags] of TAG_GROUPS) {
    if (tags.some((tag) => groupTags.includes(tag))) return group;
  }
  return null;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Listed (non-draft, non-unlisted) on-topic posts with their group, in output order. */
function buildGuides(posts: BlogPostMeta[]): Guide[] {
  const overrideSlugs = Object.keys(GUIDE_OVERRIDES);
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const guides: Guide[] = [];

  for (const slug of overrideSlugs) {
    const post = bySlug.get(slug);
    if (!post) continue;
    guides.push({ slug, ...GUIDE_OVERRIDES[slug] });
  }

  // getListedPosts is newest first, so new posts follow in that order.
  for (const post of posts) {
    if (GUIDE_OVERRIDES[post.slug] || EXCLUDED_POSTS.has(post.slug)) continue;
    const group = groupForTags(post.tags);
    if (!group) continue;
    guides.push({
      slug: post.slug,
      group,
      title: oneLine(post.title),
      description: oneLine(post.description),
    });
  }

  return GUIDE_GROUPS.flatMap((group) => {
    const inGroup = guides.filter((guide) => guide.group === group);
    const first = FIRST_IN_GROUP.flatMap((slug) =>
      inGroup.filter((guide) => guide.slug === slug),
    );
    return [...first, ...inGroup.filter((guide) => !first.includes(guide))];
  });
}

function guideLine(guide: Guide): string {
  const line = `- [${guide.title}](${baseUrl}/blog/${guide.slug})`;
  return guide.description ? `${line}: ${guide.description}` : line;
}

/** Slugs of every post in the Guides section, in order (llms-full.txt reads these). */
export function getGuideSlugs(): string[] {
  return buildGuides(getListedPosts()).map((guide) => guide.slug);
}

function caseStudiesSection(): string {
  const studies = getAllCaseStudies(DEFAULT_LOCALE);
  const known = Object.keys(CASE_STUDY_OVERRIDES);
  const existing = known.flatMap((slug) => {
    const study = studies.find((item) => item.slug === slug);
    return study ? [{ study, ...CASE_STUDY_OVERRIDES[slug] }] : [];
  });
  const added = studies
    .filter((study) => !CASE_STUDY_OVERRIDES[study.slug])
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .map((study) => ({
      study,
      name: study.client,
      description: oneLine(study.description),
    }));
  const lines = [...existing, ...added].map(
    ({ study, name, description }) =>
      `- [${name}](${baseUrl}/case-studies/${study.slug}): ${description}`,
  );
  return [RESULTS_LINE, ...lines].join("\n");
}

function guidesSection(): string {
  const guides = buildGuides(getListedPosts());
  return GUIDE_GROUPS.flatMap((group) => {
    const inGroup = guides.filter((guide) => guide.group === group);
    return inGroup.length
      ? [`### ${group}`, "", ...inGroup.map(guideLine), ""]
      : [];
  })
    .join("\n")
    .trim();
}

/** The full text of /llms.txt. */
export function buildLlmsTxt(): string {
  return (
    [
      HEADER,
      "## Services",
      SERVICES,
      "## Comparisons",
      COMPARISONS,
      "## Results and case studies",
      caseStudiesSection(),
      "## Guides",
      guidesSection(),
      "## Key pages",
      KEY_PAGES,
      "## Projects we run",
      PROJECTS,
      "## Products",
      PRODUCTS,
      "## Team",
      TEAM,
      "## Contact",
      CONTACT,
    ].join("\n\n") + "\n"
  );
}
