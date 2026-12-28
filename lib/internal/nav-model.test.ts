import { describe, expect, it } from "vitest";
import {
  currentItem,
  navModel,
  NO_NAV_COUNTS,
  tabsFor,
  type NavAccess,
} from "@/lib/internal/nav-model";

const NOBODY: NavAccess = {
  overview: false,
  admin: false,
  founder: false,
  role: null,
  blog: null,
  community: null,
  clients: false,
  inbound: false,
  outreach: false,
  influencers: false,
  socials: false,
  jobBoard: false,
  mail: false,
  me: false,
  tasks: false,
  calls: false,
  people: false,
  santa: false,
};

const FOUNDER: NavAccess = {
  overview: true,
  admin: true,
  founder: true,
  role: "admin",
  blog: "reviewer",
  community: "manager",
  clients: true,
  inbound: true,
  outreach: true,
  influencers: true,
  socials: true,
  jobBoard: true,
  mail: true,
  me: true,
  tasks: true,
  calls: true,
  people: true,
  santa: false,
};

const labels = (can: NavAccess) =>
  navModel(can).map((group) => [
    group.title,
    group.items.map((item) => item.label),
  ]);
const every = (can: NavAccess) =>
  navModel(can).flatMap((group) =>
    group.items.flatMap((item) => [
      item,
      ...(item.tabs ?? []),
      ...(item.more ?? []),
    ]),
  );

describe("the menu", () => {
  it("gives a founder 17 links, and the rarely used pages under More", () => {
    expect(labels(FOUNDER)).toEqual([
      [null, ["Home", "My day", "Tasks", "Clients"]],
      ["Sales", ["Inbound", "Outreach"]],
      [
        "Marketing",
        ["Blog", "Social growth", "Website", "Influencers", "Mail"],
      ],
      ["Community", ["Events", "Hackathons", "Campus"]],
      ["Team", ["People", "Job applicants", "Money"]],
      [
        "More",
        [
          "Calls",
          "Founders board",
          "DevRel jobs",
          "DevRel Cohort",
          "Partner pool",
          "Connections",
        ],
      ],
    ]);
  });

  it("names every link once", () => {
    const names = navModel(FOUNDER).flatMap((group) =>
      group.items.map((item) => item.label),
    );
    expect(new Set(names).size).toBe(names.length);
    // In search, where a tab stands alone, no two pages share a name either.
    const byHref = new Map(
      every(FOUNDER).map((page) => [page.href, page.tip ?? page.label]),
    );
    expect(new Set(byHref.values()).size).toBe(byHref.size);
  });

  it("keeps every page the old menu had", () => {
    const hrefs = new Set(every(FOUNDER).map((page) => page.href));
    for (const href of [
      "/",
      "/me",
      "/tasks",
      "/calls",
      "/gtm",
      "/inbound",
      "/inbound/review",
      "/inbound/stats",
      "/inbound/settings",
      "/outreach",
      "/gtm/approvals",
      "/gtm/reports",
      "/clients",
      "/clients/projects",
      "/clients/stats",
      "/blog",
      "/blog/posts",
      "/blog/stats",
      "/blog/external",
      "/socials",
      "/website",
      "/influencers",
      "/subscribers",
      "/community",
      "/community/events",
      "/community/sponsors",
      "/community/budget",
      "/hackathons",
      "/community/waitlist",
      "/community/partner-applications",
      "/community/referrals",
      "/community/applications",
      "/community/campus",
      "/community/tasks",
      "/community/analytics",
      "/mail",
      "/mail/contacts",
      "/templates",
      "/people",
      "/jobs",
      "/money",
      "/money/payroll",
      "/money/payments",
      "/founders",
      "/cohort",
      "/partner-pool",
      "/job-board",
      "/connections",
    ])
      expect(hrefs, href).toContain(href);
  });

  it("shows someone only what they were given", () => {
    expect(labels({ ...NOBODY, me: true, tasks: true, calls: true })).toEqual([
      [null, ["My day", "Tasks"]],
      ["More", ["Calls", "Connections"]],
    ]);
    // A writer: their posts, no numbers.
    const writer = every({ ...NOBODY, blog: "writer" }).map(
      (page) => page.href,
    );
    expect(writer).toEqual(["/blog", "/connections"]);
    // A community viewer sees no money.
    const viewer = every({ ...NOBODY, community: "viewer", mail: true }).map(
      (page) => page.href,
    );
    expect(viewer).not.toContain("/community/budget");
    expect(viewer).not.toContain("/money");
    expect(viewer).toContain("/templates");
    // Inbound without being a founder: nothing to approve, no settings, no report.
    const inbound = every({ ...NOBODY, inbound: true }).map(
      (page) => page.href,
    );
    expect(inbound).toEqual([
      "/inbound",
      "/inbound",
      "/inbound/review",
      "/inbound/stats",
      "/gtm",
      "/connections",
    ]);
    // Outreach alone still reaches the sales summary.
    expect(
      every({ ...NOBODY, outreach: true }).map((page) => page.href),
    ).toEqual(["/outreach", "/gtm", "/connections"]);
  });

  it("counts what's waiting, and says what it is", () => {
    const groups = navModel(FOUNDER, {
      ...NO_NAV_COUNTS,
      heldMail: 5,
      drafts: 1,
      clientsWaiting: 10,
      clientsLate: 1,
    });
    const inbound = currentItem(groups, "/inbound")?.item;
    expect(inbound?.badge).toBe(6);
    expect(inbound?.badgeTitle).toBe("5 emails to sort · 1 draft to approve");
    const clients = currentItem(groups, "/clients")?.item;
    expect(clients?.badge).toBe(11);
    expect(clients?.badgeTitle).toBe(
      "10 pieces waiting on clients · 1 of your pieces late",
    );
    // Someone who can't approve drafts isn't told about them.
    expect(
      currentItem(
        navModel(
          { ...FOUNDER, founder: false },
          { ...NO_NAV_COUNTS, drafts: 4 },
        ),
        "/inbound",
      )?.item.badge,
    ).toBe(0);
  });
});

describe("where a page belongs", () => {
  const groups = navModel(FOUNDER);
  const at = (pathname: string) =>
    currentItem(groups, pathname)?.item.label ?? null;

  it("picks the closest link", () => {
    expect(at("/")).toBe("Home");
    expect(at("/community")).toBe("Events");
    expect(at("/community/events/abc/report")).toBe("Events");
    expect(at("/community/campus")).toBe("Campus");
    expect(at("/community/partner-applications/x")).toBe("Hackathons");
    expect(at("/gtm/approvals")).toBe("Inbound");
    expect(at("/clients/nebius/2026-12")).toBe("Clients");
    expect(at("/mail/campaigns/1")).toBe("Mail");
    expect(at("/subscribers")).toBe("Mail");
    expect(at("/cohort")).toBe("DevRel Cohort");
    expect(at("/profile")).toBeNull();
  });

  it("shows tabs on a section's own pages, not on one record", () => {
    expect(
      tabsFor(groups, "/community/budget")?.tabs.map((tab) => tab.label),
    ).toEqual(["All events", "Sponsors", "Budget", "Numbers", "Summary"]);
    expect(tabsFor(groups, "/community/events/abc")).toBeNull();
    expect(tabsFor(groups, "/blog/posts/123")).toBeNull();
    expect(tabsFor(groups, "/tasks")).toBeNull();
    // A page only links lead to still shows the way back to its section.
    expect(tabsFor(groups, "/gtm")?.item.label).toBe("Inbound");
  });
});
