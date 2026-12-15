import type { AmbassadorProgram } from "@/lib/ambassador-programs";

/**
 * Ambassador, campus and creator programs that were open when last checked,
 * each on the company's own page (checkedOn). Remove a program once it
 * closes; don't mark it. Studio1's own program isn't here: it leads the page
 * as a waitlist (components/ambassador-programs/ambassador-page.tsx).
 */

export const AMBASSADORS_UPDATED_AT = "2026-12-15";

export const AMBASSADOR_PROGRAMS: AmbassadorProgram[] = [
  {
    id: "firecrawl-ambassadors",
    company: "Firecrawl",
    program: "Firecrawl Ambassadors (Founding 100)",
    url: "https://firecrawl.dev/ambassadors",
    banner: "https://www.firecrawl.dev/og.png",
    domain: "firecrawl.dev",
    type: "creator",
    perks:
      "250K credits a month, $150–$1,500 bonus per approved post and build bounties",
    paid: true,
    whoCanApply:
      "Builders with any audience size who ship one public contribution every 30 days.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "higgsfield-creator-partnership",
    company: "Higgsfield",
    program: "Creator Partnership Program",
    url: "https://higgsfield.ai/creator-partnership-program",
    banner: "https://static.higgsfield.ai/public/thumbnail/default.jpg",
    domain: "higgsfield.ai",
    type: "creator",
    perks:
      "A full Higgsfield plan renewed every month and early access to new models",
    paid: false,
    whoCanApply:
      "Anyone whose work centres on AI content; no minimum follower count.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "kimi-ambassador",
    company: "Kimi",
    program: "Kimi Ambassador Program",
    url: "https://www.kimi.ai/lp/kimi-ambassador",
    banner:
      "https://kimi-file.kimi.ai/prod-chat-kimi/kfs/4/2/2026-07-29/1d9ko7m7f2ena620lnadg?x-tos-process=image%2Fauto-orient%2C1%2Fstrip%2Fignore-error%2C1",
    domain: "kimi.com",
    type: "community",
    perks:
      "Kimi API credits, early access to new models and a direct line to the product team",
    paid: false,
    whoCanApply:
      "Community leaders, technical creators and AI practitioners; no large following needed.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "mistral-ambassadors",
    company: "Mistral AI",
    program: "Mistral AI Ambassador Program",
    url: "https://docs.mistral.ai/community/ambassadors",
    banner: "https://docs.mistral.ai/og/en/resources/ambassadors/image.png",
    domain: "mistral.ai",
    type: "developer",
    perks: "Free API credits, the early access program and VIP event invites",
    paid: false,
    whoCanApply:
      "People with AI/ML experience who already advocate for Mistral and can commit 6+ months.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "capy-ambassadors",
    company: "Capy",
    program: "Capy Ambassador Program",
    url: "https://capy.ai/ambassadors",
    banner: "https://capy.ai/_marketing/opengraph-image.png",
    domain: "capy.ai",
    type: "developer",
    perks:
      "A free Capy Max plan ($200–$1,000 tier), early access and meetup support",
    paid: false,
    whoCanApply:
      "Developers who build with Capy and make one contribution a month.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "manus-fellows",
    company: "Manus",
    program: "Manus Fellow Program",
    url: "https://www.manus.im/fellows",
    banner: "https://files.manuscdn.com/webapp/media/ogBanner.png",
    domain: "manus.im",
    type: "community",
    perks:
      "Free Manus credits, stipends for the events you host, swag and early access",
    paid: false,
    whoCanApply:
      "Community builders, industry experts and power users who host about one event a month.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "replit-ambassadors",
    company: "Replit",
    program: "Replit Ambassador Program",
    url: "https://replit.com/community/ambassadors",
    domain: "replit.com",
    type: "community",
    perks:
      "Replit credits, early feature access, swag, AMAs and in-person events",
    paid: false,
    whoCanApply:
      "Active Replit users who host communities, run local events or post about building.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "replit-creators",
    company: "Replit",
    program: "Replit & Co. (Creator Program)",
    url: "https://replit.com/creators",
    banner:
      "https://replit-creators-new.replit.app/api/static/images/creators/replit-and-co-share-card-v2.png",
    domain: "replit.com",
    type: "creator",
    perks:
      "3 months of Replit Core, conference tickets, early access and showcases",
    paid: false,
    whoCanApply:
      "Business and tech creators with an engaged audience; no posting quota.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "replit-campus-leaders",
    company: "Replit",
    program: "Replit Campus Leaders",
    url: "https://replit.com/community/campus-leaders",
    domain: "replit.com",
    type: "student",
    perks: "Replit credits, swag for campus events and early feature access",
    paid: false,
    whoCanApply:
      "Students, TAs and faculty at a school or university, for 3–4 hours a month.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "heygen-ambassadors",
    company: "HeyGen",
    program: "HeyGen Ambassador Program",
    url: "https://www.heygen.com/geniverse/ambassador-program",
    banner:
      "https://cdn.sanity.io/images/pdhqcmb1/production/9097279b4ef91dbf5fdbc67b6d33ecbc4e53596e-3840x2016.png?fit=max&fm=png",
    domain: "heygen.com",
    type: "community",
    perks:
      "Free credits, reimbursed workshop costs and a private ambassador community",
    paid: false,
    whoCanApply:
      "Entrepreneurs, marketers, educators and creators; selective, reviewed within 4 weeks.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "claude-community-ambassadors",
    company: "Anthropic",
    program: "Claude Community Ambassadors",
    url: "https://claude.com/community/ambassadors",
    banner:
      "https://assets.claude.com/b46529adbd87da89ebb1e8191178d53278f93d1b.jpg?w=1200&h=630&fit=crop",
    domain: "claude.com",
    type: "community",
    perks:
      "Monthly Claude API credits, event funding, swag and pre-release access",
    paid: false,
    whoCanApply:
      "People who lead a community and build hands-on with Claude; no developer title needed.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "grok-campus-leads",
    company: "Grok",
    program: "Grok Campus Lead",
    url: "https://grok.com/campus-leads",
    banner: "https://media.x.ai/v1/website/cl_rooftop-be72eb1d.jpg",
    domain: "grok.com",
    type: "student",
    perks:
      "A year of X Ultra, a paid kickoff trip to San Francisco, event funding and swag",
    paid: false,
    whoCanApply: "University students who can give about 5 hours a week.",
    region: "Global",
    closesOn: "2027-01-05",
    checkedOn: "2026-12-15",
  },
  {
    id: "cursor-ambassadors",
    company: "Cursor",
    program: "Cursor Ambassadors",
    url: "https://cursor.com/ambassadors",
    banner:
      "https://ptht05hbb1ssoooe.public.blob.vercel-storage.com/assets/ambassadors/og/og-image.png",
    domain: "cursor.com",
    type: "community",
    perks: "Free Cursor credits, nightly builds, meetup funding and merch",
    paid: false,
    whoCanApply:
      "Users 18+ who will host meetups or hackathons, or help on the forum.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "microsoft-student-ambassadors",
    company: "Microsoft",
    program: "Microsoft Learn Student Ambassadors",
    url: "https://learn.microsoft.com/en-us/training/student-hub/become-a-student-ambassador",
    banner: "https://learn.microsoft.com/en-us/media/open-graph-image.png",
    domain: "microsoft.com",
    type: "student",
    perks:
      "Microsoft 365, Visual Studio Enterprise, $150 a month in Azure credits and swag",
    paid: false,
    whoCanApply:
      "Any student in any field, part- or full-time; no application needed to start.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "aws-student-builder-groups",
    company: "AWS",
    program: "AWS Student Builder Groups (group leader)",
    url: "https://builder.aws.com/connect/community/cloud-clubs",
    banner: "https://builder.aws.com/assets/og-one-theme-DAe-rxmc.png",
    domain: "aws.amazon.com",
    type: "student",
    perks:
      "AWS credits, certification exam vouchers and swag to run a campus group",
    paid: false,
    whoCanApply: "Students 18+ enrolled at a college or university.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "aws-community-builders",
    company: "AWS",
    program: "AWS Community Builders",
    url: "https://builder.aws.com/community/community-builders",
    banner: "https://builder.aws.com/assets/og-one-theme-DAe-rxmc.png",
    domain: "aws.amazon.com",
    type: "developer",
    perks:
      "AWS credits, access to AWS service teams and support for your content",
    paid: false,
    whoCanApply: "Anyone 18+ who publishes technical AWS content.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "lovable-ambassadors",
    company: "Lovable",
    program: "Lovable Ambassador Program",
    url: "https://community.lovable.app/ambassadors",
    banner:
      "https://community.lovable.app/__l5e/assets-v1/14331f31-2e53-4043-b7c3-90702d84a8ef/comm-hub-og.png",
    domain: "lovable.dev",
    type: "community",
    perks:
      "A free Pro account, meetup reimbursement, coaching and access to the team",
    paid: false,
    whoCanApply:
      "Lovable users who lead a city, campus or industry community, or teach.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "elevenlabs-ambassadors",
    company: "ElevenLabs",
    program: "ElevenLabs Ambassador Program",
    url: "https://elevenlabs.io/ambassador",
    banner: "https://elevenlabs.io/cover.png",
    domain: "elevenlabs.io",
    type: "community",
    perks: "Platform credits, early access, event funding and merch",
    paid: false,
    whoCanApply:
      "ElevenLabs users 18+ with a community or audience and a plan to contribute.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "n8n-ambassadors",
    company: "n8n",
    program: "n8n Ambassador Program",
    url: "https://ambassadors.n8n.io/become-an-ambassador",
    domain: "n8n.io",
    type: "community",
    perks:
      "Event promotion, direct access to the n8n team and a private ambassador Discord",
    paid: false,
    whoCanApply:
      "People who will host at least 3 n8n events a year for 12 months.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "kiro-ambassadors",
    company: "Kiro",
    program: "Kiro Ambassadors",
    url: "https://kiro.dev/ambassadors/",
    banner: "https://kiro.dev/images/pages/ambassadors.png",
    domain: "kiro.dev",
    type: "developer",
    perks:
      "A year of Kiro premium, private betas and credits for community events",
    paid: false,
    whoCanApply:
      "Kiro power users, community builders and technical voices; no experience required.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "twilio-champions",
    company: "Twilio",
    program: "Twilio Champions (Builder Track)",
    url: "https://www.twilio.com/en-us/champions",
    banner:
      "https://www.twilio.com/content/dam/twilio-com/core-assets/social/twilio-com-default-ogimage.png",
    domain: "twilio.com",
    type: "developer",
    perks: "Twilio API credits, swag, speaking slots and visibility",
    paid: false,
    whoCanApply:
      "Working developers and independent builders 18+; full-time students can't apply.",
    region: "North America, EU and UK",
    closesOn: "2027-02-28",
    checkedOn: "2026-12-15",
  },
  {
    id: "raycast-ambassadors",
    company: "Raycast",
    program: "Raycast Ambassadors",
    url: "https://www.raycast.com/ambassadors",
    domain: "raycast.com",
    type: "community",
    perks: "Free Raycast Pro with Advanced AI, event funding and merch",
    paid: false,
    whoCanApply: "Anyone 18+ who wants to host Raycast community events.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "runway-creative-partners",
    company: "Runway",
    program: "Runway Creative Partners Program",
    url: "https://runway.com/creative-partners-program",
    banner:
      "https://runway.com/opengraph-image.png?opengraph-image.1oltnwfb7pfkb.png",
    domain: "runwayml.com",
    type: "creator",
    perks: "A complimentary Max plan and early access to new tools and models",
    paid: false,
    whoCanApply:
      "Artists, teams and creators working with AI; handpicked, no time commitment.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "luma-creative-partners",
    company: "Luma AI",
    program: "Luma Creative Partner Program",
    url: "https://lumalabs.ai/creative-partner-program",
    banner:
      "https://static.cdn-luma.com/files/sanity/1476daae-68be-4550-9fa1-ad3eefae2f62.jpg",
    domain: "lumalabs.ai",
    type: "creator",
    perks:
      "Up to 200K credits a month, early access and meetings with the team",
    paid: false,
    whoCanApply:
      "Creators with about 7K+ engaged followers who post Luma work every month.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "nvidia-developer-champions",
    company: "NVIDIA",
    program: "NVIDIA Developer Champions",
    url: "https://developer.nvidia.com/developer-champions-program",
    banner:
      "https://developer.download.nvidia.com/images/og/key-visual-og-1200x630.jpg",
    domain: "nvidia.com",
    type: "developer",
    perks:
      "Access to NVIDIA experts, event promotion, exclusive merch and private events",
    paid: false,
    whoCanApply:
      "Developers 18+ with solid NVIDIA-stack expertise; invite-only cohort that reviews applications.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "docker-captains",
    company: "Docker",
    program: "Docker Captains",
    url: "https://www.docker.com/community/captains/",
    banner:
      "https://www.docker.com/app/uploads/brand/social/docker-og-default.png",
    domain: "docker.com",
    type: "developer",
    perks: "Beta access, swag, Docker Pro discounts and an education budget",
    paid: false,
    whoCanApply:
      "Docker experts 18+ with a track record of helping the community.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "cerebras-ambassadors",
    company: "Cerebras",
    program: "Cerebras Ambassadors",
    url: "https://www.cerebras.ai/ambassadors",
    banner:
      "https://cdn.sanity.io/images/e4qjo92p/production/24cd2407ad016a5490bd334c9263af622a11f114-1920x1080.png?rect=0,36,1920,1008&w=1200&h=630&fit=max&auto=format",
    domain: "cerebras.ai",
    type: "community",
    perks: "Cerebras compute credits and a budget to host Cafe Compute meetups",
    paid: false,
    whoCanApply: "AI builders who want to run local inference meetups.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "aaif-ambassadors",
    company: "Agentic AI Foundation",
    program: "AAIF Ambassador Program",
    url: "https://aaif.io/learn-more-about-the-program",
    banner:
      "https://cdn.sanity.io/images/4o10fa7h/production/0e08e1f89de63c88f65181a9e14da000483b02dc-1376x768.png?rect=0,23,1376,722&w=1200&h=630",
    domain: "aaif.io",
    type: "community",
    perks:
      "Recognition, leadership briefings, swag and conference ticket discounts",
    paid: false,
    whoCanApply:
      "People who make one public contribution a month about MCP, goose or AGENTS.md.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "openai-student-collective",
    company: "OpenAI",
    program: "OpenAI Student Collective (Campus Lead)",
    url: "https://openai.com/student-collective/",
    banner:
      "https://images.ctfassets.net/kftzwdyauwt9/42Z2G2I50GkWl9w3391X8B/4713c78c90b2c0ddb40bfc22c621940c/OAI_Student_Collective_Web_Banner_Social.png?w=1600&h=900&fit=fill",
    domain: "openai.com",
    type: "student",
    perks:
      "A ChatGPT subscription, Codex credits, event funding and a cash stipend each semester",
    paid: true,
    whoCanApply:
      "Undergraduates 18+ graduating after Dec 2027, not ambassadors for another AI company.",
    region: "US, Canada, UK, France, Germany, India, Japan, South Korea",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "zed-campus-ambassador",
    company: "Zed",
    program: "Zed Campus Ambassador",
    url: "https://zed.dev/education/zed-campus-ambassador",
    banner:
      "https://zed.dev/api/og?title=Zed%20Education%3A%20Campus%20Ambassador%20Program",
    domain: "zed.dev",
    type: "student",
    perks:
      "A budget to sponsor events, mentorship, merch and access to the team",
    paid: false,
    whoCanApply:
      "Undergrad or master's students who will host 3+ Zed events a year.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
];
