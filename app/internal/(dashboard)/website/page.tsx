import type { Metadata } from "next";
import { WebsiteView } from "@/components/internal/website/website-view";
import { statsRange, statsWindow } from "@/lib/internal/blog/stats";
import { isAnalyticsConfigured } from "@/lib/internal/google-analytics";
import {
  isSearchConsoleConfigured,
  siteSearchReport,
} from "@/lib/internal/search-console";
import { requireSocials } from "@/lib/internal/socials/data";
import { websiteReport } from "@/lib/internal/website/data";

export const metadata: Metadata = { title: "Website" };

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * studio1hq.com's visitors, channels, pages and results. The same people
 * as Social growth: founders, and whoever is given that area.
 */
export default async function WebsitePage({ searchParams }: Props) {
  await requireSocials();
  const range = statsRange((await searchParams).range);
  const window = statsWindow(range.days);
  const [report, search] = await Promise.all([
    isAnalyticsConfigured() ? websiteReport(window) : null,
    isSearchConsoleConfigured() ? siteSearchReport(window) : null,
  ]);
  return (
    <WebsiteView
      range={range}
      window={window}
      report={report}
      search={search}
    />
  );
}
