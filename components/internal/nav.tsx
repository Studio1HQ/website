"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { CaretRight, Nav, type Icon } from "@/components/internal/icons";
import { useSidebarCollapsed } from "@/components/internal/mobile-nav";
import { HoverLink } from "@/components/internal/nav-progress";
import { SantaNavLink } from "@/components/internal/santa/nav-link";
import { useHiddenSections } from "@/components/internal/sidebar-prefs";
import { currentItem, type NavGroup as Group, type NavItem } from "@/lib/internal/nav-model";
import { SIDEBAR_EASE, SIDEBAR_FADE } from "@/lib/internal/sidebar";
import { cn } from "@/lib/utils";

/*
 * Desktop with the sidebar folded down to its icons (see MobileNavPanel).
 * The icons never move: the sidebar narrows around them while names and
 * counts fade (still read by screen readers; names show as tooltips via
 * data-tip), a count turns into a dot and group titles fold into a rule.
 */
const FOLDED_SHOW = cn(
  "opacity-0 transition-opacity",
  SIDEBAR_EASE,
  "md:group-data-[collapsed=true]/sidebar:opacity-100",
);

/**
 * A row's count: a small solid circle with the number (wider for 10+),
 * the same orange as the bell's unread dot. Still, no glow.
 */
export function Count({
  children,
  title,
  className,
}: {
  children: number;
  title: string | null;
  className?: string;
}) {
  return (
    <span
      title={title ?? undefined}
      className={cn(
        "inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--i-accent)] px-[5px] text-[10.5px] font-semibold leading-none tabular-nums text-white",
        className,
      )}
    >
      {children > 99 ? "99+" : children}
    </span>
  );
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
  const { href, label, badge } = item;
  const IconComponent = Nav[item.icon];
  const count = badge ? item.badgeTitle || `${badge} new` : null;
  const name = item.tip ?? label;
  return (
    <HoverLink
      href={href}
      aria-current={active ? "page" : undefined}
      data-tip={count ? `${name} · ${count}` : name}
      className={cn(
        "group flex h-10 shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-[9px] text-[15px] transition-colors md:h-8 md:text-[14px]",
        active
          ? "bg-black/[0.06] font-medium text-[var(--i-ink)] dark:bg-white/[0.09]"
          : "text-[var(--i-ink-2)] hover:bg-black/[0.035] hover:text-[var(--i-ink)] dark:hover:bg-white/[0.05]",
      )}
    >
      <span className="relative flex shrink-0">
        <IconComponent
          size={18}
          weight="regular"
          className={active ? "text-[var(--i-ink)]" : "text-[var(--i-muted)] group-hover:text-[var(--i-ink-2)]"}
          aria-hidden
        />
        {badge ? (
          <span
            aria-hidden
            className={cn(
              "absolute -right-1 -top-1 size-2 rounded-full bg-[var(--i-accent)] ring-2",
              "ring-[var(--i-sidebar)]",
              FOLDED_SHOW,
            )}
          />
        ) : null}
      </span>
      <span className={cn("flex-1", SIDEBAR_FADE)}>{label}</span>
      {badge ? (
        <Count title={count} className={cn("ml-2", SIDEBAR_FADE)}>
          {badge}
        </Count>
      ) : null}
    </HoverLink>
  );
}

/**
 * A link's own pages. They show as tabs above the page (SectionTabs), so
 * here they are only for the search, which reads every page from the sidebar.
 */
function SearchOnly({ item }: { item: NavItem }) {
  const pages = [...(item.tabs ?? []), ...(item.more ?? [])];
  if (!pages.length) return null;
  const Glyph = Nav[item.icon];
  return (
    <div data-subnav hidden>
      {pages.map((page) => (
        <a key={page.href} href={page.href} data-tip={page.tip ?? page.label} tabIndex={-1}>
          <Glyph size={16} aria-hidden />
        </a>
      ))}
    </div>
  );
}

/**
 * A group title, and the switch for its section: click it to fold the
 * section's links away or bring them back (a chevron shows which). Folded to
 * icons, the title shrinks to nothing (rows 1fr → 0fr, so the links below
 * glide up instead of jumping) while it fades.
 */
function GroupTitle({
  children,
  icon: GroupIcon,
  open,
  onToggle,
}: {
  children: React.ReactNode;
  icon?: Icon;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className={cn(
        "grid grid-rows-[1fr] transition-[grid-template-rows,opacity]",
        SIDEBAR_EASE,
        "md:group-data-[collapsed=true]/sidebar:grid-rows-[0fr] md:group-data-[collapsed=true]/sidebar:opacity-0",
      )}
    >
      <div className="min-h-0 overflow-hidden">
        {/* A row of its own: the section's icon, its name, and an arrow that
            turns down while it's open, so a closed sidebar still reads as a
            menu rather than a list of labels. */}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="group/title mb-1 flex h-7 w-full items-center gap-2.5 whitespace-nowrap rounded-md px-[10px] text-left text-[12px] font-medium tracking-[0.01em] text-[var(--i-faint)] transition-colors hover:text-[var(--i-muted)]"
        >
          {GroupIcon ? (
            <GroupIcon size={14} aria-hidden className="shrink-0" />
          ) : null}
          <span className="flex-1">{children}</span>
          <CaretRight
            size={13}
            aria-hidden
            className={cn(
              "shrink-0 transition-transform duration-200",
              open && "rotate-90",
            )}
          />
        </button>
      </div>
    </div>
  );
}

/**
 * The short line between groups once their titles fold away: sits in the
 * gap above whatever follows it (`className` sets how far up).
 */
function FoldedRule({ className }: { className: string }) {
  return (
    <span aria-hidden className="relative mx-2.5 block h-0">
      <span
        className={cn(
          "absolute inset-x-0 h-px bg-[var(--i-line)]",
          FOLDED_SHOW,
          className,
        )}
      />
    </span>
  );
}

/** Each section's icon, on its heading row. */
const GROUP_ICONS: Record<string, Icon> = {
  Sales: Nav.Handshake,
  Marketing: Nav.Radio,
  Community: Nav.HeartHandshake,
  Team: Nav.Network,
  More: Nav.LayoutList,
};

/**
 * The sections someone has closed, kept in this browser ("|"-separated
 * titles). A section that starts closed (More) is listed once it's opened.
 */
const CLOSED_KEY = "studio1-sidebar-closed";
const closedListeners = new Set<() => void>();

function subscribeClosed(listener: () => void) {
  closedListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    closedListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readClosed() {
  try {
    return localStorage.getItem(CLOSED_KEY) ?? "";
  } catch {
    return "";
  }
}

function setListed(title: string, listed: boolean) {
  const titles = new Set(readClosed().split("|").filter(Boolean));
  if (listed) titles.add(title);
  else titles.delete(title);
  try {
    localStorage.setItem(CLOSED_KEY, [...titles].join("|"));
  } catch {
    // private window or blocked storage: the section still toggles until reload
  }
  closedListeners.forEach((listener) => listener());
}

function NavGroup({
  title,
  startClosed = false,
  current = false,
  children,
}: {
  title: string;
  /** Closed until someone opens it (More): pages hardly anyone needs. */
  startClosed?: boolean;
  /** One of its pages is showing: open, whatever was saved. */
  current?: boolean;
  children: React.ReactNode;
}) {
  // As it starts on the server and on first paint; a saved choice applies once the browser says so.
  const listed = useSyncExternalStore(subscribeClosed, readClosed, () => "")
    .split("|")
    .includes(title);
  const closed = (startClosed ? !listed : listed) && !current;
  const folded = useSidebarCollapsed();
  // Switched off in Customise sidebar: kept in the page (hidden), so the
  // dialog can still list it to switch back on.
  const off = useHiddenSections().includes(title);
  return (
    <div className="mt-5 md:mt-3.5" data-group={title} hidden={off}>
      <FoldedRule className="-top-2.5" />
      <GroupTitle
        icon={GROUP_ICONS[title]}
        open={!closed}
        onToggle={() => setListed(title, !listed)}
      >
        {title}
      </GroupTitle>
      {/* Folded to icons, every section shows: there are no titles to reopen them by. */}
      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity]",
          SIDEBAR_EASE,
          closed
            ? "grid-rows-[0fr] opacity-0 md:group-data-[collapsed=true]/sidebar:grid-rows-[1fr] md:group-data-[collapsed=true]/sidebar:opacity-100"
            : "grid-rows-[1fr] opacity-100",
        )}
        inert={closed && !folded}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-0.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * The sidebar's links, drawn from the menu list (lib/internal/nav-model.ts).
 * The first group has no title: Home, My day, Tasks and Clients are always
 * there. A link stays lit on every page of its section.
 */
export function InternalNav({ groups }: { groups: Group[] }) {
  const current = currentItem(groups, usePathname());
  const links = (group: Group) =>
    group.items.map((item) =>
      item.look === "santa" ? (
        <SantaNavLink key={item.href} active={current?.item === item} />
      ) : (
        <div key={item.href} className="contents">
          <NavLink item={item} active={current?.item === item} />
          <SearchOnly item={item} />
        </div>
      ),
    );
  return (
    <nav aria-label="Dashboard" className="flex flex-col">
      {groups.map((group) =>
        group.title === null ? (
          <div key="top" className="flex flex-col gap-0.5">
            {links(group)}
          </div>
        ) : (
          <NavGroup
            key={group.title}
            title={group.title}
            startClosed={group.startClosed}
            current={current?.group === group}
          >
            {links(group)}
          </NavGroup>
        ),
      )}
    </nav>
  );
}
