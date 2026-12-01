import type { Metadata } from "next";
import { HackathonsPage } from "@/components/hackathons/hackathons-page";
import { PAST_PARTNERSHIPS } from "@/data/hackathons";
import { HACKATHON_ROBOTS } from "@/lib/hackathons";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { indiaMap } from "@/lib/india-map";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...pageMetadata({
      title: "Hackathons for Developer Tools",
      description:
        "Hackathons with devtool, AI, and open-source teams. Register, finish the pre-hack tasks, and build with the people who make the tools.",
      path: "/hackathons",
      locale: DEFAULT_LOCALE,
    }),
    robots: HACKATHON_ROBOTS,
  };
}

export default function HackathonsIndexPage() {
  return (
    <HackathonsPage
      track={{
        partnerships: PAST_PARTNERSHIPS,
        // Pins are keyed by each partnership's position in the list.
        map: indiaMap(
          PAST_PARTNERSHIPS.map((item, index) => ({
            id: `${index}`,
            lat: item.lat,
            lng: item.lng,
          })),
        ),
      }}
    />
  );
}
