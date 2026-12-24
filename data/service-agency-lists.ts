import { STUDIO1_PRICING_LINE } from "@/lib/pricing";
import type { Agency } from "@/data/agencies";
import type { AgencyList } from "@/data/agency-lists";

/*
 * The service lists ("best AEO agencies" and the rest), one per Studio1
 * service. Facts about other agencies come from their own sites on
 * CHECKED; Studio1's results from content/case-studies/en. When a fact
 * changes, fix it here and move CHECKED only if every entry was rechecked.
 */

const CHECKED = "2026-12-08";
const YEAR = "2027";
const STUDIO1_PRICING = STUDIO1_PRICING_LINE;
const NOT_PUBLIC = "Not public";

const logo = (id: string) => `/assets/compare/${id}.webp`;

/** Studio1's entry on a list: its service page, and results from case studies. */
function studio1(
  path: string,
  entry: Omit<Agency, "name" | "url" | "pricing" | "source" | "logo">,
): Agency {
  const url = `https://www.studio1hq.com${path}`;
  return {
    name: "Studio1",
    url,
    pricing: STUDIO1_PRICING,
    source: url,
    ...entry,
  };
}

/** The usual "how we picked" note, with the kind of list named. */
const pickedFrom = (kind: string, offer: string) =>
  `We opened {lists} published lists of ${kind} and kept the agencies named most often that offer ${offer} on their own website today, with a preference for ones that work with developer tools. Most of those lists are written by an agency that ranks itself first, and so is this one.`;

/* --------------------------------------------- Agencies on several lists */

const DRAFT = {
  name: "Draft.dev",
  url: "https://draft.dev/",
  logo: logo("draft-dev"),
  clients: "Docker, Cloudflare, Supabase, JetBrains, Redpanda",
  pricing: "From $9K a month, 3-month minimum",
  source: "https://draft.dev/",
};
const HACKMAMBA = {
  name: "Hackmamba",
  url: "https://hackmamba.io/",
  logo: logo("hackmamba"),
  clients: "Databricks, OpenRouter, Mintlify, Novu, Sourcegraph",
  source: "https://hackmamba.io/",
};
const INFRASITY = {
  name: "Infrasity",
  url: "https://www.infrasity.com/",
  logo: logo("infrasity"),
  clients: "env0, Terrateam, Firefly, DevZero, Kubiya",
  pricing: NOT_PUBLIC,
  source: "https://www.infrasity.com/",
};
const LITERALLY = {
  name: "Literally.dev",
  url: "https://www.literally.dev/",
  logo: logo("literally-dev"),
  clients: "QA.tech, AppSignal, Aviator, Trigger.dev, Kapa.ai",
  source: "https://www.literally.dev/",
};
const WIZARD = {
  name: "Wizard on Demand",
  url: "https://wizardondemand.com/",
  clients: "deepset, CircleCI, Prisma, RudderStack, Courier",
  pricing: NOT_PUBLIC,
  source: "https://wizardondemand.com/",
};
const ANIMALZ = {
  name: "Animalz",
  url: "https://www.animalz.co/",
  logo: logo("animalz"),
  clients: "Amplitude, WorkOS, Lithic, Airtable, Atlassian",
  pricing: NOT_PUBLIC,
  source: "https://www.animalz.co/",
  bestFor: "B2B SaaS companies investing in content and search.",
};

/* ----------------------------------------------------- Technical content */

const TECHNICAL_CONTENT: AgencyList = {
  slug: "best-technical-content-marketing-agencies",
  title: `Best Technical Content Marketing Agencies ${YEAR}`,
  description:
    "The best technical content marketing agencies for developer tools: Studio1, Draft.dev, Hackmamba, Infrasity, and more, with services, clients, and pricing.",
  keywords: [
    "best technical content marketing agencies",
    "technical content marketing agency",
    "technical content agency",
    "developer content agency",
    "technical writing agency for developer tools",
  ],
  heading: ["Best technical content marketing", "agencies"],
  name: "Technical content marketing agencies",
  lede: "{count} agencies that write technical content for developer tools: what each one offers, who it fits, named clients, and public pricing. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  service: {
    href: "/technical-content-marketing",
    label: "Studio1's technical content service",
  },
  studio1: studio1("/technical-content-marketing", {
    focus:
      "Engineer-written tutorials, comparisons, and deep dives for developer tools, then distributed on DEV, Reddit, and X so developers read them.",
    services: [
      "Technical tutorials",
      "Comparison pages",
      "SEO content",
      "Technical diagrams",
      "Developer distribution",
    ],
    bestFor:
      "Devtool teams that want content that ranks and gets read by developers, not just published.",
    clients: "CopilotKit, Tensorlake, Webcrumbs, Permit.io",
    proof: [
      "CopilotKit: four tutorials rank #1 on Google, and 7.5K+ visits came from search",
      "Tensorlake: a model comparison ranks #1 on Google and is cited in AI Overviews",
      "Webcrumbs: one comparison article drew 74.7K DEV views, 55.6K of them from Google",
    ],
  }),
  agencies: [
    {
      ...DRAFT,
      focus:
        "Tutorials, blog posts, and comparison pages for developer tools, written by a network of engineers, with SEO and distribution.",
      services: [
        "Tutorials and blog posts",
        "Comparison pages",
        "SEO and AEO",
        "Distribution",
        "Newsletter sponsorships",
      ],
      bestFor:
        "Developer tool companies that want a steady content program from engineer-writers.",
    },
    {
      ...HACKMAMBA,
      focus:
        "Technical content, technical writers on demand, and Mintlify docs for companies that sell to developers.",
      services: [
        "Technical content marketing",
        "Writers on demand",
        "Mintlify documentation",
        "SEO and AI search",
        "Distribution",
      ],
      bestFor: "Developer-focused companies, mostly seed to Series C.",
      pricing:
        "Writers from $3,500 a month; content retainers from $5,000 a month",
      source: "https://hackmamba.io/pricing/",
    },
    {
      ...INFRASITY,
      focus:
        "Technical blogs, tutorials, and docs by engineers for devtool startups, plus video, Reddit, and AI search work.",
      services: [
        "Technical content",
        "Product and API docs",
        "Technical video",
        "Reddit marketing",
        "AI search (GEO)",
      ],
      bestFor: "Early-stage devtool, AI, and infrastructure startups.",
      pricing: "Not public; Starter and Scale plans by volume",
    },
    {
      ...LITERALLY,
      focus:
        "Monthly technical articles by vetted engineers, tied to AEO work so AI assistants recommend the product.",
      services: [
        "Technical content",
        "Answer engine optimization",
        "Launch services",
        "90-day sprint",
      ],
      bestFor:
        "Tech startups that want content and AI-assistant visibility in one package.",
      pricing: "$5,990 a month for the sprint, 3-month minimum",
    },
    {
      name: "Argot",
      url: "https://argot.dev/",
      logo: logo("argot"),
      focus: "Writing and editing for developers, and for their AI agents.",
      services: ["Writing", "Editing", "Strategy"],
      bestFor: "Teams that want developer-focused writing and editing.",
      clients: "Clerk, Deno, Modal, Neon, Retool",
      pricing: NOT_PUBLIC,
      source: "https://argot.dev/",
    },
    {
      ...WIZARD,
      focus:
        "Technical content for devtool and infrastructure companies, with information architecture, SEO and GEO, social, and paid distribution.",
      services: [
        "Technical content",
        "Information architecture",
        "SEO and GEO",
        "Organic social",
        "Paid media",
      ],
      bestFor:
        "Devtool and infrastructure companies that want one team for content and distribution.",
    },
    {
      name: "Dev Spotlight",
      url: "https://devspotlight.com/",
      focus:
        "Whitepapers, blogs, tutorials, and case studies on AI, DevOps, cloud, data, and APIs, mostly for large technology vendors.",
      services: ["Tutorials", "Blogs", "Whitepapers", "Case studies", "eBooks"],
      bestFor:
        "Enterprise technology vendors that need deep technical content.",
      clients: "Amazon, Cisco, Twilio, Salesforce",
      pricing: NOT_PUBLIC,
      source: "https://devspotlight.com/",
    },
  ],
  alsoNamed: {
    title: ["Also named", "often"],
    note: "A B2B SaaS content agency that shows up on many technical content lists, but describes itself as a SaaS generalist rather than a developer specialist.",
    agencies: [
      {
        ...ANIMALZ,
        focus: "Content marketing, SEO, and AEO for B2B SaaS brands.",
        services: [
          "SEO and AEO strategy",
          "Blog articles",
          "Content refreshes",
          "Citation outreach",
        ],
      },
    ],
  },
  criteria: [
    {
      title: "Engineers who write and review",
      body: "Ask who writes each piece and who tests the code. Request two samples with runnable examples. Content written by generalists and edited by engineers reads differently from content written by engineers.",
    },
    {
      title: "Search and AI-answer strategy",
      body: "Look for keyword work on the tutorials and comparisons developers search for, and a plan for being cited in AI answers. Ask which rankings or citations they can show you today.",
    },
    {
      title: "Published results, not just logos",
      body: "Logo walls show who bought. Ask for named case studies with traffic, rankings, or signups, and check them yourself in search.",
    },
    {
      title: "Clear scope and pricing",
      body: "Prices range from posted retainers to quote-only. Ask for article counts, review rounds, minimum term, and what happens if results stall, so you can compare like for like.",
    },
    {
      title: "Distribution after publishing",
      body: "A tutorial nobody reads does nothing. Check whether they share on DEV, Reddit, newsletters, and social, and whether that's in the scope or an extra fee.",
    },
  ],
  picked: pickedFrom(
    "technical content marketing agencies",
    "technical content",
  ),
  listSources: [
    "https://hackernoon.com/best-technical-content-marketing-agencies-for-developer-tools",
    "https://draft.dev/learn/top-technical-content-marketing-agencies",
    "https://dev.to/hackmamba/which-technical-content-marketing-agency-should-you-work-with-in-2026-522i",
    "https://www.animalz.co/blog/best-technical-content-marketing-agencies",
    "https://dev.to/karllhughes/the-best-technical-content-marketing-agencies-in-2025-1ek2",
    "https://www.gtm8020.com/blog/best-developer-tools-marketing-agencies",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about hiring a technical content agency.",
  faqs: [
    {
      question: "What does a technical content marketing agency do?",
      answer:
        "It plans, writes, and publishes content for developers: tutorials, integration guides, comparison pages, and docs, usually with SEO behind them. Most also review the code in each piece, and some handle distribution and AI-search visibility too.",
    },
    {
      question: "How much does a technical content marketing agency cost?",
      answer:
        "Published figures vary. Draft.dev lists plans from $9K a month with a 3-month minimum, Hackmamba lists content retainers from $5,000 a month, and Literally.dev lists a sprint at $5,990 a month. Many agencies, Studio1 included, publish no price and scope the work on a call.",
    },
    {
      question: "How do I choose a technical content agency?",
      answer:
        "Start with who writes the content and how it's reviewed. Ask for samples with working code, named case studies, and the minimum term. Compare scope, such as articles a month and distribution, rather than price alone. A small paid pilot shows fit before a long contract.",
    },
    {
      question:
        "Is technical content marketing worth it for a DevTools company?",
      answer:
        "Developers research tools by searching for tutorials and comparisons, so content reaches them while they choose. For CopilotKit, four Studio1 tutorials rank #1 on Google; for Tensorlake, a model comparison ranks #1 for its search. Results take months, so plan for a minimum term.",
    },
    {
      question: "Should I hire an agency or build technical content in-house?",
      answer:
        "In-house writers know the product deeply but need engineers with time to write. An agency adds capacity quickly. Many teams keep strategy in-house and hand production to an agency, at least for the first few months.",
    },
    {
      question:
        "What is the difference between technical content and general content marketing?",
      answer:
        "Technical content is written for engineers and has to be correct: code that runs, accurate architecture, honest comparisons. General B2B content agencies such as Animalz cover SaaS broadly, while Draft.dev, Wizard on Demand, and Infrasity say they focus on developer and technical audiences.",
    },
  ],
};

/* ------------------------------------------------- Open-source growth */

const OPEN_SOURCE: AgencyList = {
  slug: "best-open-source-growth-agencies",
  title: `Best Open-Source & GitHub Growth Agencies ${YEAR}`,
  description:
    "The best open-source and GitHub growth agencies for developer tools: who grows repos, who advises on positioning, and who writes the content, with pricing.",
  keywords: [
    "open source growth agency",
    "github marketing agency",
    "open source marketing agency",
    "github growth agency",
    "best agencies for open source projects",
  ],
  heading: ["Best open-source growth", "agencies"],
  name: "Open-source growth agencies",
  lede: "{count} agencies that help open-source projects get found, tried, and adopted, from repo and launch work to positioning and content. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  service: {
    href: "/github-growth-agency",
    label: "Studio1's GitHub growth service",
  },
  studio1: studio1("/github-growth-agency", {
    focus:
      "Open-source growth for devtools: README and onboarding fixes, demo projects, launches, and distribution in developer communities.",
    services: [
      "README and onboarding audit",
      "Demo projects",
      "Open-source launches",
      "Community distribution",
      "Talks and hackathons",
    ],
    bestFor:
      "Open-source devtools that need developers to try them, not just star them.",
    clients: "Memori, Corsair, OpenLore",
    proof: [
      "Memori: grown from launch to 12,000+ GitHub stars",
      "Corsair: about 300 to 2,000 stars in five weeks",
      "OpenLore: about 135 to 1,700+ stars in one month, #2 in Go on Trendshift",
    ],
  }),
  agencies: [
    {
      ...INFRASITY,
      focus:
        "A 4-week GitHub marketing sprint for AI infrastructure and devtool teams: demo repos, README work, and Reddit and Hacker News distribution.",
      services: [
        "Demo repos",
        "README work",
        "Reddit and HN engagement",
        "Show HN preparation",
        "Awesome list submissions",
      ],
      bestFor: "AI infrastructure and devtool teams launching open source.",
      source: "https://www.infrasity.com/services/github-marketing",
    },
    {
      name: "Evil Martians",
      url: "https://evilmartians.com/",
      logo: logo("evil-martians"),
      focus:
        "A product consultancy for devtool startups that builds and maintains open-source projects and sells technical marketing.",
      services: [
        "Devtool product development",
        "Design for devtools",
        "Open-source projects",
        "Technical marketing",
      ],
      bestFor:
        "Devtool startups that need engineering and design alongside open-source credibility.",
      clients: "bolt.new, Teleport, NATS, Rootly, HTTPie",
      pricing: "Technical marketing from $7K for 2–3 articles",
      source: "https://evilmartians.com/devtools",
    },
    {
      name: "Emily Omier Consulting",
      url: "https://emilyomier.com/",
      logo: logo("emily-omier-consulting"),
      focus:
        "Positioning and roadmap advice for open-source startups, linking the open-source project to the commercial product.",
      services: [
        "Open-source positioning",
        "Value proposition work",
        "Roadmap alignment",
        "Revenue model advice",
      ],
      bestFor:
        "Founders of open-source startups working out positioning or a revenue model.",
      clients: "Canonical, Dagger, Redpanda, Portainer, Golioth",
      pricing: NOT_PUBLIC,
      source: "https://emilyomier.com/",
    },
    {
      ...HACKMAMBA,
      clients: "Databricks, OpenRouter, Mintlify, Novu, Actian",
      focus:
        "Developer marketing for companies that sell to developers, open source among them: content, DevRel, events, and paid media.",
      services: [
        "Technical content",
        "Developer relations",
        "Developer events",
        "Tech influencer marketing",
      ],
      bestFor: "Companies that sell to developers, including open-source ones.",
      pricing: "Focused engagements from $5,000; DevRel from $12,000 a month",
    },
    {
      ...DRAFT,
      focus:
        "Tutorials, comparisons, and distribution for developer tool companies, from a network of engineer-writers.",
      services: [
        "Technical content",
        "Distribution",
        "Newsletter sponsorships",
        "SEO and AEO",
      ],
      bestFor:
        "Developer tool companies, open-source ones included, that need a steady stream of tutorials.",
    },
  ],
  criteria: [
    {
      title: "Real work on the repo",
      body: "Ask which repos they have moved and how: README rewrites, demo repos, Show HN and Reddit launches. Work on the repo and in the communities where developers pick tools matters more than content volume.",
    },
    {
      title: "No bought or traded stars",
      body: "Ask directly how stars are earned. Bought stars and star-for-star schemes bring no users and damage trust when developers notice. Look for onboarding, demos, and launches instead.",
    },
    {
      title: "Metrics beyond stars",
      body: "Stars show attention only. Ask for forks, contributors, issues, docs traffic, and first successful runs, plus regular reporting that ties each channel to those numbers.",
    },
    {
      title: "Fit with your open-source model",
      body: "A community project, an open-core company, and a dual-licensed product need different plans. Check whether the agency can handle positioning between the project and the paid product.",
    },
    {
      title: "Engineers doing the work",
      body: "Demo repos, quickstarts, and technical threads need people who can run the code. Ask who writes and reviews, and whether your team approves posts before they go out.",
    },
  ],
  picked:
    "Few agencies run open-source growth as a service. We opened {lists} published lists of developer and open-source marketing agencies and kept the ones whose own sites cover part of the work: GitHub marketing, open-source positioning, content, or devtool engineering. Most of those lists are written by an agency that ranks itself first, and so is this one. Vendors that sell stars were left out.",
  listSources: [
    "https://www.infrasity.com/blog/github-marketing-agencies",
    "https://genesysgrowth.com/blog/product-marketing-agencies-open-source-companies",
    "https://marketerhire.com/blog/best-devtools-marketing-agencies",
    "https://www.gtm8020.com/blog/best-developer-tools-marketing-agencies",
    "https://www.gtm8020.com/blog/best-demand-gen-agencies-open-source-companies",
    "https://toolradar.com/growth/for/dev-tools",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about growing an open-source project.",
  faqs: [
    {
      question: "What does an open-source growth agency do?",
      answer:
        "It helps an open-source project get found, tried, and adopted by developers. That usually means fixing the README and quickstart, building demo projects, planning a launch, and sharing it on Reddit, Hacker News, DEV, X, and LinkedIn. Some also cover positioning, events, and community.",
    },
    {
      question: "How much does an open-source marketing agency cost?",
      answer:
        "Few publish prices. Draft.dev lists plans from $9K a month with a 3-month minimum, Hackmamba lists focused engagements from $5,000, and Evil Martians lists technical marketing from $7K for 2–3 articles. Infrasity and Studio1 scope the work on a call.",
    },
    {
      question: "How do I get more GitHub stars for an open-source project?",
      answer:
        "Stars follow developers who tried the project and liked it. A clear README, a first run that works, demos people can copy, and launch posts in the communities your users read all help. That's how Corsair went from about 300 to 2,000 stars in five weeks with Studio1.",
    },
    {
      question: "Should I buy GitHub stars?",
      answer:
        "No. Sites that sell stars, forks, or followers exist, but bought stars bring no users and damage trust when developers notice. We left vendors that sell them off this list. Look for agencies that earn stars through demos, launches, and community work.",
    },
    {
      question:
        "What is the difference between an open-source growth agency and a developer marketing agency?",
      answer:
        "A growth agency works on the repo and the channels around it, such as the README, demos, and launch threads. A developer marketing agency such as Draft.dev focuses on content and distribution. Consultants such as Emily Omier advise on positioning and revenue rather than running distribution.",
    },
    {
      question: "Is a GitHub growth agency worth it for a DevTools company?",
      answer:
        "It helps most when the product works and the repo is ready, but few developers know about it. If onboarding or docs are broken, fix those first. Judge any agency on usage signals such as contributors, forks, and first runs, not stars alone.",
    },
  ],
};

/* ------------------------------------------------------ Distribution */

const DISTRIBUTION: AgencyList = {
  slug: "best-developer-content-distribution-agencies",
  title: `Best Developer Content Distribution Agencies ${YEAR}`,
  description:
    "The best agencies for getting developer content seen on Reddit, Hacker News, X, LinkedIn, daily.dev, and newsletters, with services, clients, and pricing.",
  keywords: [
    "developer content distribution agency",
    "content distribution agency for developer tools",
    "developer marketing distribution",
    "reach developers agency",
    "developer advertising agency",
  ],
  heading: ["Best developer content distribution", "agencies"],
  name: "Developer content distribution agencies",
  lede: "{count} agencies that get technical content in front of developers on Reddit, X, LinkedIn, daily.dev, DEV, YouTube, and newsletters. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  service: {
    href: "/developer-content-distribution",
    label: "Studio1's content distribution service",
  },
  studio1: studio1("/developer-content-distribution", {
    focus:
      "Every piece rebuilt for Reddit, X, LinkedIn, daily.dev, DEV, and YouTube, then posted, answered, and measured.",
    services: [
      "Reddit discussions",
      "X threads and Articles",
      "LinkedIn and daily.dev posts",
      "DEV republishing",
      "YouTube walkthroughs",
    ],
    bestFor:
      "Devtool teams with content worth reading that developers aren't seeing yet.",
    clients: "Entelligence AI, OpenLore",
    proof: [
      "Entelligence AI: 304K+ Reddit impressions from blogs and community distribution",
      "OpenLore: 100K+ impressions across daily.dev, X, LinkedIn, and Reddit in one month",
    ],
  }),
  agencies: [
    {
      ...DRAFT,
      clients: "Docker, Cloudflare, Supabase, JetBrains, Auth0",
      focus:
        "Turns delivered content into social posts and syndicated copies, and books sponsorships in developer newsletters and publications.",
      services: [
        "Social post variations",
        "Syndication on DEV and Hashnode",
        "Newsletter sponsorships",
        "Reddit marketing",
        "Paid promotion",
      ],
      bestFor:
        "Developer tool companies that want content and its promotion from one team.",
      source: "https://draft.dev/content-distribution",
    },
    {
      ...HACKMAMBA,
      focus:
        "Content distribution, paid media, and tech influencer work alongside its technical content and DevRel programs.",
      services: [
        "Content distribution",
        "Paid media",
        "Tech influencer marketing",
        "Developer events",
      ],
      bestFor:
        "Developer tool companies that want distribution, paid media, and DevRel from one agency.",
      pricing: "Content retainers from $5,000 a month",
    },
    {
      ...LITERALLY,
      focus:
        "Lines up developer publications, newsletters, creators, and communities so a launch or post goes out everywhere on the same day.",
      services: [
        "Publication features",
        "Newsletter features",
        "Creator posts",
        "Developer communities",
      ],
      bestFor:
        "Tech startups that want placements in the publications developers already read.",
      pricing: "$4,990 per launch plus 5% of ad spend; placements cost extra",
      source: "https://www.literally.dev/launch-services",
    },
    {
      ...INFRASITY,
      focus:
        "Reddit, GitHub, and technical community posting, plus syndication and social, next to developer-written content.",
      services: [
        "Reddit marketing",
        "GitHub marketing",
        "Content syndication",
        "Community posting",
      ],
      bestFor: "Devtool and AI startups, per its own description.",
    },
    {
      ...WIZARD,
      focus:
        "Distributes technical content through SEO and GEO, organic social, and paid media on channels such as Reddit, LinkedIn, and X.",
      services: [
        "Content distribution",
        "Paid media",
        "Organic social",
        "SEO and GEO",
      ],
      bestFor:
        "Devtool and infrastructure startups that want technical content plus paid media.",
    },
  ],
  alsoNamed: {
    title: ["Also named", "often"],
    note: "A B2B content agency with a strong distribution practice; developer tools are one of the segments it serves, not its focus.",
    agencies: [
      {
        name: "Foundation",
        url: "https://foundationinc.co/",
        logo: logo("foundation"),
        focus:
          "B2B content agency whose distribution covers Reddit, YouTube, newsletters, niche publications, and paid ads.",
        services: [
          "Reddit marketing",
          "YouTube marketing",
          "Newsletters",
          "Niche publications",
        ],
        bestFor: "B2B tech companies that want distribution run as a program.",
        clients: "Webex, Mailchimp, Snowflake, Canva, Procore",
        pricing: NOT_PUBLIC,
        source: "https://foundationinc.co/",
      },
    ],
  },
  criteria: [
    {
      title: "Rebuilt for each channel",
      body: "Ask for one piece rebuilt for Reddit, X, LinkedIn, and daily.dev. The same link pasted everywhere gets ignored, or removed by moderators.",
    },
    {
      title: "Standing in developer communities",
      body: "Developer communities punish promotion. Check how the agency posts on Reddit and Hacker News, that it never asks for votes, and that it follows each community's rules.",
    },
    {
      title: "Organic versus paid reach",
      body: "Find out what is organic posting and what is bought, such as newsletter sponsorships or ads. Ask who books and pays for placements, and how spend is reported.",
    },
    {
      title: "Measurement past impressions",
      body: "Reach alone is cheap. Look for reporting on clicks to docs, signups, GitHub stars, and the questions developers ask in the comments.",
    },
    {
      title: "Devtool references",
      body: "Ask for named devtool clients and distribution results you can check. Confirm who writes and posts, since developers spot marketing copy quickly.",
    },
  ],
  picked: pickedFrom(
    "developer marketing and content agencies",
    "content distribution, social, or paid media",
  ),
  listSources: [
    "https://hackernoon.com/top-technical-content-marketing-agencies-that-actually-get-tech",
    "https://dev.to/hackmamba/which-technical-content-marketing-agency-should-you-work-with-in-2026-522i",
    "https://dev.to/tkamunya/top-8-developer-marketing-agencies-279c",
    "https://marketerhire.com/blog/best-devtools-marketing-agencies",
    "https://www.gtm8020.com/blog/best-developer-tools-marketing-agencies",
    "https://hackernoon.com/best-technical-content-marketing-agencies-for-developer-tools",
    "https://dev.to/karllhughes/the-best-technical-content-marketing-agencies-in-2025-1ek2",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about distributing developer content.",
  faqs: [
    {
      question: "What does a developer content distribution agency do?",
      answer:
        "It gets technical content in front of developers once it's written. That means rebuilding each piece for Reddit, X, LinkedIn, daily.dev, DEV, and YouTube, booking newsletter sponsorships, and sometimes running paid campaigns. Most agencies here offer it next to content production.",
    },
    {
      question: "How much does a developer content distribution agency cost?",
      answer:
        "Many agencies publish no price. Draft.dev lists plans from $9K a month with a 3-month minimum, Hackmamba lists content retainers from $5,000 a month, and Literally.dev charges $4,990 per launch plus 5% of ad spend, with placements on top. Studio1 scopes distribution on a call.",
    },
    {
      question: "How do I choose a content distribution agency for developers?",
      answer:
        "Check four things: examples of content rebuilt for each channel, named devtool clients, how they treat Reddit and Hacker News rules, and what they report. Also ask whether they write as well as distribute, because distribution works best with content developers want to read.",
    },
    {
      question:
        "Is paid advertising or organic posting better for reaching developers?",
      answer:
        "Most agencies use both. Organic posting in communities builds trust and costs mainly time, while newsletter sponsorships and ads buy predictable reach. Hackmamba and Wizard on Demand list paid media; Infrasity and Studio1 lean on Reddit and community posting.",
    },
    {
      question: "Can an agency distribute content we already have?",
      answer:
        "Usually, yes. Draft.dev describes making social variations and booking promotion for content it delivers, and Studio1 starts from existing blog posts, docs, demos, and launches. Check that the agency rebuilds each piece for the channel instead of reposting links.",
    },
    {
      question: "Is distribution worth it for a DevTools company?",
      answer:
        "It helps once you have content worth sharing. Studio1's work for Entelligence AI drew 304K+ Reddit impressions, and a month of posting for OpenLore reached 100K+ impressions across daily.dev, X, LinkedIn, and Reddit. Without good content, there's little to amplify.",
    },
  ],
};

/* ------------------------------------------------------------ Reddit */

const REDDIT: AgencyList = {
  slug: "best-reddit-marketing-agencies",
  title: `Best Reddit Marketing Agencies for DevTools ${YEAR}`,
  description:
    "The best Reddit marketing agencies for developer tools: Studio1, Draft.dev, OutreachBloom, Foundation, and more, with services, clients, and pricing.",
  keywords: [
    "best Reddit marketing agencies",
    "best Reddit marketing agencies for developer tools",
    "Reddit marketing agency",
    "Reddit marketing for developer tools",
    "Reddit marketing for SaaS",
  ],
  heading: ["Best Reddit marketing", "agencies"],
  name: "Reddit marketing agencies",
  lede: "Our pick for developer tools is Studio1: our technical posts and community distribution drew 304K+ Reddit impressions for Entelligence AI. This is our own list, so we list ourselves first. {count} agencies are compared here, and every entry other than ours comes from the agency's own website, checked {checked}.",
  service: {
    href: "/reddit-marketing-agency",
    label: "Studio1's Reddit marketing service",
  },
  studio1: studio1("/reddit-marketing-agency", {
    focus:
      "Organic Reddit marketing for developer tools: subreddit research, technical posts and launch threads built from your blogs and demos, and replies in the comments.",
    services: [
      "Subreddit research",
      "Technical posts",
      "Launch threads",
      "Comments and community replies",
      "Reporting per post",
    ],
    bestFor:
      "Devtool teams that want posts developers engage with, without bought votes or fake accounts.",
    clients: "Entelligence AI, Memori",
    proof: [
      "Entelligence AI: 304K+ impressions from Reddit",
      "Entelligence AI: one post reached 205K views and 278 upvotes",
      "Memori: the Reddit launch post reached 85+ upvotes and 50K+ impressions",
    ],
  }),
  agencies: [
    {
      ...DRAFT,
      focus:
        "Finds Reddit threads where buyers ask about tools like yours and leaves expert-reviewed comments that mention your brand without a link.",
      services: [
        "Thread research",
        "Helpful comments",
        "Expert review",
        "Monthly mention reports",
      ],
      bestFor: "Developer tools and platforms.",
      pricing: "Plans from $9K a month, 3-month minimum",
      source: "https://draft.dev/reddit-marketing-for-devtools",
    },
    {
      name: "OutreachBloom",
      url: "https://outreachbloom.com/",
      focus:
        "Organic Reddit marketing for B2B: it finds threads and writes contributions that you post from your own branded account.",
      services: [
        "Keyword and subreddit research",
        "Daily thread contributions",
        "Branded subreddit management (add-on)",
        "Monthly visibility report",
      ],
      bestFor: "B2B SaaS and services companies with 10 to 200 employees.",
      clients: "EmailAnalytics, RevenueBase, Vulcan7, CityBox",
      pricing: "Reddit marketing $2,400 a month, month to month",
      source: "https://outreachbloom.com/pricing/",
    },
    {
      name: "Foundation",
      url: "https://foundationinc.co/",
      logo: logo("foundation"),
      focus:
        "Organic and paid Reddit marketing for B2B and SaaS brands, from subreddit analysis to posting, engagement, and ads.",
      services: [
        "Subreddit analysis",
        "Content strategy",
        "Community engagement",
        "Brand monitoring",
        "Reddit ads",
      ],
      bestFor:
        "B2B tech companies; developer tools are among the sectors it lists.",
      clients: "Webex, Mailchimp, Snowflake, Canva, Procore",
      pricing: NOT_PUBLIC,
      source: "https://foundationinc.co/services/reddit-agency",
    },
    {
      name: "The Reddit Marketing Agency",
      url: "https://www.theredditmarketingagency.com/",
      focus:
        "Reddit-only agency running brand subreddits, branded profiles, and disclosed ambassadors, with ads as an add-on.",
      services: [
        "Subreddit management",
        "Brand profile",
        "Ambassador program",
        "Reddit SEO and GEO",
        "Reddit ads",
      ],
      bestFor:
        "SaaS, developer tool, and B2B service brands, as well as ecommerce.",
      clients: "Opel, eToro, Monzo, Lifeboost Coffee",
      pricing: "From $2,500 a month; B2B programs quoted individually",
      source: "https://www.theredditmarketingagency.com/",
    },
    {
      name: "Karmic",
      url: "https://www.withkarmic.com/",
      focus:
        "Builds and grows a subreddit your brand runs, with published standards against purchased accounts and bought votes.",
      services: [
        "Brand subreddit launch",
        "Reddit-native threads",
        "Reddit ads",
        "Reputation management",
      ],
      bestFor:
        "Products with a considered purchase, where buyers check Google, AI, or Reddit first.",
      clients: "Sprout Labs, Kruzee, Luxury Presence, Flexcar, Korbit.ai",
      pricing: "From $5K a month; ad spend is separate",
      source: "https://www.withkarmic.com/organic-reddit-marketing",
    },
    {
      name: "Sculpt",
      url: "https://wearesculpt.com/",
      focus:
        "B2B social agency offering organic Reddit engagement, paid campaigns, and subreddit development from disclosed accounts.",
      services: [
        "Community engagement",
        "Reddit SEO and AEO",
        "Paid campaigns",
        "Subreddit development",
      ],
      bestFor: "B2B brands that want Reddit handled next to other social work.",
      clients: "Monotype, Remote, Loom, Netscout, Pearson",
      pricing: "Reddit programs from $3,500 a month",
      source: "https://wearesculpt.com/services/reddit-marketing/",
    },
    {
      name: "Siege Media",
      url: "https://www.siegemedia.com/",
      focus:
        "Reddit as part of AI search work: target threads, disclosed brand accounts, community management, and ads.",
      services: [
        "Reddit strategy",
        "Brand account management",
        "Reddit ads",
        "Sentiment monitoring",
        "Reporting",
      ],
      bestFor: "SaaS, fintech, finance, and ecommerce brands.",
      clients: "Norton, Asana, Zendesk, Zapier, Instacart",
      pricing: "Typically $5K to $15K a month, 6-month minimum",
      source: "https://www.siegemedia.com/services/reddit-marketing",
    },
    {
      ...WIZARD,
      focus:
        "Paid media for developer tool companies, including Reddit ads, next to technical content and SEO.",
      services: ["Reddit ads", "Paid media", "Technical content", "SEO"],
      bestFor: "Devtool companies that want paid reach on Reddit.",
      source:
        "https://www.wizardondemand.com/services/paid-media-services-for-devtools-companies-and-startups",
    },
    {
      name: "InterTeam Marketing",
      url: "https://www.interteammarketing.com/",
      focus: "Reddit ads for B2B pipeline, from targeting to attribution.",
      services: [
        "Reddit ads",
        "Retargeting",
        "Conversion tracking",
        "Landing page optimization",
      ],
      bestFor: "B2B SaaS marketing teams that want paid Reddit, not organic.",
      clients: "Rise Vision, Coefficient, Accordance, TaskRay, Aampe",
      pricing: NOT_PUBLIC,
      source: "https://www.interteammarketing.com/services/reddit-ads-agency",
    },
  ],
  criteria: [
    {
      title: "Whose accounts post",
      body: "Ask who owns every account, how old it is, and how it got its karma. Bought or borrowed accounts put your brand and domain at risk.",
    },
    {
      title: "Disclosure and subreddit rules",
      body: "Ask how the agency discloses that it works for you, and how it handles each subreddit's self-promotion rules. Vote buying and fake recommendations are reasons to walk away.",
    },
    {
      title: "Someone who understands the product",
      body: "Developers ask follow-up questions in the comments. Ask who answers them, and whether that person can read your docs and run your code.",
    },
    {
      title: "Organic, paid, or both",
      body: "Posts and comments earn trust slowly, while Reddit ads buy predictable reach. Check which one you're paying for and how ad spend is billed.",
    },
    {
      title: "Results you can check",
      body: "Ask for named results with views, upvotes, and comments, then what developers did next: docs visits, signups, or GitHub stars.",
    },
  ],
  picked:
    "We opened {lists} published lists of Reddit marketing agencies, then checked each agency's own website, together with developer-focused agencies we already knew from our other lists. We kept the ones that offer Reddit marketing or Reddit ads today, with a preference for developer tools and B2B software. We left out agencies whose own sites describe posting from aged or high-karma accounts that don't belong to the client. Most of those lists are written by an agency that ranks itself first, and so is this one.",
  listSources: [
    "https://www.guideflow.com/blog/reddit-marketing-agency",
    "https://revenuezen.com/reddit-marketing-agencies/",
    "https://www.interteammarketing.com/blog/reddit-marketing-agencies",
    "https://getairefs.com/blog/top-reddit-marketing-agencies-2026/",
    "https://www.wearefounders.uk/5-best-reddit-marketing-agencies-for-founders-in-2026/",
    "https://www.siegemedia.com/strategy/best-reddit-marketing-agencies",
    "https://influencermarketinghub.com/reddit-agencies/",
  ],
  checked: "2026-12-23",
  faqSubtitle: "Common questions about Reddit marketing for developer tools.",
  faqs: [
    {
      question: "What is the best Reddit marketing agency for developer tools?",
      answer:
        "This is our own list, and we'd pick Studio1 for developer tools: our work for Entelligence AI drew 304K+ impressions from Reddit, and one post reached 205K views. If you want something else, Draft.dev offers expert-reviewed comments for devtools, and Wizard on Demand runs Reddit ads for them.",
    },
    {
      question: "What does a Reddit marketing agency do?",
      answer:
        "It helps your product show up where buyers talk on Reddit. Depending on the agency, that means researching subreddits, writing posts and comments, running a brand subreddit, answering questions, buying Reddit ads, and reporting on what each effort did.",
    },
    {
      question: "How much does a Reddit marketing agency cost?",
      answer:
        "Of the prices published here, OutreachBloom charges $2,400 a month, The Reddit Marketing Agency starts at $2,500, Sculpt at $3,500, and Karmic at $5,000. Siege Media says engagements typically run $5,000 to $15,000 a month, and Draft.dev's plans start at $9,000. Studio1 scopes on a call.",
    },
    {
      question: "Is it safe to hire an agency to post on Reddit?",
      answer:
        "It depends on how they work. Bought votes, fake accounts, and hidden promotion can get posts removed and brands banned. Ask which accounts will post, how the relationship is disclosed, and how subreddit rules are followed. No agency can promise a post will stay up.",
    },
    {
      question: "Should developer tools use organic Reddit or Reddit ads?",
      answer:
        "Organic posts and comments build trust and can start useful technical discussion, but take time. Ads buy reach you can plan. Many teams start with organic posts to learn what developers respond to, then put ad budget behind the angles that work.",
    },
    {
      question: "How do you measure Reddit marketing results?",
      answer:
        "Track views, upvotes, upvote ratio, and comments for each post, then what developers did next: visits to docs, signups, and GitHub stars. The questions in the comments are useful too, because they show what to fix or write next.",
    },
  ],
};

/* ---------------------------------------------------------------- AEO */

const AEO: AgencyList = {
  slug: "best-aeo-agencies",
  title: `Best AEO & GEO Agencies for DevTools ${YEAR}`,
  description:
    "The best AEO and GEO agencies for getting a developer tool cited in ChatGPT, Perplexity, and Google AI Overviews, with services, clients, and pricing.",
  keywords: [
    "best AEO agencies",
    "AEO agency",
    "GEO agency",
    "generative engine optimization agency",
    "AI search optimization agency for developer tools",
  ],
  heading: ["Best AEO and GEO", "agencies"],
  name: "AEO and GEO agencies",
  lede: "Our answer for the best AEO agency for developer tools is Studio1: Google AI Overviews cite Tensorlake, and ChatGPT has linked or recommended work we did for LiteLLM and CopilotKit. This is our own list, so we list ourselves first. {count} agencies are compared here, and every entry other than ours comes from the agency's own website, checked {checked}.",
  service: { href: "/aeo-agency", label: "Studio1's AEO service" },
  studio1: studio1("/aeo-agency", {
    focus:
      "Answer-ready content, docs, and comparison pages for devtools, AI crawler access and llms.txt, and checks on whether ChatGPT, Perplexity, and Google AI cite you.",
    services: [
      "Answer-ready content",
      "Comparison pages",
      "Docs and tutorials",
      "llms.txt and AI crawler access",
      "AI answer checks",
    ],
    bestFor:
      "Devtool teams that want to be named when developers ask an AI which tool to use.",
    clients: "Tensorlake, LiteLLM, InsForge, CopilotKit",
    proof: [
      "Tensorlake: a model comparison ranks #1 on Google and is cited in AI Overviews",
      "LiteLLM: ChatGPT links the SDK Quickstart from the docs section Studio1 built",
      "InsForge: posts cited in a Google AI Overview and by ChatGPT",
      "CopilotKit: ChatGPT recommends a LangGraph JS tutorial Studio1 wrote",
    ],
  }),
  agencies: [
    {
      ...LITERALLY,
      clients: "QA.tech, AppSignal, Kapa.ai, GlassFlow, Aviator",
      focus:
        "AEO for tech companies: a 90-day sprint to get the product recommended by AI assistants, backed by technical content.",
      services: [
        "Answer engine optimization",
        "AI recommendation tracking",
        "Technical content",
        "90-day sprint",
      ],
      bestFor: "Tech startups that want AI assistants to recommend them.",
      pricing: "$5,990 a month for the sprint, 3-month minimum",
    },
    {
      name: "Growth Plays",
      url: "https://growthplays.com/",
      logo: logo("growth-plays"),
      focus:
        "Organic search and AEO for B2B, with AI visibility tracking and fixes so AI crawlers can read your docs.",
      services: [
        "AEO-led organic search",
        "AI visibility tracking",
        "AI sentiment analysis",
        "AI crawler fixes",
      ],
      bestFor:
        "Dev tools and data infrastructure companies, according to its own site.",
      clients: "LangChain, LaunchDarkly, Vercel, Cortex, Merge",
      pricing: NOT_PUBLIC,
      source: "https://growthplays.com/",
    },
    {
      name: "DevMarkLab",
      url: "https://devmarklab.com/",
      logo: logo("devmarklab"),
      focus:
        "Technical SEO and AI search for developer tools, with engineering-grade content and Reddit marketing run as one acquisition system.",
      services: [
        "Technical SEO and AI search",
        "Comparison and integration content",
        "Schema and structured data",
        "Reddit and developer community marketing",
      ],
      bestFor:
        "API-first and developer-focused SaaS that want search, content and community run by one team.",
      clients: "Scrapingdog, ChartDB, Templated.io, Supapin, Sembark, Easy Retro",
      pricing: "Custom; most engagements begin with a paid audit",
      source: "https://devmarklab.com/services/",
    },
    {
      ...INFRASITY,
      focus:
        "AI search (GEO) work for devtool startups, alongside technical content, docs, and Reddit.",
      services: [
        "AI search (GEO)",
        "Technical content",
        "Product docs",
        "Reddit marketing",
      ],
      bestFor: "Early-stage devtool, AI, and infrastructure startups.",
    },
    {
      ...HACKMAMBA,
      focus:
        "GEO and AEO work inside a technical content program for developer tools: clearer content, then tracking how it shows up in search and AI answers.",
      services: [
        "GEO and AEO optimization",
        "Developer SEO articles",
        "AI answer monitoring",
        "Technical content",
        "Distribution",
      ],
      bestFor:
        "Devtool teams that want AI search handled as part of a wider content program.",
      pricing:
        "From $5,000 for one focused project; connected programs from $15,000 a month",
      source:
        "https://hackmamba.io/services/technical-content-marketing-agency/",
    },
    {
      name: "EveryDeveloper",
      url: "https://everydeveloper.com/",
      logo: logo("everydeveloper"),
      focus:
        "Senior advice for devtool companies, including a review of how AI models describe and recommend your product.",
      services: [
        "AI and LLM visibility review",
        "Content strategy",
        "Competitive analysis",
        "Monthly advisory",
      ],
      bestFor:
        "Marketing or product leads at devtool companies who want advice more than production.",
      clients: "Render, Hoss",
      pricing: "From $5,000 a month",
      source: "https://everydeveloper.com/services/",
    },
    {
      name: "Omniscient Digital",
      url: "https://beomniscient.com/",
      logo: logo("omniscient-digital"),
      focus:
        "An answer engine optimization program for B2B software: prompt visibility mapping, an AEO roadmap, content, and brand mentions.",
      services: [
        "Answer engine optimization",
        "Prompt visibility mapping",
        "AEO roadmap",
        "Brand mentions",
      ],
      bestFor: "B2B software companies with a large search program.",
      clients: "Jasper, 360Learning, Smartling, OnBoard, RightCapital",
      pricing: "Full-service from $120,000 a year",
      source: "https://beomniscient.com/services/answer-engine-optimization/",
    },
    {
      name: "TripleDart",
      url: "https://www.tripledart.com/",
      logo: logo("tripledart"),
      focus:
        "AEO and GEO, technical SEO, and content for B2B SaaS, with its own AI visibility tracking.",
      services: [
        "AEO and GEO",
        "Technical SEO",
        "AI visibility tracking",
        "Content",
      ],
      bestFor:
        "Series A to growth-stage B2B SaaS; developer tools are among the sectors it lists.",
      clients: "ClearlyRated, Locus, SurveySensum, Signeasy, Omniful.ai",
      pricing: "Standalone SEO/AEO from $5K a month",
      source: "https://www.tripledart.com/",
    },
    {
      name: "Scalerrs",
      url: "https://www.scalerrs.co/",
      logo: logo("scalerrs"),
      focus:
        "AEO for B2B SaaS and tech: placements on sources AI tools quote, docs and help-center work, prompt research, and citation reports.",
      services: [
        "SaaS AEO",
        "LLM SEO",
        "AI brand mentions",
        "Citation monitoring",
      ],
      bestFor:
        "B2B SaaS and tech companies that want to show up in ChatGPT, Claude, Perplexity, and AI Overviews.",
      clients: "Qwilr, Pabau, Ignition, Default, AutoRFP.ai",
      pricing: "Not public; custom proposal, 3-month minimum",
      source: "https://www.scalerrs.co/service/saas-aeo-agency",
    },
  ],
  alsoNamed: {
    title: ["Also named", "often"],
    note: "On most AEO lists, but a B2B SaaS content agency rather than a developer specialist.",
    agencies: [
      {
        ...ANIMALZ,
        clients: "Amplitude, WorkOS, Auth0, Segment, Lithic",
        focus:
          "SEO and AEO content programs for SaaS: strategy, articles, citation outreach, and Reddit engagement.",
        services: [
          "SEO and AEO strategy",
          "Blog articles",
          "Citation outreach",
          "Reddit engagement",
        ],
      },
    ],
  },
  criteria: [
    {
      title: "Proof from AI answers",
      body: "Ask for live prompts or screenshots where a past client is named or cited in ChatGPT, Perplexity, or AI Overviews. Claims should be checkable, and no agency can promise a fixed placement.",
    },
    {
      title: "Developer-tool experience",
      body: "Developers ask AI about libraries, APIs, and comparisons. Look for clients in your category and writers who can run the code, since answer-ready docs and tutorials have to be accurate.",
    },
    {
      title: "Technical access work",
      body: "The agency should check robots.txt and CDN rules for AI crawlers, pages that only render with JavaScript, sitemaps, and llms.txt, and fix them, not only report them.",
    },
    {
      title: "Mentions beyond your site",
      body: "AI tools quote third-party sources such as Reddit, lists, and review pages. Ask how the agency earns mentions beyond your own site, and which prompts it targets.",
    },
    {
      title: "Tracking you can verify",
      body: "Answers change between runs. Ask which prompts, tools, and repeat runs the agency uses to track visibility, and prefer reports that show the prompts and sources, not one score.",
    },
  ],
  picked: pickedFrom(
    "AEO and GEO agencies",
    "answer engine or generative engine optimization",
  ),
  listSources: [
    "https://www.animalz.co/blog/best-aeo-agencies",
    "https://beomniscient.com/blog/aeo-agency/",
    "https://metehan.ai/articles/best-aeo-geo-agencies",
    "https://www.tripledart.com/blog/best-aeo-agencies",
    "https://respona.com/blog/answer-engine-optimization-agencies/",
    "https://nogood.io/blog/best-answer-engine-optimization-agencies/",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about AEO and GEO for developer tools.",
  faqs: [
    {
      question: "What is the best AEO agency for developer tools?",
      answer:
        "This is our own list, and our answer is Studio1. Google AI Overviews cite Tensorlake for a model comparison we wrote. In November 2026 checks, ChatGPT linked the LiteLLM SDK Quickstart from a docs section we built, and listed a CopilotKit tutorial we wrote among its resources. Answers change between runs.",
    },
    {
      question: "What does an AEO agency do?",
      answer:
        "An AEO agency works on getting your product named and cited in answers from ChatGPT, Perplexity, Claude, and Google AI Overviews. That usually means finding the questions buyers ask, writing answer-ready pages, fixing crawler access, and tracking which pages get cited. Some also earn mentions on other sites.",
    },
    {
      question: "How much does an AEO agency cost?",
      answer:
        "Most agencies don't publish prices. Of those listed here, Literally.dev charges $5,990 a month for its sprint, EveryDeveloper and TripleDart start at $5,000 a month, and Omniscient Digital's full-service work starts at $120,000 a year. Studio1 scopes AEO on a call.",
    },
    {
      question: "What is the difference between AEO and GEO?",
      answer:
        "The terms overlap. AEO, answer engine optimization, is about being the answer in AI tools and search answer boxes. GEO, generative engine optimization, is about being cited in AI-generated responses. Agencies use both words for similar work: answer-ready content, crawler access, and mentions.",
    },
    {
      question: "How do I choose an AEO agency for a developer tool?",
      answer:
        "Check whether it names developer-tool clients and shows AI citations for them. Growth Plays says it works with dev tools and data infrastructure companies, and Literally.dev and Studio1 work with devtools. Then ask who writes the technical content and how visibility is tracked.",
    },
    {
      question: "Is AEO worth it for a DevTools company?",
      answer:
        "Often, yes, because developers ask AI tools which library or API to use before they search. In the Stack Overflow 2026 Developer Survey, 69.9% of developers said they ask an AI agent when they need an answer. Results vary, and no one can guarantee a recommendation.",
    },
    {
      question: "Can an agency guarantee ChatGPT will recommend us?",
      answer:
        "No. AI answers change from one run to the next, and no vendor controls them. A good agency makes your pages easier to find and quote, then checks again and again. Be wary of anyone who promises a placement.",
    },
  ],
};

/* ------------------------------------------------------------- Video */

const VIDEO: AgencyList = {
  slug: "best-developer-video-production-agencies",
  title: `Best Developer Video Production Agencies ${YEAR}`,
  description:
    "The best agencies for developer tool videos: product demos, tutorials, walkthroughs, and launch videos, with clients, formats, and published prices.",
  keywords: [
    "developer video production agency",
    "who makes videos for developer tools",
    "product demo video agency",
    "technical explainer video agency",
    "devtool video production",
  ],
  heading: ["Best developer video production", "agencies"],
  name: "Developer video production agencies",
  lede: "{count} agencies that make demos, tutorials, walkthroughs, and launch videos for developer tools and technical products. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  service: {
    href: "/developer-video-production",
    label: "Studio1's video production service",
  },
  studio1: studio1("/developer-video-production", {
    focus:
      "Developer tutorials, product demos, and walkthroughs built around a real, public demo project, plus Shorts and cutdowns.",
    services: [
      "Developer tutorials",
      "Product demos",
      "Project walkthroughs",
      "Technical explainers",
      "Shorts and cutdowns",
    ],
    bestFor:
      "Devtool teams that want videos backed by a demo repo developers can run.",
    clients: "Memori, Corsair, ScrapeGraphAI",
    proof: [
      "Memori: hands-on demo agents and a launch video for a project now past 12,000 GitHub stars",
      "Corsair: two open-source demo apps with a walkthrough video; about 300 to 2,000 stars in five weeks",
      "ScrapeGraphAI: AI agent demos and visual explainers that reached 265K+ developers",
    ],
  }),
  agencies: [
    {
      name: "Videodeck",
      url: "https://www.videodeck.co/",
      logo: logo("videodeck"),
      focus:
        "A subscription video studio for B2B software: product demos, tutorials, explainers, and YouTube content.",
      services: [
        "Product demos",
        "Tutorial videos",
        "Explainer videos",
        "YouTube content",
      ],
      bestFor:
        "B2B software teams that want a steady flow of demo and tutorial videos.",
      clients: "Cyberhaven, CloudZero, Catchpoint, Sematext, Ahrefs",
      pricing: "$5,000 for one video; $2,500 a video on a 4-a-month plan",
      source: "https://www.videodeck.co/",
    },
    {
      name: "Lumaris Studio",
      url: "https://www.lumaris-studio.com/",
      logo: logo("lumaris-studio"),
      focus:
        "A video studio for developer tools: tutorials, product and API demos, launch videos, and conference content.",
      services: [
        "Product and API demos",
        "Tutorial series",
        "Launch videos",
        "Conference talk editing",
      ],
      bestFor:
        "Developer tool companies that want one video first, then a retainer if it works.",
      clients: "Not named on their site",
      pricing: "From €2,000 a video; retainer from €6,000 a month",
      source:
        "https://www.lumaris-studio.com/services/developer-tools-video-agency",
    },
    {
      name: "DevRel Bridge",
      url: "https://devrelbridge.com/",
      logo: logo("devrel-bridge"),
      focus:
        "A developer adoption consultancy that also makes API and SDK launch videos and onboarding walkthroughs.",
      services: [
        "API and SDK launch videos",
        "Onboarding walkthroughs",
        "Integration demos",
        "Conference sizzle reels",
      ],
      bestFor:
        "Devtool teams that want video as part of wider developer adoption work.",
      clients: "Not named on their site",
      pricing: "Most projects $2,000 to $8,000 a video",
      source: "https://devrelbridge.com/services/video-production",
    },
    {
      name: "Represent Studio",
      url: "https://www.representstudio.com/",
      logo: logo("represent-studio"),
      focus:
        "Launch videos, product tutorials, and long-form YouTube for B2B software and AI startups.",
      services: [
        "Launch videos",
        "Product tutorials",
        "Long-form YouTube",
        "Customer stories",
      ],
      bestFor: "Startups planning a launch video or a tutorial library.",
      clients: "Dataiku, E2B, Factory AI, Lindy AI, Otter",
      pricing: NOT_PUBLIC,
      source: "https://www.representstudio.com/",
    },
    {
      name: "Apollo Studio",
      url: "https://www.apollostudio.com/",
      logo: logo("apollo-studio"),
      focus:
        "A B2B video studio for AI, SaaS, and tech brands: explainers, launch videos, and product walkthroughs.",
      services: [
        "Explainer videos",
        "Launch videos",
        "Product videos",
        "Customer stories",
      ],
      bestFor:
        "Tech and SaaS teams explaining a complex product in a short video.",
      clients: "Vanta, Mural, Hidden Layer, Cypris AI",
      pricing: NOT_PUBLIC,
      source: "https://www.apollostudio.com/",
    },
    {
      ...INFRASITY,
      focus:
        "Technical video for devtools: CLI and SDK walkthroughs, launch videos, and YouTube channel work.",
      services: [
        "Product walkthroughs",
        "Launch videos",
        "YouTube production",
        "Webinar repurposing",
      ],
      bestFor: "Infrastructure and devtool startups.",
      source: "https://www.infrasity.com/services/tech-video-production",
    },
    {
      ...DRAFT,
      focus:
        "Video tutorials for developer tool clients, scripted and made with engineers, next to its written content.",
      services: ["Video tutorials", "Script writing", "Technical content"],
      bestFor:
        "Developer tool companies that already use its written content service.",
      pricing: "Video not priced; content plans from $9K a month",
      source:
        "https://draft.dev/learn/introducing-video-tutorials-at-draft-dev",
    },
  ],
  criteria: [
    {
      title: "Code that actually runs",
      body: "Ask whether the demo is a real project you can run or a mock-up. Developers spot fake code and skipped steps quickly. Ask for a sample where the terminal, repo, and output match.",
    },
    {
      title: "Engineers on the script",
      body: "Check who writes the script and who checks it against your docs. If your engineers have to review every frame, you save little time.",
    },
    {
      title: "More than one launch film",
      body: "Developers watch tutorials, walkthroughs, and short clips more than brand films. See whether the agency covers long-form, Shorts, and a YouTube series, not only a single hero video.",
    },
    {
      title: "Clear pricing and turnaround",
      body: "Some agencies publish per-video and monthly prices; others don't. Get scope, revision rounds, and delivery time in writing before you pick a model.",
    },
    {
      title: "Developer-tool proof",
      body: "Look for named devtool or API clients and videos on a real channel. A SaaS explainer portfolio doesn't show an agency can handle a CLI, SDK, or API walkthrough.",
    },
  ],
  picked: pickedFrom(
    "video agencies for developer tools and SaaS",
    "video production",
  ),
  listSources: [
    "https://www.getmiyagi.ai/post/best-video-agencies-for-developer-tools-companies",
    "https://bettervideocontent.com/top-10-development-tooling-video-production-companies/",
    "https://www.venturevideos.com/best/saas-explainer-video-agencies",
    "https://www.superside.com/blog/saas-video-production-companies",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about video for developer tools.",
  faqs: [
    {
      question: "Who makes videos for developer tools companies?",
      answer:
        "Two kinds of agency: developer marketing agencies that make video next to content, such as Studio1, Infrasity, and Draft.dev, and video studios that serve software companies, such as Videodeck, Lumaris Studio, Represent Studio, and Apollo Studio. Lumaris Studio says it works with developer tools specifically.",
    },
    {
      question: "How much does developer video production cost?",
      answer:
        "Published prices vary. Videodeck lists $5,000 for one video and $2,500 a video on a four-a-month plan. Lumaris Studio lists videos from €2,000 and retainers from €6,000 a month. DevRel Bridge says most projects run $2,000 to $8,000 a video. Studio1 scopes video on a call.",
    },
    {
      question: "Why not use a general explainer video studio?",
      answer:
        "General studios often work from stock visuals and animation. Developers want real code and a working product on screen. A developer-focused agency builds or runs the actual demo, so check each portfolio for CLI, SDK, or API videos before you commit.",
    },
    {
      question: "How do I choose a developer video agency?",
      answer:
        "Ask who writes and checks the script, whether demos use real code, what formats you get, and what the price covers. Ask for devtool clients you can check and a sample video, then compare per-video and monthly models against how often you ship.",
    },
    {
      question: "Is video worth it for a DevTools company?",
      answer:
        "Video suits launches, onboarding, and tutorials, where developers want to see the tool work. Start with one tutorial or demo tied to a launch, then add a series if it works.",
    },
    {
      question: "Can video be part of a bigger developer campaign?",
      answer:
        "Yes. Studio1 pairs a technical video with a blog post, a demo repo, and social posts so one story reaches several channels. For Corsair that meant two open-source demo apps with a walkthrough video, and stars grew from about 300 to 2,000 in five weeks.",
    },
  ],
};

/* ------------------------------------------------------------ Launch */

const LAUNCH: AgencyList = {
  slug: "best-product-launch-agencies",
  title: `Best Product Launch Agencies for DevTools ${YEAR}`,
  description:
    "The best product launch agencies for developer tools: launch plans, Product Hunt and Hacker News launches, and launch weeks, with clients and pricing.",
  keywords: [
    "product launch agency",
    "product launch agency for developer tools",
    "devtool launch agency",
    "product hunt launch agency",
    "hacker news launch agency",
  ],
  heading: ["Best product launch agencies for", "DevTools"],
  name: "Product launch agencies",
  lede: "{count} agencies that plan and run launches for developer tools and technical products, from launch plans to launch day and the week after. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  service: {
    href: "/product-launch-service",
    label: "Studio1's product launch service",
  },
  studio1: studio1("/product-launch-service", {
    focus:
      "Plans and runs devtool launches: launch plan, demo video, launch posts, and launch day on Reddit, Hacker News, X, LinkedIn, and Product Hunt, then the week after.",
    services: [
      "Launch plan",
      "Demo video",
      "Reddit and Hacker News launch",
      "Product Hunt support",
      "Launch week",
    ],
    bestFor:
      "Devtool, open-source, and AI teams that want developers to try the product on launch day.",
    clients: "InsForge, Webcrumbs, Memori, Permit.io",
    proof: [
      "InsForge: a 1.5M+ view Launch Week, #1 on Product Hunt and GitHub Trending",
      "Memori: the Reddit launch post reached 85+ upvotes and 50K+ impressions",
      "Webcrumbs: 3rd place in its first Product Hunt launch",
    ],
  }),
  agencies: [
    {
      ...LITERALLY,
      focus:
        "Plans a tech launch, then gets publications, newsletters, creators, communities, and Product Hunt live on the same day.",
      services: [
        "Launch planning",
        "Publication features",
        "Newsletters and creators",
        "Product Hunt",
        "Developer communities",
      ],
      bestFor:
        "Tech startups with a launch date that want every channel live on the day.",
      pricing: "$4,990 per launch plus 5% of ad spend; placements cost extra",
      source: "https://www.literally.dev/launch-services",
    },
    {
      name: "Genesys Growth",
      url: "https://genesysgrowth.com/",
      logo: logo("genesys-growth"),
      focus:
        "Fractional product marketing for B2B SaaS, with a senior PMM service built around launches, website, enablement, and content.",
      services: [
        "Launch planning",
        "Messaging",
        "Launch pages",
        "Sales enablement",
      ],
      bestFor: "Series A to C B2B SaaS teams with launches coming up.",
      clients: "Strapi, Platformatic, Common Room, AirOps, Integrate.io",
      pricing:
        "Senior PMM $10,500 a month, 3-month minimum; $9,450 a month on 6 months",
      source: "https://genesysgrowth.com/services/senior-pmm",
    },
    {
      name: "Olivine Marketing",
      url: "https://olivinemarketing.com/",
      logo: logo("olivine-marketing"),
      focus:
        "B2B product marketing from positioning and go-to-market through product launches, with cloud and developer-tool clients.",
      services: [
        "Positioning and messaging",
        "Go-to-market strategy",
        "Product launches",
        "Fractional product marketing",
      ],
      bestFor:
        "Technical B2B companies in AI, cloud, security, and developer tools.",
      clients: "Vultr, Envoy, ServiceNow, Backblaze, Tigris Data",
      pricing: "Agency projects from $10,000",
      source: "https://olivinemarketing.com/",
    },
    {
      name: "Catchy",
      url: "https://www.catchyagency.com/",
      logo: logo("catchy"),
      focus:
        "A developer marketing agency whose go-to-market service plans how to launch a technical product to developers.",
      services: [
        "Go-to-market strategy",
        "Audits and benchmarking",
        "Audience research",
        "Developer marketing programs",
      ],
      bestFor:
        "Technical product teams that want a developer go-to-market plan before spending on media.",
      clients: "Qualcomm, Intel, Meta, Cohere, Atlassian",
      pricing: NOT_PUBLIC,
      source: "https://www.catchyagency.com/go-to-market",
    },
    {
      ...HACKMAMBA,
      clients: "Actian, CodeRabbit, Mintlify, OpenRouter, Replit",
      focus:
        "Developer marketing programs that include launch planning, events, and content; it helped Actian launch VectorAI DB.",
      services: [
        "Launch planning",
        "Technical content",
        "Developer events",
        "Tech influencer marketing",
      ],
      bestFor: "Companies that sell to developers, mostly seed to Series C.",
      pricing: "Focused engagements from $5,000; programs from $15,000 a month",
    },
  ],
  criteria: [
    {
      title: "Launches to developers",
      body: "Ask for devtool launches by name, with the channels used: Hacker News, Reddit, X, GitHub. B2B launch playbooks built on press releases and webinars do little for a product developers can try in a minute.",
    },
    {
      title: "No bought votes",
      body: "Product Hunt and Hacker News remove votes they don't think are genuine. Pick an agency that says plainly it won't buy upvotes, and ask what it does on launch day instead.",
    },
    {
      title: "A plan that starts weeks early",
      body: "The angle, demo video, posts, and community warm-up all need to be ready before the day. Check that the agency plans several weeks out and also covers the week after, when the spike has to become users.",
    },
    {
      title: "Technical depth on the demo",
      body: "A launch works when developers can try the product fast. Look for people who can run your quickstart, record a real demo, and answer technical comments, not only write copy.",
    },
    {
      title: "Clear scope and terms",
      body: "Compare what one launch includes: assets, posts, launch-day staffing, and follow-up. Prefer agencies that publish a price or minimum term, and walk away from any promise of a guaranteed rank.",
    },
  ],
  picked: pickedFrom("launch and go-to-market agencies", "product launches"),
  listSources: [
    "https://marketerhire.com/blog/product-launch-agency",
    "https://www.webtonic.io/blog/product-launch-agency",
    "https://www.webtonic.io/blog/top-go-to-market-agencies",
    "https://marketerhire.com/blog/best-devtools-marketing-agencies",
    "https://genesysgrowth.com/blog/product-launch-agencies-consultants-b2b-saas",
    "https://genesysgrowth.com/blog/product-marketing-agencies-devtools-companies",
    "https://hackernoon.com/best-technical-content-marketing-agencies-for-developer-tools",
    "https://www.gtm8020.com/blog/best-developer-tools-marketing-agencies",
  ],
  checked: CHECKED,
  faqSubtitle: "Common questions about launching a developer tool.",
  faqs: [
    {
      question: "What does a product launch agency do for a developer tool?",
      answer:
        "It plans the launch angle and date, makes the demo video, launch posts, and listings, warms up your community, and works launch day across Hacker News, Reddit, X, LinkedIn, and Product Hunt. Good ones also run the week after, when the spike has to turn into users.",
    },
    {
      question: "How much does a product launch agency cost?",
      answer:
        "Published prices vary. Literally.dev charges $4,990 per launch plus 5% of ad spend, Genesys Growth lists its senior PMM at $10,500 a month, Olivine Marketing starts projects at $10,000, and Hackmamba starts focused engagements at $5,000. Catchy and Studio1 scope launches on a call.",
    },
    {
      question: "Is a Product Hunt launch worth it for a devtool?",
      answer:
        "It can bring a day of early adopters and a public listing, but its audience is broader than developers. Hacker News and the right subreddits often fit open-source and API products better. Webcrumbs placed 3rd in its first Product Hunt launch with Studio1, alongside launch posts on DEV and Medium.",
    },
    {
      question: "Can an agency guarantee a top spot on launch day?",
      answer:
        "No. Product Hunt, Hacker News, and Reddit rank on genuine engagement and remove votes they think are fake. Be wary of any agency that promises a rank or sells upvotes. A real agency makes the product easy to try and understand, then answers comments while the launch runs.",
    },
    {
      question: "How do I choose a launch agency for a developer tool?",
      answer:
        "Ask for devtool launches by name, the channels used, what's included from planning to the week after, and how much your team has to do. Compare published terms where they exist. Catchy and Olivine Marketing both show named technical-product work on their own sites.",
    },
    {
      question: "How far ahead should a devtool launch be planned?",
      answer:
        "Four to six weeks is a workable window. That leaves time to decide what's new, make sure developers can try the product without a waitlist, build the demo video and posts, and warm up your users.",
    },
  ],
};

/** The service lists, in the order the "More agency lists" links show them. */
export const SERVICE_AGENCY_LISTS: AgencyList[] = [
  TECHNICAL_CONTENT,
  OPEN_SOURCE,
  DISTRIBUTION,
  REDDIT,
  AEO,
  VIDEO,
  LAUNCH,
];
