import type { Metadata } from "next";
import { GoogleGraveyardPage } from "@/components/startup-graveyard/graveyard-pages";
import { GOOGLE_GRAVEYARD_PATH, googleGraveyardDescription, googleGraveyardTitle } from "@/lib/startup-graveyard";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: googleGraveyardTitle(),
    description: googleGraveyardDescription(),
    path: GOOGLE_GRAVEYARD_PATH,
    locale: DEFAULT_LOCALE,
    keywords: ["google products shut down", "discontinued google products", "google graveyard", "google shutdowns"],
  });
}

export default function GoogleGraveyard() {
  return <GoogleGraveyardPage />;
}
