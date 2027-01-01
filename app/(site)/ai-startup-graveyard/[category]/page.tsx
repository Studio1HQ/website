import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GraveyardPage } from "@/components/ai-startup-graveyard/graveyard-page";
import {
  GRAVEYARD,
  getGraveyardCategory,
  graveyardCategoryPageSlugs,
  graveyardCategoryPath,
  graveyardDescription,
  type GraveyardCategory,
} from "@/lib/ai-startup-graveyard";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return graveyardCategoryPageSlugs(GRAVEYARD.startups).map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const meta = getGraveyardCategory(category);
  if (!meta) return {};
  const count = GRAVEYARD.startups.filter((startup) => startup.category === meta.slug).length;
  return pageMetadata({
    // "Didn't last", not "shut down": most of the agent startups were bought or pivoted.
    title: meta.slug === "agents" ? `${meta.title}: ${count} That Didn't Last` : meta.title,
    description: graveyardDescription(category as GraveyardCategory),
    path: graveyardCategoryPath(meta.slug),
    locale: DEFAULT_LOCALE,
  });
}

export default async function AiStartupGraveyardCategory({ params }: Props) {
  const { category } = await params;
  if (!graveyardCategoryPageSlugs(GRAVEYARD.startups).includes(category as GraveyardCategory))
    notFound();
  return <GraveyardPage category={category as GraveyardCategory} />;
}
