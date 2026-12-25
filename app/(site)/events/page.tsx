import type { Metadata } from "next";
import { EventsPage } from "@/components/events/events-page";
import type { StudioEvent } from "@/data/events";
import { loadStudioEvents } from "@/lib/community";
import {
  ORGANIZATION_ID,
  breadcrumbJsonLd,
  pageMetadata,
  pageUrl,
} from "@/lib/seo";

// Upcoming and past depend on today's date.
export const revalidate = 3600;

const TITLE = "Events: Talks, Hackathons and Meetups";
const DESCRIPTION =
  "Conferences, hackathons, meetups and livestreams Studio1 has spoken at, run or joined, from KubeCon and CityJS to campus hackathons.";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/events",
  keywords: [
    "Studio1 events",
    "developer relations talks",
    "KubeCon",
    "hackathons India",
    "cloud native meetups",
    "DevRel speaker",
  ],
});

/**
 * A plain list of names: Google's Event markup is for pages about one upcoming
 * event, with a full date and address, and most of these are past.
 */
function eventsJsonLd(events: StudioEvent[]) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${pageUrl("/events")}#webpage`,
    url: pageUrl("/events"),
    name: `${TITLE} | Studio1`,
    description: DESCRIPTION,
    about: { "@id": ORGANIZATION_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: events.length,
      itemListElement: events.map((e, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: e.name,
      })),
    },
  };
}

export default async function Page() {
  const now = Date.now();
  const events = await loadStudioEvents(now);
  return (
    <>
      <script
        type="application/ld+json"
        // Event names come from the dashboard, so "</script>" can't end the tag.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(eventsJsonLd(events)).replace(/</g, "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Events", path: "/events" },
            ]),
          ),
        }}
      />
      <EventsPage events={events} now={now} />
    </>
  );
}
