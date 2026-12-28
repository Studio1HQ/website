/**
 * The dashboard's menu as plain data: which links someone gets, in which
 * group, and the pages each link opens as tabs. The sidebar, the tabs above
 * a page and the search all read this one list, so a page added here shows
 * up in all three. No React and no server imports, so the tests can check it.
 */

import type { Nav } from "@/components/internal/icons";
import { atLeast, type BlogAccess, type Role } from "@/lib/internal/roles";
import { SECTIONS, type SectionKey } from "@/lib/internal/sections";

/** An icon's name in components/internal/icons (`Nav`): the menu travels to the browser as data. */
export type NavIcon = keyof typeof Nav;

export type NavPage = {
  href: string;
  label: string;
  /** The name in search and tooltips, when the label alone says too little there ("Hackathon sign-ups"). */
  tip?: string;
  badge?: number;
  badgeTitle?: string;
};

export type NavItem = NavPage & {
  icon: NavIcon;
  /** Its pages, side by side above the page. */
  tabs?: NavPage[];
  /** Pages of its own that only search and links on the page lead to. */
  more?: NavPage[];
  /** Drawn its own way (Secret Santa's snow). */
  look?: "santa";
};

export type NavGroup = {
  /** null: the links at the top, always shown. */
  title: string | null;
  items: NavItem[];
  /** Closed until someone opens it. */
  startClosed?: boolean;
};

/** What someone may open. Each page checks again for itself. */
export type NavAccess = {
  /** Their dashboard starts on Home (not on one area's page). */
  overview: boolean;
  admin: boolean;
  founder: boolean;
  /** The hiring forms' level; null without. */
  role: Role | null;
  blog: BlogAccess | null;
  community: "manager" | "viewer" | null;
  clients: boolean;
  inbound: boolean;
  outreach: boolean;
  influencers: boolean;
  socials: boolean;
  jobBoard: boolean;
  mail: boolean;
  /** On the team list: My day. */
  me: boolean;
  tasks: boolean;
  calls: boolean;
  people: boolean;
  santa: boolean;
};

export type NavCounts = {
  /** New entries per form section. */
  awaiting: Partial<Record<SectionKey, number>>;
  /** People asking for access. */
  requests: number;
  /** Reviews for reviewers, news for writers. */
  blog: number;
  claims: number;
  toPay: number;
  sponsors: number;
  campusFollowUps: number;
  communityTasks: number;
  clientsLate: number;
  clientsToReview: number;
  /** Pieces sitting with a client, for whoever manages clients. */
  clientsWaiting: number;
  outreach: number;
  heldMail: number;
  drafts: number;
  /** Late tasks, and reports due or to read. */
  tasks: number;
};

export const NO_NAV_COUNTS: NavCounts = {
  awaiting: {},
  requests: 0,
  blog: 0,
  claims: 0,
  toPay: 0,
  sponsors: 0,
  campusFollowUps: 0,
  communityTasks: 0,
  clientsLate: 0,
  clientsToReview: 0,
  clientsWaiting: 0,
  outreach: 0,
  heldMail: 0,
  drafts: 0,
  tasks: 0,
};

const say = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** "3 sign-ups to review · 1 partner application", leaving out the zeros. */
const titleOf = (...parts: [count: number, one: string, many?: string][]) =>
  parts
    .filter(([count]) => count > 0)
    .map(([count, one, many]) => say(count, one, many))
    .join(" · ");

/** Drops what this person can't open, and tabs when there is only one page. */
function item(base: NavItem): NavItem {
  const { tabs, more, ...rest } = base;
  return {
    ...rest,
    ...(tabs && tabs.length > 1 ? { tabs } : {}),
    ...(more?.length ? { more } : {}),
  };
}

const only = <T>(...list: (T | false | null | undefined)[]) =>
  list.filter((entry): entry is T => Boolean(entry));

export function navModel(
  can: NavAccess,
  counts: NavCounts = NO_NAV_COUNTS,
): NavGroup[] {
  const form = (key: SectionKey) => atLeast(can.role, SECTIONS[key].minRole);
  const waiting = (key: SectionKey) => counts.awaiting[key] ?? 0;
  const manager = can.community === "manager";

  const top = only<NavItem>(
    can.overview && { href: "/", label: "Home", icon: "LayoutDashboard" },
    can.me && { href: "/me", label: "My day", icon: "Sun" },
    can.tasks && {
      href: "/tasks",
      label: "Tasks",
      icon: "SquareCheckBig",
      badge: counts.tasks,
      badgeTitle: titleOf([
        counts.tasks,
        "late task or report to see to",
        "late tasks or reports to see to",
      ]),
    },
    can.clients &&
      item({
        href: "/clients",
        label: "Clients",
        icon: "Building2",
        badge:
          counts.clientsLate + counts.clientsToReview + counts.clientsWaiting,
        badgeTitle: titleOf(
          [
            counts.clientsWaiting,
            "piece waiting on a client",
            "pieces waiting on clients",
          ],
          [counts.clientsLate, "of your pieces late", "of your pieces late"],
          [
            counts.clientsToReview,
            "waiting for your review",
            "waiting for your review",
          ],
        ),
        more: [
          {
            href: "/clients/projects",
            label: "All projects",
            tip: "Client projects",
          },
          { href: "/clients/stats", label: "Numbers", tip: "Client numbers" },
        ],
      }),
    can.santa && {
      href: "/secret-santa",
      label: "Secret Santa",
      icon: "Sun",
      look: "santa" as const,
    },
  );

  // Both halves of sales in numbers. Under Inbound for whoever has it.
  const salesPages = only<NavPage>(
    { href: "/gtm", label: "Sales summary" },
    can.founder && { href: "/gtm/reports", label: "Sales report" },
  );
  const sales = only<NavItem>(
    can.inbound &&
      item({
        href: "/inbound",
        label: "Inbound",
        icon: "MailOpen",
        badge: counts.heldMail + (can.founder ? counts.drafts : 0),
        badgeTitle: titleOf(
          [counts.heldMail, "email to sort", "emails to sort"],
          [
            can.founder ? counts.drafts : 0,
            "draft to approve",
            "drafts to approve",
          ],
        ),
        tabs: only<NavPage>(
          { href: "/inbound", label: "Leads", tip: "Inbound leads" },
          {
            href: "/inbound/review",
            label: "To sort",
            tip: "Emails to sort",
            badge: counts.heldMail,
            badgeTitle: titleOf([
              counts.heldMail,
              "email to sort",
              "emails to sort",
            ]),
          },
          can.founder && {
            href: "/gtm/approvals",
            label: "To approve",
            tip: "Drafts to approve",
            badge: counts.drafts,
            badgeTitle: titleOf([
              counts.drafts,
              "draft to approve",
              "drafts to approve",
            ]),
          },
          { href: "/inbound/stats", label: "Numbers", tip: "Inbound numbers" },
          can.founder && {
            href: "/inbound/settings",
            label: "Settings",
            tip: "Inbound settings",
          },
        ),
        more: salesPages,
      }),
    can.outreach &&
      item({
        href: "/outreach",
        label: "Outreach",
        icon: "Target",
        badge: counts.outreach,
        badgeTitle: titleOf([
          counts.outreach,
          "of your follow-ups due",
          "of your follow-ups due",
        ]),
        more: can.inbound ? [] : salesPages,
      }),
  );

  const blogTitle =
    can.blog === "reviewer"
      ? `${counts.blog} waiting for review`
      : `${counts.blog} with feedback`;
  const mailTabs = only<NavPage>(
    can.mail && { href: "/mail", label: "Campaigns", tip: "Mail campaigns" },
    can.mail && {
      href: "/mail/contacts",
      label: "Contacts",
      tip: "Mail contacts",
    },
    form("subscribers") && {
      href: SECTIONS.subscribers.path,
      label: SECTIONS.subscribers.nav,
    },
    // Anyone who emails from a form, or can open Mail, can read the templates.
    (can.role || manager || can.mail) && {
      href: "/templates",
      label: "Templates",
      tip: "Email templates",
    },
  );
  const marketing = only<NavItem>(
    can.blog &&
      item({
        href: "/blog",
        label: "Blog",
        icon: "Newspaper",
        badge: counts.blog,
        badgeTitle: counts.blog ? blogTitle : "",
        // Writers have no Google numbers: their list of posts is the whole section.
        tabs:
          can.blog === "reviewer"
            ? [
                { href: "/blog", label: "Summary", tip: "Blog summary" },
                {
                  href: "/blog/posts",
                  label: "Posts",
                  tip: "Blog posts",
                  badge: counts.blog,
                  badgeTitle: counts.blog ? blogTitle : "",
                },
                { href: "/blog/stats", label: "Numbers", tip: "Blog numbers" },
                { href: "/blog/external", label: "DEV and other sites" },
              ]
            : undefined,
      }),
    can.socials && {
      href: "/socials",
      label: "Social growth",
      icon: "TrendingUp",
    },
    can.socials && { href: "/website", label: "Website", icon: "AppWindow" },
    can.influencers && {
      href: "/influencers",
      label: "Influencers",
      icon: "Megaphone",
    },
    mailTabs.length > 0 &&
      item({
        href: mailTabs[0].href,
        label: "Mail",
        icon: "Mail",
        tabs: mailTabs,
      }),
  );

  const signUps = waiting("hackathons");
  // The waitlist has nothing to review, so only partner applications count.
  const partnerForms = waiting("partners");
  const campusForms = waiting("campus");
  const community: NavItem[] = can.community
    ? [
        item({
          href: "/community/events",
          label: "Events",
          icon: "CalendarDays",
          badge: counts.sponsors,
          badgeTitle: titleOf([
            counts.sponsors,
            "sponsor follow-up due",
            "sponsor follow-ups due",
          ]),
          tabs: only<NavPage>(
            { href: "/community/events", label: "All events" },
            {
              href: "/community/sponsors",
              label: "Sponsors",
              badge: counts.sponsors,
              badgeTitle: titleOf([
                counts.sponsors,
                "follow-up due",
                "follow-ups due",
              ]),
            },
            // Money stays with the manager: interns have no Budget page.
            manager && {
              href: "/community/budget",
              label: "Budget",
              tip: "Event budget",
            },
            {
              href: "/community/analytics",
              label: "Numbers",
              tip: "Community numbers",
            },
            { href: "/community", label: "Summary", tip: "Community summary" },
          ),
          more: [
            {
              href: "/community/tasks",
              label: "Community tasks",
              badge: counts.communityTasks,
              badgeTitle: titleOf([
                counts.communityTasks,
                "of your tasks due or late",
                "of your tasks due or late",
              ]),
            },
          ],
        }),
        item({
          href: SECTIONS.hackathons.path,
          label: "Hackathons",
          icon: "Trophy",
          badge: signUps + partnerForms,
          badgeTitle: titleOf(
            [signUps, "sign-up to review", "sign-ups to review"],
            [partnerForms, "partner application", "partner applications"],
          ),
          tabs: [
            {
              href: SECTIONS.hackathons.path,
              label: "Sign-ups",
              tip: "Hackathon sign-ups",
              badge: signUps,
              badgeTitle: titleOf([
                signUps,
                "sign-up to review",
                "sign-ups to review",
              ]),
            },
            {
              href: SECTIONS.waitlist.path,
              label: "Waitlist",
              tip: SECTIONS.waitlist.nav,
            },
            {
              href: SECTIONS.partners.path,
              label: "Partner applications",
              tip: "Hackathon partner applications",
              badge: partnerForms,
              badgeTitle: titleOf([
                partnerForms,
                "application to review",
                "applications to review",
              ]),
            },
            { href: "/community/referrals", label: "Referral links" },
          ],
        }),
        item({
          href: SECTIONS.campus.path,
          label: "Campus",
          icon: "School",
          badge: campusForms + counts.campusFollowUps,
          badgeTitle: titleOf(
            [
              campusForms,
              "campus application to review",
              "campus applications to review",
            ],
            [
              counts.campusFollowUps,
              "campus follow-up due",
              "campus follow-ups due",
            ],
          ),
          tabs: [
            {
              href: SECTIONS.campus.path,
              label: "Applications",
              tip: SECTIONS.campus.nav,
              badge: campusForms,
              badgeTitle: titleOf([
                campusForms,
                "application to review",
                "applications to review",
              ]),
            },
            {
              href: "/community/campus",
              label: "Partners",
              tip: "Campus partners",
              badge: counts.campusFollowUps,
              badgeTitle: titleOf([
                counts.campusFollowUps,
                "follow-up due",
                "follow-ups due",
              ]),
            },
          ],
        }),
      ]
    : [];

  const team = only<NavItem>(
    can.people && {
      href: "/people",
      label: "People",
      icon: "Contact",
      ...(can.admin
        ? {
            badge: counts.requests,
            badgeTitle: titleOf([
              counts.requests,
              "person waiting for access",
              "people waiting for access",
            ]),
          }
        : {}),
    },
    form("jobs") && {
      href: SECTIONS.jobs.path,
      label: SECTIONS.jobs.nav,
      icon: "UserSearch",
      badge: waiting("jobs"),
      badgeTitle: titleOf([
        waiting("jobs"),
        "application to review",
        "applications to review",
      ]),
    },
    can.founder &&
      item({
        href: "/money",
        label: "Money",
        icon: "Banknote",
        badge: counts.claims + counts.toPay,
        badgeTitle: titleOf(
          [counts.claims, "expense claim waiting", "expense claims waiting"],
          [counts.toPay, "payment to make", "payments to make"],
        ),
        tabs: [
          { href: "/money", label: "Summary", tip: "Money summary" },
          {
            href: "/money/payroll",
            label: "Payroll",
            badge: counts.claims,
            badgeTitle: titleOf([
              counts.claims,
              "expense claim waiting",
              "expense claims waiting",
            ]),
          },
          {
            href: "/money/payments",
            label: "Payments",
            badge: counts.toPay,
            badgeTitle: titleOf([
              counts.toPay,
              "payment to make",
              "payments to make",
            ]),
          },
        ],
      }),
  );

  // Pages hardly anyone opens in a week: one click further away.
  const rest = only<NavItem>(
    can.calls && { href: "/calls", label: "Calls", icon: "Phone" },
    can.founder && {
      href: "/founders",
      label: "Founders board",
      icon: "Lightbulb",
    },
    can.jobBoard && {
      href: "/job-board",
      label: "DevRel jobs",
      icon: "BriefcaseBusiness",
    },
    form("cohort") && {
      href: SECTIONS.cohort.path,
      label: SECTIONS.cohort.nav,
      icon: "GraduationCap",
    },
    form("partner-pool") && {
      href: SECTIONS["partner-pool"].path,
      label: SECTIONS["partner-pool"].nav,
      icon: "Handshake",
    },
    { href: "/connections", label: "Connections", icon: "Plug" },
  );

  return [
    { title: null, items: top },
    { title: "Sales", items: sales },
    { title: "Marketing", items: marketing },
    { title: "Community", items: community },
    { title: "Team", items: team },
    { title: "More", items: rest, startClosed: true },
  ].filter((group) => group.items.length > 0);
}

/** Is this page `href`, or one under it? Home is only itself. */
function under(href: string, pathname: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

/**
 * The menu link a page belongs to: the one with the longest address the page
 * sits under, so /community/campus is Campus's and not Events'.
 */
export function currentItem(
  groups: readonly NavGroup[],
  pathname: string,
): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  let length = -1;
  for (const group of groups)
    for (const entry of group.items)
      for (const page of [entry, ...(entry.tabs ?? []), ...(entry.more ?? [])])
        if (page.href.length > length && under(page.href, pathname)) {
          best = { group, item: entry };
          length = page.href.length;
        }
  return best;
}

/**
 * The tabs to show above a page: its section's, on the section's own pages
 * only. One event, one post or one lead has its own way back instead.
 */
export function tabsFor(
  groups: readonly NavGroup[],
  pathname: string,
): { item: NavItem; tabs: NavPage[] } | null {
  const current = currentItem(groups, pathname);
  if (!current?.item.tabs) return null;
  const pages = [...current.item.tabs, ...(current.item.more ?? [])];
  return pages.some((page) => page.href === pathname)
    ? { item: current.item, tabs: current.item.tabs }
    : null;
}
