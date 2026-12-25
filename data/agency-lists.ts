import type { FAQItem } from "@/components/landing/faq";
import {
  AGENCIES,
  AGENCIES_CHECKED,
  AGENCY_LIST_SOURCES,
  GENERALIST_AGENCIES,
  STUDIO1_AGENCY,
  type Agency,
} from "@/data/agencies";
import { SERVICE_AGENCY_LISTS } from "@/data/service-agency-lists";

/*
 * "Best X agencies" pages (app/(site)/best-*-agencies, drawn by
 * components/pages/compare/agency-list-page.tsx). Studio1 comes first on
 * each, and the page says so; every other entry is taken from that agency's
 * own website on the `checked` date. Add a list here and a three-line route
 * folder; the sitemap, llms.txt and the other lists pick it up.
 */

export type AgencyList = {
  /** The page's path without the slash: "best-aeo-agencies". */
  slug: string;
  /** <title>, 60 characters at most. */
  title: string;
  /** Meta description, 140 to 160 characters. */
  description: string;
  keywords: string[];
  /** The H1, its second part in orange: ["Best AEO", "agencies"]. */
  heading: [string, string];
  /** What the list is of, for breadcrumbs, JSON-LD and links: "AEO agencies". */
  name: string;
  /** Under the H1. "{count}" and "{checked}" are filled in. */
  lede: string;
  /** The Studio1 service page the list is about. */
  service?: { href: string; label: string };
  studio1: Agency;
  agencies: Agency[];
  /** Named on lists, but not specialists: shown after the rest, with a note. */
  alsoNamed?: { title: [string, string]; note: string; agencies: Agency[] };
  /** What to look for in an agency of this kind. */
  criteria?: { title: string; body: string }[];
  /** How the agencies were picked. "{lists}" is filled in with the count. */
  picked: string;
  /** Published lists the picks were counted from. */
  listSources: string[];
  /** When the agencies' sites were checked (YYYY-MM-DD). */
  checked: string;
  faqs: FAQItem[];
  faqSubtitle: string;
};

const DEVELOPER_MARKETING: AgencyList = {
  slug: "best-developer-marketing-agencies",
  title: "8 Best Developer Marketing Agencies for Devtools (2027)",
  description:
    "Compare 8 developer marketing agencies for devtools: Studio1, Draft.dev, Hackmamba, Infrasity and more, with clients and public pricing.",
  keywords: [
    "best developer marketing agencies",
    "developer marketing agency",
    "devtool marketing agency",
    "DevRel agency",
    "technical content marketing agencies",
  ],
  heading: ["Best developer marketing", "agencies"],
  name: "Developer marketing agencies",
  lede: "{count} agencies that market developer tools: what each one does, who it fits, named clients, and public pricing. We're Studio1, so we list ourselves first. Every other entry comes from the agency's own website, checked {checked}.",
  studio1: {
    ...STUDIO1_AGENCY,
    link: {
      before: "Studio1 is the ",
      label: "developer marketing agency",
      href: "/",
      after: " behind this list.",
    },
  },
  agencies: AGENCIES,
  alsoNamed: {
    title: ["Also on many", "lists"],
    note: "These two appear often, but describe themselves as content and SEO agencies for B2B SaaS in general rather than developer specialists.",
    agencies: GENERALIST_AGENCIES,
  },
  picked:
    "We counted how often each agency is named across {lists} published lists of developer marketing and technical content agencies, and kept the developer-focused ones named most often. Most of those lists are written by an agency that ranks itself first, and so is this one.",
  listSources: AGENCY_LIST_SOURCES,
  checked: AGENCIES_CHECKED,
  faqSubtitle: "Common questions about hiring a developer marketing agency.",
  faqs: [
    {
      question: "What does a developer marketing agency do?",
      answer:
        "It helps companies that sell to developers get found, tried, and adopted. Depending on the agency, that covers technical content and tutorials, docs, video, SEO and AI search, community and DevRel programs, launches, and distribution on channels like Reddit, Hacker News, and Dev.to.",
    },
    {
      question: "How much does a developer marketing agency cost?",
      answer:
        "Among agencies that publish prices, writers on demand start around $3,500 a month, content retainers around $5,000 to $9,000 a month, and full-service programs reach $120,000 a year. Many agencies don't publish prices. Studio1 scopes each engagement on a call to your product and goals.",
    },
    {
      question: "How do I choose a developer marketing agency?",
      answer:
        "Start with what you need most: a steady content program, docs, AI search visibility, a launch, or open-source growth. Then check that the agency has done that work for a product like yours, ask who actually writes or ships it, and look for results with public sources rather than unnamed claims.",
    },
    {
      question:
        "Which is the best technical content marketing agency for developer tools?",
      answer:
        "It depends on whether you need content alone or content tied to adoption. Draft.dev and Hackmamba run large networks of engineer-writers, Argot focuses on developer writing and editing, and Infrasity works mostly with early-stage devtool startups. Studio1 writes engineer-led tutorials, comparisons, and deep dives and distributes them on Reddit, X, and Dev.to; for Entelligence AI that distribution reached 304K+ Reddit impressions.",
    },
    {
      question: "Which agencies make developer videos and product demos?",
      answer:
        "Among the agencies on this list, Studio1 and Infrasity list technical video as a service. Studio1 builds the demo project first, then scripts, records, and edits around it: 12 hands-on demo agents plus a launch video for Memori, and open-source demo apps with a walkthrough video for Corsair.",
    },
    {
      question: "Which agency is best for open-source projects?",
      answer:
        "Look for one that runs GitHub growth as a service, not only blog posts: README and onboarding fixes, demo projects, and launch distribution. Studio1's open-source results include Memori growing to 12,000+ GitHub stars and Corsair going from about 300 to 2,000 stars in five weeks.",
    },
    {
      question: "Is a developer marketing agency the same as a DevRel agency?",
      answer:
        "They overlap. Developer marketing covers content, SEO, launches, and campaigns; DevRel adds advocacy, community, talks, and events. Some agencies do only content, while others, such as Studio1 and Hackmamba, also offer DevRel.",
    },
  ],
};

/** Every list, the main one first. */
export const AGENCY_LISTS: AgencyList[] = [
  DEVELOPER_MARKETING,
  ...SERVICE_AGENCY_LISTS,
];

export function getAgencyList(slug: string) {
  return AGENCY_LISTS.find((list) => list.slug === slug);
}

/** A list's path: "/best-aeo-agencies". */
export const agencyListPath = (list: AgencyList) => `/${list.slug}`;
