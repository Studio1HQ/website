import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LaunchPage } from "@/components/launch-directories/launch-page";
import {
  LAUNCH,
  getLaunchCategory,
  launchCategoryPageSlugs,
  launchCategoryPath,
  launchDescription,
  type LaunchCategory,
} from "@/lib/launch-directories";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ category: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return launchCategoryPageSlugs(LAUNCH.sites).map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  const meta = getLaunchCategory(category);
  if (!meta) return {};
  return pageMetadata({
    title: meta.title,
    description: launchDescription(meta.slug),
    path: launchCategoryPath(meta.slug),
    locale: DEFAULT_LOCALE,
  });
}

export default async function LaunchDirectoriesCategory({ params }: Props) {
  const { category } = await params;
  if (!launchCategoryPageSlugs(LAUNCH.sites).includes(category as LaunchCategory)) notFound();
  return <LaunchPage category={category as LaunchCategory} />;
}
