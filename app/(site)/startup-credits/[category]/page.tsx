import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreditsPage } from "@/components/startup-credits/credits-page";
import {
  CREDITS,
  categoryPageSlugs,
  categoryPath,
  creditsDescription,
  getCreditCategory,
  type CreditCategory,
} from "@/lib/startup-credits";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Rebuilt daily so holiday offers drop off after their end date.
export const revalidate = 86400;

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return categoryPageSlugs(CREDITS.programs).map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const meta = getCreditCategory(category);
  if (!meta) return {};
  return pageMetadata({
    title: meta.title,
    description: creditsDescription(category as CreditCategory),
    path: categoryPath(meta.slug),
    locale: DEFAULT_LOCALE,
  });
}

export default async function StartupCreditsCategory({ params }: Props) {
  const { category } = await params;
  if (!categoryPageSlugs(CREDITS.programs).includes(category as CreditCategory))
    notFound();
  return <CreditsPage category={category as CreditCategory} />;
}
