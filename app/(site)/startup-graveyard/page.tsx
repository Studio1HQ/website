import type { Metadata } from "next";
import { StartupGraveyardPage } from "@/components/startup-graveyard/graveyard-pages";
import { STARTUP_GRAVEYARD_PATH, startupGraveyardDescription, startupGraveyardTitle } from "@/lib/startup-graveyard";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: startupGraveyardTitle(),
    description: startupGraveyardDescription(),
    path: STARTUP_GRAVEYARD_PATH,
    locale: DEFAULT_LOCALE,
    keywords: ["startup graveyard", "failed startups", "dead startups", "why startups fail", "startup post-mortems", "startup shutdowns"],
  });
}

export default function StartupGraveyard() {
  return <StartupGraveyardPage />;
}
