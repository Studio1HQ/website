import { STUDIO1_PRICING_LINE } from "@/lib/pricing";
import type { FAQItem } from "@/components/landing/faq";

export type ComparisonRow = {
  label: string;
  studio1: string;
  competitor: string;
};

export type Comparison = {
  slug: string;
  competitor: string;
  competitorUrl: string;
  /**
   * The competitor's own mark (square, from its site, under
   * public/assets/compare), shown in place of the ink monogram.
   */
  logo?: string;
  /** Title tag and H1. */
  title: string;
  description: string;
  keywords: string[];
  /** Answer-first summary at the top of the page. */
  shortAnswer: string;
  rows: ComparisonRow[];
  chooseStudio1: string[];
  chooseCompetitor: string[];
  faqs: FAQItem[];
  /** Pages the competitor facts come from. */
  sources: { label: string; href: string }[];
  /** When the competitor's site was last checked (YYYY-MM-DD). */
  checked: string;
};

/** Studio1's own column, shared by every comparison. */
const STUDIO1 = {
  focus: "DevRel and developer marketing for DevTools",
  team: "Studio1's own engineers and writers",
  pricing: STUDIO1_PRICING_LINE,
  term: "No lock-in",
  // need-review
  // clients: "Nebius, Memori, LiteLLM, Permit.io, Jozu",
  clients: "Memori, LiteLLM, Permit.io, Jozu, OpenLore",
};

export const COMPARISONS: Comparison[] = [
  {
    slug: "studio1-vs-draft-dev",
    competitor: "Draft.dev",
    competitorUrl: "https://draft.dev/",
    logo: "/assets/compare/draft-dev.webp",
    title: "Draft.dev Alternative: Studio1 vs Draft.dev Compared",
    description:
      "A Draft.dev alternative for devtools: Studio1 vs Draft.dev compared on content, AEO, GitHub growth, launches, DevRel, terms, and pricing.",
    keywords: [
      "Draft.dev alternative",
      "Studio1 vs Draft.dev",
      "Draft.dev competitors",
      "technical content agency comparison",
    ],
    shortAnswer:
      "Studio1 is a Draft.dev alternative for devtool teams whose content has to drive open-source adoption, launches and community as well as search traffic. Draft.dev is a content-led go-to-market agency for developer tools and AI platforms: technical content, SEO and AEO, distribution through its 7,000+ developer network, video, and paid growth, from $9K a month with a 3-month minimum. Studio1 also writes technical content and runs AEO, and adds GitHub and open-source growth, product launches, docs and DX audits, and DevRel such as talks and hackathons, with no lock-in. Choose Draft.dev for a large content program with paid ads; choose Studio1 when content has to drive open-source adoption, launches, and community.",
    rows: [
      {
        label: "Focus",
        studio1: STUDIO1.focus,
        competitor:
          "Content-led go-to-market for developer tools and AI platforms",
      },
      {
        label: "Blog posts and tutorials",
        studio1: "Yes",
        competitor: "Yes",
      },
      {
        label: "Comparison and SEO pages",
        studio1: "Yes",
        competitor: "Yes, with SEO and AEO research",
      },
      {
        label: "AI search (AEO)",
        studio1:
          "Yes: an AEO service. Client posts are cited in Google AI Overviews and ChatGPT",
        competitor: "Yes, with monthly AI citation tracking",
      },
      {
        label: "Developer video",
        studio1: "Yes: demos, tutorials, and Shorts",
        competitor: "Yes: technical videos and short clips made from articles",
      },
      {
        label: "Docs and DX audits",
        studio1: "Yes: docs, plus DX audits",
        competitor:
          "Technical documentation, including API reference docs; DX audits not listed",
      },
      {
        label: "GitHub and open-source growth",
        studio1: "Yes: README, onboarding, demos, and launches",
        competitor: "Not listed on their site",
      },
      {
        label: "Product launches",
        studio1: "Yes: Reddit, Hacker News, X, LinkedIn, and Product Hunt",
        competitor: "Content programs for new products and features",
      },
      {
        label: "Distribution",
        studio1:
          "Reddit, X, LinkedIn, daily.dev, Dev.to, YouTube, and developer creators",
        competitor:
          "Developers in its 7,000+ network share pieces on LinkedIn, X, dev.to, and Hacker News",
      },
      {
        label: "DevRel: talks, events, community",
        studio1: "Yes: talks, workshops, hackathons, and community programs",
        competitor: "Not listed; they write content for DevRel teams",
      },
      {
        label: "Who does the work",
        studio1: STUDIO1.team,
        competitor:
          "In-house research, checked and code-tested by one of 300+ engineers, then edited",
      },
      {
        label: "Minimum term",
        studio1: STUDIO1.term,
        competitor: "3 months, then month to month",
      },
      {
        label: "Pricing",
        studio1: STUDIO1.pricing,
        competitor: "Plans from $9K a month",
      },
      {
        label: "Example clients",
        studio1: STUDIO1.clients,
        competitor: "Docker, JetBrains, Cloudflare, Redpanda",
      },
    ],
    chooseStudio1: [
      "You're growing an open-source project and need README and onboarding fixes, demos, and launch distribution that turn into GitHub stars. Memori grew to 12,000+ stars, and Corsair went from about 300 to 2,000 in five weeks.",
      "You want a launch run end to end. InsForge's Launch Week drew 1.5M+ views and reached #1 on Product Hunt and GitHub Trending.",
      "You want content and DevRel from one team, with no lock-in: talks, workshops, hackathons, docs and DX audits, and Reddit marketing alongside the writing.",
    ],
    chooseCompetitor: [
      "You want a high-volume content program with paid ads and newsletter or podcast sponsorships alongside it.",
      "You want each piece shared by developers from a 7,000+ network.",
      "A plan from $9K a month with a 3-month minimum fits your budget.",
    ],
    faqs: [
      {
        question: "What is the difference between Studio1 and Draft.dev?",
        answer:
          "Both write technical content and run AEO for developer tools. Draft.dev runs content-led go-to-market programs with a 300+ engineer network, a 7,000+ developer sharing network, and paid growth, from $9K a month. Studio1 adds GitHub and open-source growth, product launches, docs and DX audits, and DevRel such as talks, hackathons, and community programs.",
      },
      {
        question: "Is Studio1 a Draft.dev alternative?",
        answer:
          "Yes, if you need technical content plus open-source growth, launches, or DevRel. If you only need a steady stream of blog posts and tutorials, both are options, and the choice comes down to scope, budget, and fit with your team.",
      },
      {
        question: "Which is better for open-source projects?",
        answer:
          "Studio1 runs GitHub and open-source growth as a service: README and onboarding fixes, demo projects, and launch distribution. Results include Memori growing to 12,000+ GitHub stars and OpenLore going from about 135 to 1,700+ in one month. Draft.dev doesn't list open-source growth as a service on its site.",
      },
      {
        question: "How does pricing compare?",
        answer:
          "Draft.dev lists plans from $9K a month with an initial 3-month minimum, then month to month. Studio1 scopes each engagement on a call and has no lock-in. Book a call with Studio1 and we'll scope the work around your product, channels, and goals.",
      },
    ],
    sources: [
      { label: "Draft.dev homepage", href: "https://draft.dev/" },
      { label: "Draft.dev about", href: "https://draft.dev/about" },
      {
        label: "Draft.dev vs Studio1, on Draft.dev",
        href: "https://draft.dev/compare/studio1",
      },
    ],
    checked: "2026-12-09",
  },
  {
    slug: "studio1-vs-infrasity",
    competitor: "Infrasity",
    competitorUrl: "https://www.infrasity.com/",
    logo: "/assets/compare/infrasity.webp",
    title: "Infrasity Alternative: Studio1 vs Infrasity Compared",
    description:
      "An Infrasity alternative for devtools: Studio1 vs Infrasity compared on technical content, GitHub growth, launches, DevRel, docs, video, and pricing.",
    keywords: [
      "Infrasity alternative",
      "Studio1 vs Infrasity",
      "Infrasity competitors",
      "devtool marketing agency comparison",
    ],
    shortAnswer:
      "Studio1 is an Infrasity alternative for devtool teams that want GitHub and open-source growth, launches and in-person DevRel alongside technical content. Infrasity and Studio1 cover similar ground for devtool teams: technical content, docs, video, Reddit, GitHub marketing, AEO, and DevRel. Infrasity positions itself as a technical content marketing agency for B2B SaaS, with packaged monthly plans for early-stage infra, AI, and devtool startups. Studio1 is a DevRel and developer marketing agency for DevTools; GitHub and open-source growth is one of its strengths, alongside product launches and in-person DevRel, with public results such as Memori's 12,000+ GitHub stars.",
    rows: [
      {
        label: "Focus",
        studio1: STUDIO1.focus,
        competitor:
          "Technical content marketing for B2B SaaS: devtools, AI, infra, and security startups",
      },
      {
        label: "Technical content",
        studio1: "Yes",
        competitor: "Yes",
      },
      {
        label: "SEO and AI search (AEO)",
        studio1: "Yes",
        competitor: "Yes",
      },
      {
        label: "Docs",
        studio1: "Yes, with DX audits",
        competitor: "Yes: product and API documentation",
      },
      {
        label: "Developer video",
        studio1: "Yes",
        competitor: "Yes",
      },
      {
        label: "Reddit marketing",
        studio1: "Yes",
        competitor: "Yes",
      },
      {
        label: "GitHub growth",
        studio1: "Yes: README, onboarding, demos, and launches",
        competitor: "Yes: GitHub marketing service",
      },
      {
        label: "Product launches",
        studio1:
          "Yes: a launch service across Reddit, Hacker News, X, LinkedIn, and Product Hunt",
        competitor:
          "Not a standalone service; launch campaigns mentioned, plus free launch checklists",
      },
      {
        label: "DevRel",
        studio1: "Yes: talks, workshops, hackathons, and community programs",
        competitor: "Yes: DevRel as a service",
      },
      {
        label: "Who does the work",
        studio1: STUDIO1.team,
        competitor:
          "In-house engineers, technical writers, and subject-matter experts",
      },
      {
        label: "Pricing",
        studio1: STUDIO1.pricing,
        competitor:
          "Starter (4 blogs a month) and Scale (6–8 blogs and 2 videos a month) plans; prices not shown",
      },
      {
        label: "Example clients",
        studio1: STUDIO1.clients,
        competitor: "Env0, Terrateam, Firefly, Kubiya.ai, Qodo, Brevo",
      },
    ],
    chooseStudio1: [
      // need-review
      // "You're launching or growing an open-source project and want a team with public GitHub results: Memori to 12,000+ stars, Corsair from about 300 to 2,000 in five weeks, and Nebius's examples library at 16K+.",
      "You're launching or growing an open-source project and want a team with public GitHub results: Memori to 12,000+ stars and Corsair from about 300 to 2,000 in five weeks.",
      "You want a launch run as a service: launch plan, demo video, and launch day across Reddit, Hacker News, X, LinkedIn, and Product Hunt.",
      "You want in-person DevRel as well as content, such as talks at KubeCon India and DevFest, workshops, and hackathons.",
    ],
    chooseCompetitor: [
      "You want a packaged monthly plan with a set number of blogs and videos.",
      "You're an early-stage infra, AI, or security startup, the segment they say they focus on.",
      "You want to start with a 30-day proof of concept, which their pricing page offers.",
    ],
    faqs: [
      {
        question: "What is the difference between Studio1 and Infrasity?",
        answer:
          "Their services overlap: both offer technical content, docs, video, Reddit, GitHub marketing, AEO, and DevRel. Infrasity positions itself as a technical content marketing agency for B2B SaaS with packaged monthly plans. Studio1 is a DevRel and developer marketing agency for DevTools, with GitHub and open-source growth as one strength alongside product launches and in-person DevRel.",
      },
      {
        question: "Is Studio1 an Infrasity alternative?",
        answer:
          "Yes. Teams that want open-source growth with public GitHub results, a launch run end to end, or DevRel at events often choose Studio1. Teams that want a set monthly volume of blogs and videos may prefer a packaged plan like Infrasity's.",
      },
      {
        question: "Which has more GitHub growth results?",
        answer:
          // need-review
          // "Both publish GitHub results. Studio1's public results include Memori growing to 12,000+ GitHub stars, Corsair going from about 300 to 2,000 in five weeks, OpenLore from about 135 to 1,700+ in one month, and Nebius's examples library reaching 16K+ stars. Every number links to its case study on our results page.",
          "Both publish GitHub results. Studio1's public results include Memori growing to 12,000+ GitHub stars, Corsair going from about 300 to 2,000 in five weeks, and OpenLore from about 135 to 1,700+ in one month. Every number links to its case study on our results page.",
      },
      {
        question: "How does pricing compare?",
        answer:
          "Infrasity's pricing page lists Starter and Scale plans by monthly blog and video volume, without prices, and offers a 30-day proof of concept. Studio1 scopes each engagement on a call. Book a call with Studio1 and we'll scope the work around your product, channels, and goals.",
      },
    ],
    sources: [
      { label: "Infrasity homepage", href: "https://www.infrasity.com/" },
      { label: "Infrasity about", href: "https://www.infrasity.com/about" },
      { label: "Infrasity pricing", href: "https://www.infrasity.com/pricing" },
      {
        label: "Infrasity case studies",
        href: "https://www.infrasity.com/case-studies",
      },
    ],
    checked: "2026-10-30",
  },
  {
    slug: "studio1-vs-hackmamba",
    competitor: "Hackmamba",
    competitorUrl: "https://hackmamba.io/",
    logo: "/assets/compare/hackmamba.webp",
    title: "Hackmamba Alternative: Studio1 vs Hackmamba Compared",
    description:
      "A Hackmamba alternative for devtools: Studio1 vs Hackmamba compared on content, docs, DevRel, GitHub growth, launches, pricing, and clients.",
    keywords: [
      "Hackmamba alternative",
      "Studio1 vs Hackmamba",
      "Hackmamba competitors",
      "developer marketing agency comparison",
    ],
    shortAnswer:
      "Studio1 is a Hackmamba alternative for devtool teams that want GitHub and open-source growth and product launches run as services, with public results such as Memori's 12,000+ GitHub stars. Hackmamba and Studio1 both market developer tools with technical content, docs, and DevRel. Hackmamba runs full-cycle developer marketing that includes paid media and paid creator campaigns, with published prices: writers on demand from $3,500 a month and a connected programme from $15,000 a month. Studio1 is a DevRel and developer marketing agency for DevTools that runs GitHub and open-source growth and product launches as services, with public results such as Memori's 12,000+ GitHub stars and InsForge's 1.5M+ view Launch Week.",
    rows: [
      {
        label: "Focus",
        studio1: STUDIO1.focus,
        competitor:
          "Full-cycle developer marketing for companies that sell to developers",
      },
      {
        label: "Technical content and SEO",
        studio1: "Yes",
        competitor:
          "Yes: tutorials, guides, thought leadership, and SEO/GEO content",
      },
      {
        label: "AI search (AEO)",
        studio1: "Yes: an AEO service",
        competitor: "Yes: SEO/GEO content, with AI search citations reported",
      },
      {
        label: "Docs",
        studio1: "Yes: docs, plus DX audits",
        competitor:
          "Yes: API references, onboarding guides, and Mintlify documentation",
      },
      {
        label: "DevRel and events",
        studio1: "Yes: talks, workshops, hackathons, and community programs",
        competitor:
          "Yes: community, education, DX audits, champions, meetups, and hackathons",
      },
      {
        label: "GitHub and open-source growth",
        studio1: "Yes: README, onboarding, demos, and launches",
        competitor:
          "Open source listed as an industry; no GitHub growth service listed",
      },
      {
        label: "Product launches",
        studio1:
          "Yes: a launch service across Reddit, Hacker News, X, LinkedIn, and Product Hunt",
        competitor: "Yes: launches as fixed-scope engagements",
      },
      {
        label: "Developer video",
        studio1: "Yes: demos, tutorials, and Shorts",
        competitor: "Video content, as part of technical content",
      },
      {
        label: "Reddit",
        studio1: "Organic Reddit marketing, as its own service",
        competitor: "Reddit ads, as part of paid media",
      },
      {
        label: "Creator campaigns",
        studio1:
          "Yes: developer creators on X, YouTube, LinkedIn, Instagram, and TikTok",
        competitor: "Yes: paid champion campaigns and a champion network",
      },
      {
        label: "Terms",
        studio1: STUDIO1.term,
        competitor:
          "Content work often starts with a paid trial month; programmes run month to month or under a longer statement of work",
      },
      {
        label: "Pricing",
        studio1: STUDIO1.pricing,
        competitor:
          "Focused engagements from $5,000; writers from $3,500 a month; content retainers from $5,000 a month; DevRel from $12,000 a month; programmes from $15,000 a month",
      },
      {
        label: "Example clients",
        studio1: STUDIO1.clients,
        competitor:
          "Actian, OpenRouter, Databricks, Mintlify, Novu, Cloudinary",
      },
    ],
    chooseStudio1: [
      "You're growing an open-source project and want GitHub growth as its own service: README and onboarding fixes, demos, and launches. Memori grew to 12,000+ stars, and OpenLore went from about 135 to 1,700+ in one month.",
      "You want a launch run end to end. InsForge's Launch Week drew 1.5M+ views and reached #1 on Product Hunt and GitHub Trending.",
      "You want reach through Reddit, developer communities, and developer creators, with no lock-in.",
    ],
    chooseCompetitor: [
      "You want paid media alongside content: Google, Reddit, LinkedIn, YouTube, and ChatGPT ads.",
      "You want published prices, starting at $3,500 a month for a technical writer on demand.",
      "You want a content or developer marketing leader added to your team, from $10,000 a month.",
    ],
    faqs: [
      {
        question: "What is the difference between Studio1 and Hackmamba?",
        answer:
          "Their services overlap: both offer technical content, docs, DevRel, events, and creator campaigns. Hackmamba runs full-cycle developer marketing that includes paid media, with published prices. Studio1 is a DevRel and developer marketing agency for DevTools that runs GitHub and open-source growth, product launches, and organic Reddit marketing as services.",
      },
      {
        question: "Is Studio1 a Hackmamba alternative?",
        answer:
          "Yes. Teams that want open-source growth with public GitHub results, a launch run end to end, or organic Reddit and community reach often choose Studio1. Teams that want paid media run alongside content, or a marketing leader added to their team, may prefer Hackmamba.",
      },
      {
        question: "Which is better for open-source projects?",
        answer:
          "Studio1 runs GitHub and open-source growth as a service, with results such as Memori growing to 12,000+ GitHub stars, OpenLore going from about 135 to 1,700+ in one month, and Corsair from about 300 to 2,000 in five weeks. Hackmamba lists open source as an industry it works in but doesn't list a GitHub growth service.",
      },
      {
        question: "How does pricing compare?",
        answer:
          "Hackmamba publishes starting prices: focused engagements from $5,000, technical writers on demand from $3,500 a month, content retainers from $5,000 a month, DevRel from $12,000 a month, and connected programmes from $15,000 a month. Studio1 scopes each engagement on a call and has no lock-in. Book a call with Studio1 and we'll scope the work around your product, channels, and goals.",
      },
    ],
    sources: [
      { label: "Hackmamba homepage", href: "https://hackmamba.io/" },
      { label: "Hackmamba pricing", href: "https://hackmamba.io/pricing/" },
      { label: "Hackmamba services", href: "https://hackmamba.io/services/" },
    ],
    checked: "2026-12-09",
  },
  {
    slug: "studio1-vs-literally-dev",
    competitor: "Literally.dev",
    competitorUrl: "https://www.literally.dev/",
    logo: "/assets/compare/literally-dev.webp",
    title: "Literally.dev Alternative: Studio1 vs Literally.dev",
    description:
      "A Literally.dev alternative for devtools: Studio1 vs Literally.dev compared on AEO, technical content, launches, GitHub growth, DevRel, and pricing.",
    keywords: [
      "Literally.dev alternative",
      "Studio1 vs Literally.dev",
      "Literally.dev competitors",
      "AEO agency comparison",
    ],
    shortAnswer:
      "Studio1 is a Literally.dev alternative for devtool teams that need AEO and content plus GitHub growth, docs and DX audits, and DevRel. Literally.dev is an AEO and content marketing agency for tech companies, based in Oslo. Its 90-Day AI Recommendation Sprint includes 10 engineer-written articles and a publication and newsletter feature each month, at $5,990 a month with a 3-month minimum, and it runs launches across publications, newsletters, creators, and communities. Studio1 also writes technical content and runs AEO and launches, and adds GitHub and open-source growth, docs and DX audits, and DevRel such as talks and hackathons, with no lock-in. Choose Literally.dev for a priced, measured AEO program; choose Studio1 when content has to drive open-source adoption, launches, and community.",
    rows: [
      {
        label: "Focus",
        studio1: STUDIO1.focus,
        competitor:
          "AEO and content marketing for tech companies building devtools, AI, infrastructure, and data products",
      },
      {
        label: "Technical content",
        studio1: "Yes",
        competitor:
          "Yes: 10 articles a month in the sprint, written by hand-vetted engineers",
      },
      {
        label: "AI search (AEO)",
        studio1:
          "Yes: an AEO service. Client posts are cited in Google AI Overviews and ChatGPT",
        competitor:
          "Yes, its core service: a baseline of 10 to 25 buyer questions, tracked across 5 AI assistants and 3 coding agents",
      },
      {
        label: "Product launches",
        studio1:
          "Yes: a launch service across Reddit, Hacker News, X, LinkedIn, and Product Hunt",
        competitor:
          "Yes: publications, newsletters, influencers, creators, Product Hunt, and communities on the same day",
      },
      {
        label: "Distribution",
        studio1:
          "Reddit, X, LinkedIn, daily.dev, Dev.to, YouTube, and developer creators",
        competitor:
          "A feature every month in a top tech publication and a major tech newsletter, in the sprint",
      },
      {
        label: "Creator campaigns",
        studio1:
          "Yes: developer creators on X, YouTube, LinkedIn, Instagram, and TikTok",
        competitor:
          "Yes: 20+ influencers and 400+ creators for launches; influencers in its larger programs",
      },
      {
        label: "Developer video",
        studio1: "Yes: demos, tutorials, and Shorts",
        competitor:
          "Explainer videos; video and UGC added in its larger programs",
      },
      {
        label: "Docs and DX audits",
        studio1: "Yes: docs, plus DX audits",
        competitor:
          "Docs appear in its client work; no docs service or DX audits listed",
      },
      {
        label: "GitHub and open-source growth",
        studio1: "Yes: README, onboarding, demos, and launches",
        competitor:
          "Not listed on their site; it publishes its own open-source AEO tool",
      },
      {
        label: "DevRel: talks, events, community",
        studio1: "Yes: talks, workshops, hackathons, and community programs",
        competitor: "Not listed on their site",
      },
      {
        label: "Who does the work",
        studio1: STUDIO1.team,
        competitor:
          "A team in Oslo plus a network of hundreds of hand-vetted engineers",
      },
      {
        label: "Minimum term",
        studio1: STUDIO1.term,
        competitor: "3 months; 10% off for 6 months and 15% off for 12 months",
      },
      {
        label: "Pricing",
        studio1: STUDIO1.pricing,
        competitor:
          "Sprint $5,990 a month; larger programs $35,990 and $135,990 a month; launches $4,990 plus 5% of ad spend",
      },
      {
        label: "Example clients",
        studio1: STUDIO1.clients,
        competitor:
          "QA.tech, AppSignal, Estuary, Superlinked, Trigger.dev, Kapa.ai",
      },
    ],
    chooseStudio1: [
      "You're growing an open-source project and want GitHub growth as its own service: README and onboarding fixes, demos, and launches. Memori grew to 12,000+ stars, and Corsair went from about 300 to 2,000 in five weeks.",
      "You want DevRel as well as content, such as talks at KubeCon India and DevFest, workshops, hackathons, and community programs.",
      "You want docs and DX audits, organic Reddit marketing, and developer creator campaigns from one team, with no lock-in.",
    ],
    chooseCompetitor: [
      "AI search visibility is your main goal, and you want a 90-day sprint with a baseline of 10 to 25 buyer questions, an AEO dashboard, and an open-source tool you can run yourself.",
      "You want a published price and a guarantee: $5,990 a month, and free work after day 90 if the numbers haven't moved.",
      "You want a launch placed in tech publications, newsletters, and creator channels on the same day, at $4,990 per launch plus 5% of ad spend.",
    ],
    faqs: [
      {
        question: "What is the difference between Studio1 and Literally.dev?",
        answer:
          "Both write technical content, run AEO, and run launches for developer tools. Literally.dev centers on AEO: a 90-day sprint with engineer-written articles, monthly publication and newsletter features, and AI visibility tracking, at published prices. Studio1 is a DevRel and developer marketing agency for DevTools that adds GitHub and open-source growth, docs and DX audits, and DevRel such as talks, hackathons, and community programs.",
      },
      {
        question: "Is Studio1 a Literally.dev alternative?",
        answer:
          "Yes, if you need technical content plus open-source growth, launches, or DevRel. Teams whose main goal is to be recommended by AI assistants, with a fixed-price sprint and a guarantee, may prefer Literally.dev.",
      },
      {
        question: "Which is better for AI search (AEO)?",
        answer:
          "Both run AEO. Literally.dev makes it its core service: it baselines 10 to 25 buyer questions, measures at least 5 AI assistants and 3 coding agents, and offers a free analysis and an MIT-licensed open-source tool. Studio1 runs AEO as one service alongside content, launches, and DevRel, and client posts are cited in Google AI Overviews and ChatGPT.",
      },
      {
        question: "Which is better for open-source projects?",
        answer:
          "Studio1 runs GitHub and open-source growth as a service: README and onboarding fixes, demo projects, and launch distribution. Results include Memori growing to 12,000+ GitHub stars and OpenLore going from about 135 to 1,700+ in one month. Literally.dev publishes its own open-source AEO tool but doesn't list GitHub growth as a service on its site.",
      },
      {
        question: "How does pricing compare?",
        answer:
          "Literally.dev lists its sprint at $5,990 a month with a 3-month minimum, larger programs at $35,990 and $135,990 a month, and launches at $4,990 plus 5% of ad spend, with partner costs on top. Studio1 scopes each engagement on a call and has no lock-in. Book a call with Studio1 and we'll scope the work around your product, channels, and goals.",
      },
    ],
    sources: [
      { label: "Literally.dev homepage", href: "https://www.literally.dev/" },
      {
        label: "Literally.dev AEO services",
        href: "https://www.literally.dev/aeo-services",
      },
      {
        label: "Literally.dev technical content",
        href: "https://www.literally.dev/technical-content",
      },
      {
        label: "Literally.dev launch services",
        href: "https://www.literally.dev/launch-services",
      },
      { label: "Literally.dev about", href: "https://www.literally.dev/about" },
      {
        label: "Literally.dev compare",
        href: "https://www.literally.dev/compare",
      },
    ],
    checked: "2026-12-12",
  },
];

export function getComparison(slug: string): Comparison | undefined {
  return COMPARISONS.find((comparison) => comparison.slug === slug);
}
