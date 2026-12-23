import type { Metadata } from "next";
import { HackathonsPage } from "@/components/hackathons/hackathons-page";
import { PAST_PARTNERSHIPS } from "@/data/hackathons";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { indiaMap } from "@/lib/india-map";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: "Hackathon Agency for DevTools: Studio1 Hackathons",
    description:
      "Studio1 is a hackathon agency for devtools: online and in-person hackathons with devtool, AI, and open-source teams. Register, prep, and build with them.",
    path: "/hackathons",
    locale: DEFAULT_LOCALE,
  });
}

export default function HackathonsIndexPage() {
  // Only confirmed partnerships are shown; with none, the section is left out.
  const partnerships = PAST_PARTNERSHIPS.filter((item) => !item.placeholder);

  return (
    <HackathonsPage
      track={{
        partnerships,
        // Pins are keyed by each partnership's position in the list.
        map: indiaMap(
          partnerships.map((item, index) => ({
            id: `${index}`,
            lat: item.lat,
            lng: item.lng,
          })),
        ),
      }}
    />
  );
}
