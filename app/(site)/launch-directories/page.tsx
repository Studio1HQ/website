import type { Metadata } from "next";
import { LaunchPage } from "@/components/launch-directories/launch-page";
import { LAUNCH_PATH, launchDescription, launchTitle } from "@/lib/launch-directories";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: launchTitle(),
    description: launchDescription(),
    path: LAUNCH_PATH,
    locale: DEFAULT_LOCALE,
    keywords: [
      "where to launch a product",
      "product hunt alternatives",
      "launch platforms",
      "ai tool directories",
      "submit ai tool",
      "devtool directories",
      "mcp server directories",
      "startup directories",
    ],
  });
}

export default function LaunchDirectories() {
  return <LaunchPage />;
}
