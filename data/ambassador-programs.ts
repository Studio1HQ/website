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
    banner: "https://replit.com/public/images/opengraph_rebrand.jpg",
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
    banner:
      "https://community-hub.replit.app/api/uploads/public-page-sharing/campus/card-6f996a17-a98d-41db-aade-b3a1f2227abe.png",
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
    banner: "/assets/ambassadors/aws-student-builder-groups.webp",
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
    banner:
      "https://n8niostorageaccount.blob.core.windows.net/n8nio-strapi-blobs-prod/assets/og_image_website_3_afd66761a9.png",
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
    banner:
      "https://www.raycast.com/opengraph-image-pwu6ef.jpg?opengraph-image.1lt0n-zysh9lm.jpg",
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
  {
    id: "microsoft-copilot-student-ambassadors",
    company: "Microsoft",
    program: "Copilot Student Ambassador",
    url: "https://www.microsoft.com/en-us/microsoft-copilot/for-individuals/copilot-student-ambassador",
    banner:
      "https://cdn-dynmedia-1.microsoft.com/is/image/microsoftcorp/MSFT-Ambassador-Hero-Desktop-V1-1920x1080?scl=1&fmt=png-alpha",
    domain: "microsoft.com",
    type: "student",
    perks:
      "Up to $1,500 on completing the program, possible cash bonuses, an ambassador network across 100+ campuses, training and branded merch",
    paid: true,
    whoCanApply:
      "Full-time students who use Copilot at one of Microsoft's affiliated four-year universities and can give 3–5 hours a week.",
    region: "United States (affiliated universities)",
    checkedOn: "2026-12-15",
  },
  {
    id: "cursor-campus-leads",
    company: "Cursor",
    program: "Cursor Campus Leads",
    url: "https://cursor.com/campus-leads",
    banner:
      "https://ptht05hbb1ssoooe.public.blob.vercel-storage.com/assets/og/opengraph-default.png",
    domain: "cursor.com",
    type: "student",
    perks:
      "A paid kickoff trip to Cursor's San Francisco office, 6 months of Cursor Ultra, campus event funding, travel to one hackathon, swag and early access",
    paid: false,
    whoCanApply: "Current university students who can give 5 hours a week.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "modal-ambassadors",
    company: "Modal",
    program: "Modal Ambassadors",
    url: "https://modal.com/ambassadors",
    banner: "https://modal.com/assets/social-image-5.jpg",
    domain: "modal.com",
    type: "community",
    perks:
      "Funding for event venues, food and prizes, Modal credits for you and attendees, early access and a direct line to the Modal team",
    paid: false,
    whoCanApply:
      "Anyone who brings technical builders together: students, founders, researchers and creators. The first cohort favours cities such as London, Paris and Tokyo.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "cloudflare-ambassadors",
    company: "Cloudflare",
    program: "Cloudflare Ambassadors",
    url: "https://www.cloudflare.com/community/",
    banner: "https://www.cloudflare.com/preview.png",
    domain: "cloudflare.com",
    type: "community",
    perks:
      "Meetup and workshop support, credits, Cloudflare experts at your events, marketing assets and swag",
    paid: false,
    whoCanApply:
      "Student leaders, community organisers and technical creators, for a one-year cohort.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "adobe-student-ambassadors",
    company: "Adobe",
    program: "Adobe Student Ambassador Program",
    url: "https://www.adobeforeducation.com/student-ambassador-program-2026",
    banner:
      "https://static.wixstatic.com/media/bdd649_11010025213148fca6a8cd9e9dacb7a7~mv2.png",
    domain: "adobe.com",
    type: "student",
    perks:
      "A welcome kit, points that unlock tiered rewards, career guidance from Adobe leaders, beta product access and event budget for lead ambassadors",
    paid: false,
    whoCanApply:
      "Students on campuses around the world, accepted on a rolling basis.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "swytchcode-campus-ambassadors",
    company: "Swytchcode",
    program: "Swytchcode Campus Ambassador Program",
    url: "https://www.swytchcode.com/campus-ambassadors",
    banner: "https://www.swytchcode.com/preview_campus_ambassador.png",
    domain: "swytchcode.com",
    type: "student",
    perks:
      "Merch, a certificate, early feature access, free execution credits and a Discord ambassador badge",
    paid: false,
    whoCanApply:
      "Students at any university or college worldwide who are comfortable with basic coding and can give 5–10 hours a week.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "edge-impulse-ambassadors",
    company: "Edge Impulse",
    program: "Edge Impulse Ambassador Program",
    url: "https://www.edgeimpulse.com/ambassador-program",
    banner:
      "https://cdn.prod.website-files.com/618cdeef45d18e4ef2fd85f3/6a8e94df64963480dae2edde_hero-visual.webp",
    domain: "edgeimpulse.com",
    type: "creator",
    perks:
      "Paid ambassador engagements, free hardware kits, product betas and previews, and speaking at events for Edge Impulse",
    paid: true,
    whoCanApply:
      "Engineers, makers, educators, YouTubers and researchers working on edge AI, robotics or physical AI.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "arm-ambassadors",
    company: "Arm",
    program: "Arm Ambassador Program",
    url: "https://developer.arm.com/arm-developer-program/ambassadors",
    banner:
      "https://developer.arm.com/-/media/global/resources/developer-program/ambassador/arm-udx-adp2-ambassador-graphic-546x329px-r8_dev-social-graphic-1080x1080px.png?h=4500&iar=0&w=4500&rev=acfbfcfb7d214441ad0c0841d06e8d2b&revision=acfbfcfb-7d21-4441-ad0c-0841d06e8d2b&hash=BA38D2F78FAFE072B06E26C43EC3FD80",
    domain: "arm.com",
    type: "developer",
    perks:
      "Early access to unreleased tools and hardware, paid content opportunities, event sponsorship, travel support and certifications",
    paid: true,
    whoCanApply:
      "Experienced developers, educators, creators and technical leaders with a track record of building or teaching on Arm.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "agora-ambassadors",
    company: "Agora",
    program: "Agora Ambassador Program",
    url: "https://explore.agora.io/agora-ambassador-program",
    banner:
      "https://explore.agora.io/hubfs/Landing%20pages/Agora-Ambassador-Program-featured.jpg",
    domain: "agora.io",
    type: "community",
    perks:
      "Agora developer credits, swag kits, a certificate and digital badge, and in-person bootcamps",
    paid: false,
    whoCanApply:
      "People anywhere with a passion for voice AI, agentic AI or developer tools who can run community work in their local language.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "qdrant-stars",
    company: "Qdrant",
    program: "Qdrant Stars",
    url: "https://qdrant.tech/stars/",
    banner: "https://qdrant.tech/images/social_preview.png",
    domain: "qdrant.tech",
    type: "developer",
    perks:
      "Rewards for published Qdrant content, conference travel funding, beta access, a certificate and swag",
    paid: false,
    whoCanApply:
      "Developers who teach others about Qdrant through talks, tutorials, workshops or open-source work.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "pinecone-pioneers",
    company: "Pinecone",
    program: "Pinecone Pioneers",
    url: "https://www.pinecone.io/community/pinecone-pioneers/",
    banner: "https://www.pinecone.io/api/og/?title=Pinecone%20Pioneers",
    domain: "pinecone.io",
    type: "developer",
    perks:
      "Up to $500 travel and lodging for approved Pinecone talks, early feature access, yearly custom swag and a private channel",
    paid: false,
    whoCanApply:
      "Builders, educators and community leaders who can share something Pinecone-related at least once a quarter. No big audience needed.",
    region: "Global",
    waitlist: true,
    checkedOn: "2026-12-15",
  },
  {
    id: "haystack-ambassadors",
    company: "deepset",
    program: "Haystack Ambassador Program",
    url: "https://haystack.deepset.ai/ambassadors",
    banner:
      "https://haystack.deepset.ai/images/social/ambassadors/ambassadors.png",
    domain: "haystack.deepset.ai",
    type: "developer",
    perks:
      "Direct access to Haystack core engineers, early previews, support for talks and meetups, and amplification on Haystack channels",
    paid: false,
    whoCanApply:
      "Developers active in the Haystack community for at least 6 months who share their work publicly. Applications are reviewed quarterly.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "milvus-ambassadors",
    company: "Zilliz",
    program: "Milvus Ambassador Program (Milvus Polaris)",
    url: "https://docs.google.com/forms/d/e/1FAIpQLSfkVTYObayOaND8M1ci9eF_YWvoKDb-xQjLJYZ-LhbCdLAt2Q/viewform",
    banner: "https://assets.zilliz.com/meta_image_milvus_d6510e10e0.png",
    domain: "milvus.io",
    type: "community",
    perks:
      "1:1 meetings with core contributors, roadmap input, swag, your own local Milvus meetup chapter and speaking slots at Milvus events",
    paid: false,
    whoCanApply:
      "Open-source advocates, event organisers and content creators worldwide with hands-on Milvus experience.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "neo4j-ninjas",
    company: "Neo4j",
    program: "Neo4j Ninjas Program",
    url: "https://neo4j.com/ninjas-program/",
    banner:
      "https://dist.neo4j.com/wp-content/uploads/20250326090635/logo-mark-fullcolor-CMYK-whiteBG-copy-1.jpg",
    domain: "neo4j.com",
    type: "developer",
    perks:
      "Monthly calls with Neo4j engineering, travel reimbursement for conference talks, Ninja gatherings and a community website feature",
    paid: false,
    whoCanApply:
      "People with solid graph expertise who contributed to the Neo4j community in the past year and plan at least two contributions a year.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "grafana-champions",
    company: "Grafana Labs",
    program: "Grafana Champions",
    url: "https://grafana.com/community/champions/",
    banner:
      "https://a-us.storyblok.com/f/1022730/a4cc04f90e/community-champions-logo.svg/m/1200x630/filters:format(png)/",
    domain: "grafana.com",
    type: "community",
    perks:
      "A champions swag store, event invitations, a private Slack with Grafana staff, featured promotion and monthly champions meetings",
    paid: false,
    whoCanApply:
      "Community leaders and experts in the Grafana open-source ecosystem who can make at least four contributions a year.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "kong-champions",
    company: "Kong",
    program: "Kong Champions",
    url: "https://konghq.com/community/kong-champions",
    banner:
      "https://prd-mktg-konghq-com.imgix.net/images/2026/08/6a710303-kong-champions-electric-lime.svg",
    bannerFit: "contain",
    domain: "konghq.com",
    type: "developer",
    perks:
      "A private group and events, a direct line to Kong product and engineering, early product access, speaking slots and swag",
    paid: false,
    whoCanApply:
      "Kong customers, open-source users and partners who advocate for Kong. Applications are reviewed monthly.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "nx-champions",
    company: "Nx",
    program: "Nx Champions",
    url: "https://nx.dev/community",
    banner:
      "https://framerusercontent.com/images/j1jV7CWbn9IzkoNe9UR4STK8TQ.png",
    domain: "nx.dev",
    type: "developer",
    perks:
      "Recognition as an Nx community leader, promotion of your content, a dedicated Discord channel and monthly calls with the Nx team",
    paid: false,
    whoCanApply:
      "Nx users who share knowledge through content, talks or community help.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "gitkraken-ambassadors",
    company: "GitKraken",
    program: "GitKraken Ambassador Program",
    url: "https://www.gitkraken.com/ambassador",
    banner:
      "https://www.gitkraken.com/wp-content/uploads/2025/08/Gitkraken_Ambassador_OG_2025-1024x538.png",
    domain: "gitkraken.com",
    type: "creator",
    perks:
      "GitKraken Advanced, exclusive swag, a feature on gitkraken.com, monthly Git Togethers and swag packs for your events",
    paid: false,
    whoCanApply:
      "GitKraken users who can publish two pieces of content (tutorials, posts, videos or reviews) each quarter.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "opensearch-ambassadors",
    company: "OpenSearch Software Foundation",
    program: "OpenSearch Ambassador Program",
    url: "https://opensearch.org/ambassadors/apply/",
    banner:
      "https://opensearch.org/wp-content/uploads/2025/01/OpenSearch-Feature-Image.png",
    domain: "opensearch.org",
    type: "community",
    perks:
      "Recognition on OpenSearch channels, networking with core contributors, advocacy toolkits and event support",
    paid: false,
    whoCanApply:
      "OpenSearch community members who run meetups, write content or mentor. New ambassadors join each February and August.",
    region: "Global",
    checkedOn: "2026-12-15",
  },
  {
    id: "streamlit-creators",
    company: "Streamlit",
    program: "Streamlit Creators",
    url: "https://streamlit.io/creators",
    banner: "https://streamlit.io/sharing-image-facebook.jpg",
    domain: "streamlit.io",
    type: "creator",
    perks:
      "A place in Streamlit's global group of community leaders and a profile on the Creators page",
    paid: false,
    whoCanApply:
      "Community members who teach others with Streamlit through apps, components, tutorials, videos or meetups.",
    region: "Global",
    closesOn: "2027-01-15",
    checkedOn: "2026-12-15",
  },
  {
    id: "google-student-ambassadors",
    company: "Google",
    program: "Google Student Ambassador Program",
    url: "https://grow.google/intl/en_in/ai-skills/",
    banner: "/assets/ambassadors/google-student-ambassadors.webp",
    domain: "google.com",
    type: "student",
    perks:
      "Exclusive AI tools, expert mentorship, practical AI experience and a learning path through Google AI Skills House",
    paid: false,
    whoCanApply:
      "College students in India who want to lead AI learning and projects on their campus.",
    region: "India",
    checkedOn: "2026-12-15",
  },
];
