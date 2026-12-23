import { TEAM, type TeamMember } from "@/data/team";
import { baseUrl } from "@/lib/site";

/** Byline for posts written as the company rather than a person. */
export const TEAM_AUTHOR = "Studio1 Team";

export type AuthorLink = {
  label: string;
  href: string;
};

export type Author = {
  slug: string;
  name: string;
  jobTitle: string;
  bio: string;
  /** Search-result description for the profile page: 160 characters or fewer. */
  metaDescription: string;
  /** Square portrait in /public. */
  image: string;
  knowsAbout: string[];
  /** Official profiles; also the Person schema's sameAs. */
  links: AuthorLink[];
};

export const AUTHORS: Author[] = [
  {
    slug: "arindam-majumder",
    name: "Arindam Majumder",
    jobTitle: "Co-founder",
    bio: "Arindam Majumder is the co-founder of Studio1, where he leads content. He's a developer, technical writer, and community builder, and writes about developer relations, technical content, and getting developer tools in front of the developers who need them.",
    metaDescription:
      "Arindam Majumder, Studio1 co-founder and content lead, writes about developer relations, technical content, and getting devtools in front of developers.",
    image: "/assets/team/arindam-majumder-cutout.webp",
    knowsAbout: [
      "Developer relations",
      "Technical writing",
      "Technical content marketing",
      "Developer communities",
      "Open-source growth",
    ],
    links: [
      { label: "Website", href: "https://www.arindammajumder.com/" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/arindam2004" },
      { label: "GitHub", href: "https://github.com/Arindam200" },
      { label: "YouTube", href: "https://www.youtube.com/@Arindam_1729" },
      { label: "DEV", href: "https://dev.to/arindam_1729" },
    ],
  },
  {
    slug: "amitesh-anand",
    name: "Amitesh Anand",
    jobTitle: "Co-founder",
    bio: "Amitesh Anand is the co-founder of Studio1, where he leads operations. Known online as Astrodevil, he builds AI demos, agent projects, tutorials, and developer education for devtool, AI, and open-source teams.",
    metaDescription:
      "Amitesh Anand (Astrodevil), Studio1 co-founder and operations lead, builds AI demos, agent projects, and developer education for devtool and AI teams.",
    image: "/assets/team/amitesh-profile-square.webp",
    knowsAbout: [
      "AI agents",
      "Developer education",
      "Technical tutorials",
      "Developer relations",
    ],
    links: [
      { label: "Website", href: "https://mranand.com/" },
      { label: "LinkedIn", href: "https://www.linkedin.com/in/amitesh1208/" },
      { label: "X", href: "https://x.com/astrodevil_" },
    ],
  },
];

const authorsByName = new Map(AUTHORS.map((author) => [author.name, author]));
const authorsBySlug = new Map(AUTHORS.map((author) => [author.slug, author]));

export function getAuthorByName(name: string): Author | undefined {
  return authorsByName.get(name);
}

/**
 * A byline as its author's full name: "Arindam", which the dashboard makes
 * from arindam@, is Arindam Majumder, so every post shows the same name,
 * photo and profile link. Any other name is returned as written.
 */
export function fullAuthorName(name: string): string {
  const wanted = name.trim().toLowerCase();
  const matches = AUTHORS.filter(
    (author) =>
      author.name.toLowerCase() === wanted ||
      author.name.split(" ")[0].toLowerCase() === wanted,
  );
  return matches.length === 1 ? matches[0].name : name.trim();
}

const teamMembers = TEAM.flatMap((tier) => tier.members).filter(
  (member): member is TeamMember & { name: string; portrait: string } =>
    !member.open && Boolean(member.name && member.portrait),
);

/**
 * The photo shown next to a byline name. Authors with a profile use theirs;
 * other teammates get their team page portrait, matched on the full name or,
 * since the dashboard often has just a first name ("Shivam"), on a first
 * name only one teammate has. The ?v= cache key is dropped: next/image only
 * takes local images without a query string (next.config.ts).
 */
export function bylinePhoto(name: string): string | undefined {
  const profile = getAuthorByName(fullAuthorName(name));
  if (profile) return profile.image;
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  const exact = teamMembers.find(
    (member) => member.name.toLowerCase() === wanted,
  );
  const byFirst = teamMembers.filter(
    (member) => member.name.split(" ")[0].toLowerCase() === wanted,
  );
  const member = exact ?? (byFirst.length === 1 ? byFirst[0] : undefined);
  return member?.portrait.split("?")[0];
}

export function getAuthorBySlug(slug: string): Author | undefined {
  return authorsBySlug.get(slug);
}

export function authorPath(author: Author): string {
  return `/blog/author/${author.slug}`;
}

export function authorUrl(author: Author): string {
  return `${baseUrl}${authorPath(author)}`;
}

/** Stable id so every page's schema points at the same Person node. */
export function authorPersonId(author: Author): string {
  return `${authorUrl(author)}#person`;
}
