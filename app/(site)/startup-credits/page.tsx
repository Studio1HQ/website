import type { Metadata } from "next";
import { CreditsPage } from "@/components/startup-credits/credits-page";
import { creditsDescription, creditsTitle } from "@/lib/startup-credits";
import { CREDITS_PATH } from "@/lib/startup-credits";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Rebuilt daily so holiday offers drop off after their end date.
export const revalidate = 86400;

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: creditsTitle(),
    description: creditsDescription(),
    path: CREDITS_PATH,
    locale: DEFAULT_LOCALE,
    keywords: [
      "startup credits",
      "free startup credits",
      "free ai credits",
      "free ai api credits",
      "free cloud credits",
      "aws activate credits",
      "openai startup credits",
      "startup perks",
    ],
  });
}

export default function StartupCredits() {
  return <CreditsPage />;
}
