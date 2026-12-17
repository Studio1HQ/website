import type { Metadata } from "next";
import { GraveyardPage } from "@/components/ai-startup-graveyard/graveyard-page";
import { GRAVEYARD_PATH, graveyardDescription, graveyardTitle } from "@/lib/ai-startup-graveyard";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: graveyardTitle(),
    description: graveyardDescription(),
    path: GRAVEYARD_PATH,
    locale: DEFAULT_LOCALE,
    keywords: [
      "ai startup graveyard",
      "dead ai startups",
      "ai startups that failed",
      "ai startup shutdowns",
      "vibe coding startups shut down",
      "failed ai startups list",
      "ai acqui-hires",
    ],
  });
}

export default function AiStartupGraveyard() {
  return <GraveyardPage />;
}
