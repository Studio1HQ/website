import { AGENCY_LISTS, agencyListPath } from "@/data/agency-lists";
import { COMPARISONS } from "@/data/comparisons";
import {
  CREDITS,
  CREDITS_PATH,
  categoryPageSlugs,
  categoryPath,
  getCreditCategory,
} from "@/lib/startup-credits";
import {
  GRAVEYARD,
  GRAVEYARD_PATH,
  getGraveyardCategory,
  graveyardCategoryPageSlugs,
  graveyardCategoryPath,
} from "@/lib/ai-startup-graveyard";
import {
  GOOGLE_GRAVEYARD_PATH,
  STARTUP_GRAVEYARD,
  STARTUP_GRAVEYARD_PATH,
} from "@/lib/startup-graveyard";
import { AMBASSADORS, AMBASSADORS_PATH } from "@/lib/ambassador-programs";
import {
  LAUNCH,
  LAUNCH_PATH,
  getLaunchCategory,
  launchCategoryPageSlugs,
  launchCategoryPath,
} from "@/lib/launch-directories";

/**
 * /link: the pages that aren't in the nav or footer, for LinkedIn and other
 * bios. Generated from the data behind each page, so new ones show up here.
 */
export type HiddenLink = {
  label: string;
  href: string;
  note?: string;
  /** Smaller links shown as chips under this one. */
  children?: { label: string; href: string }[];
};
export type HiddenLinkGroup = { title: string; links: HiddenLink[] };

export const BOOK_CALL_URL = "https://cal.com/studio1/collab";

export function hiddenLinkGroups(): HiddenLinkGroup[] {
  return [
    {
      title: "Free resources",
      links: [
        {
          label: "Free startup & AI credits",
          href: CREDITS_PATH,
          note: `${CREDITS.programs.length} open programs, filtered by use case`,
          children: categoryPageSlugs(CREDITS.programs).map((slug) => ({
            label: getCreditCategory(slug)!.label,
            href: categoryPath(slug),
          })),
        },
        {
          label: "Startup graveyard",
          href: STARTUP_GRAVEYARD_PATH,
          note: `${STARTUP_GRAVEYARD.startups.length} startups that died, and what to learn from them`,
          children: [{ label: "Shut down by Google", href: GOOGLE_GRAVEYARD_PATH }],
        },
        {
          label: "AI startup graveyard",
          href: GRAVEYARD_PATH,
          note: `${GRAVEYARD.startups.length} dead AI startups, each with a second-life idea`,
          children: graveyardCategoryPageSlugs(GRAVEYARD.startups).map((slug) => ({
            label: getGraveyardCategory(slug)!.label,
            href: graveyardCategoryPath(slug),
          })),
        },
        {
          label: "AI ambassador programs",
          href: AMBASSADORS_PATH,
          note: `${AMBASSADORS.programs.length} open programs for students, creators and developers`,
        },
        {
          label: "Launch directories",
          href: LAUNCH_PATH,
          note: `${LAUNCH.sites.length} places to launch a product, from Product Hunt to MCP directories`,
          children: launchCategoryPageSlugs(LAUNCH.sites).map((slug) => ({
            label: getLaunchCategory(slug)!.label,
            href: launchCategoryPath(slug),
          })),
        },
      ],
    },
    {
      title: "Agency guides",
      links: AGENCY_LISTS.map((list) => ({
        label: list.title,
        href: agencyListPath(list),
      })),
    },
    {
      title: "Comparisons",
      links: COMPARISONS.map((comparison) => ({
        label: comparison.title,
        href: `/compare/${comparison.slug}`,
      })),
    },
    {
      title: "Studio1",
      links: [
        { label: "Case studies", href: "/case-studies" },
        { label: "Results", href: "/results" },
        { label: "Services", href: "/services" },
        { label: "Book a call", href: BOOK_CALL_URL },
      ],
    },
  ];
}
