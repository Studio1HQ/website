import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StartupGraveyardPage } from "@/components/startup-graveyard/graveyard-pages";
import {
  STARTUP_GRAVEYARD,
  getStartupCategory,
  startupCategoryPageSlugs,
  startupCategoryPath,
  startupGraveyardDescription,
  type StartupCategory,
} from "@/lib/startup-graveyard";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return startupCategoryPageSlugs(STARTUP_GRAVEYARD.startups).map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const meta = getStartupCategory(category);
  if (!meta) return {};
  return pageMetadata({
    title: `${meta.label} Startup Graveyard`,
    description: startupGraveyardDescription(category as StartupCategory),
    path: startupCategoryPath(meta.slug),
    locale: DEFAULT_LOCALE,
  });
}

export default async function StartupGraveyardCategory({ params }: Props) {
  const { category } = await params;
  if (!startupCategoryPageSlugs(STARTUP_GRAVEYARD.startups).includes(category as StartupCategory)) notFound();
  return <StartupGraveyardPage category={category as StartupCategory} />;
}
