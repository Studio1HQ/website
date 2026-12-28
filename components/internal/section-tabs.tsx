"use client";

import { usePathname } from "next/navigation";
import { Count } from "@/components/internal/nav";
import { HoverLink } from "@/components/internal/nav-progress";
import { tabsFor, type NavGroup } from "@/lib/internal/nav-model";
import { cn } from "@/lib/utils";

/**
 * The pages of a section, side by side above the page: Events · Sponsors ·
 * Budget. Only on those pages themselves; one event or one post has its own
 * way back. It scrolls sideways on a phone, and stops short of the reload
 * button and the bell in the page's corner.
 */
export function SectionTabs({ groups }: { groups: NavGroup[] }) {
  const pathname = usePathname();
  const found = tabsFor(groups, pathname);
  if (!found) return null;
  return (
    <nav
      aria-label={`${found.item.label} pages`}
      className="mb-6 border-b border-[var(--i-line)] md:mr-24 print:hidden"
    >
      <ul className="-mb-px flex items-end gap-5 overflow-x-auto [scrollbar-width:none]">
        {found.tabs.map((tab) => {
          const on = tab.href === pathname;
          return (
            <li key={tab.href} className="shrink-0">
              <HoverLink
                href={tab.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-1.5 whitespace-nowrap border-b-2 text-[14px] transition-colors",
                  on
                    ? "border-[var(--i-accent)] font-medium text-[var(--i-ink)]"
                    : "border-transparent text-[var(--i-muted)] hover:text-[var(--i-ink)]",
                )}
              >
                {tab.label}
                {tab.badge ? (
                  <Count title={tab.badgeTitle ?? null}>{tab.badge}</Count>
                ) : null}
              </HoverLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
