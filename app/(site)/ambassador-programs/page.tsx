import type { Metadata } from "next";
import { AmbassadorPage, ambassadorsAnswer } from "@/components/ambassador-programs/ambassador-page";
import { AMBASSADORS_PATH } from "@/lib/ambassador-programs";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Rebuilt daily so programs past their closing date drop off.
export const revalidate = 86400;

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: "AI Ambassador Programs Open Now: Students and Creators",
    description:
      "Ambassador, campus and creator programs open now at AI and devtool companies, each checked on the company's own page.",
    path: AMBASSADORS_PATH,
    locale: DEFAULT_LOCALE,
    keywords: [
      "ai ambassador programs",
      "campus ambassador programs",
      "student ambassador programs",
      "ai student ambassador",
      "developer ambassador programs",
      "creator programs ai",
      "paid ambassador programs",
    ],
  });
}

export default function AmbassadorPrograms() {
  return <AmbassadorPage />;
}
