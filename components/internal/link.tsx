import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * The dashboard's plain link: next/link without loading ahead. By default
 * next/link asks the server for every link that scrolls into view, and no
 * dashboard page can be cached, so a list of 50 rows cost 50 function runs
 * each time it was opened. A click still answers at once (NavProgress).
 *
 * Use this instead of next/link in the dashboard. Tabs and the sidebar use
 * HoverLink (nav-progress.tsx), which loads the page on hover.
 */
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />;
}
