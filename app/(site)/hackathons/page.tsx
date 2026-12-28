import type { Metadata } from "next";
import { HackathonsPage } from "@/components/hackathons/hackathons-page";
import { HUB_FAQS, PAST_PARTNERSHIPS } from "@/data/hackathons";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { indiaMap } from "@/lib/india-map";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  pageMetadata,
  serviceJsonLd,
} from "@/lib/seo";

const TITLE = "Hackathon Agency for DevTools: Studio1 Hackathons";
const DESCRIPTION =
  "Studio1 is a hackathon agency for devtools. We design, promote, run and judge hackathons built around your product, online or in person.";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: "/hackathons",
    locale: DEFAULT_LOCALE,
  });
}

export default function HackathonsIndexPage() {
  // Only confirmed partnerships are shown; with none, the section is left out.
  const partnerships = PAST_PARTNERSHIPS.filter((item) => !item.placeholder);

  const schemas = [
    serviceJsonLd({
      name: "Hackathon Agency for Developer Tools",
      description: DESCRIPTION,
      path: "/hackathons",
      serviceType: "Hackathon Planning and Management",
    }),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Hackathons", path: "/hackathons" },
    ]),
    faqPageJsonLd(HUB_FAQS),
  ];

  return (
    <>
      {schemas.map((schema) => (
        <script
          key={schema["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
      <HackathonsPage
        faqs={HUB_FAQS}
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
    </>
  );
}
