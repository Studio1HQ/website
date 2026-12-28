import { clientGroup } from "@/lib/internal/clients/overview";
import { scopeWork, type ClientScope } from "@/lib/internal/clients/scope";
import { listPosts, sitePosts } from "@/lib/internal/blog/data";
import { clientNeeds, loadClientWork, waitingOnClients } from "@/lib/internal/clients/data";
import { communityBadges, loadEvents } from "@/lib/internal/community/data";
import { openMoneyRequests } from "@/lib/internal/community/repayments-sync";
import { phaseOf } from "@/lib/internal/community/stats";
import { waitingDraftCount } from "@/lib/internal/gtm/drafts";
import { heldMailCount } from "@/lib/internal/inbound/data";
import { overview as hiringOverview } from "@/lib/internal/data";
import { pendingCount } from "@/lib/internal/members";
import { canSeeCalls } from "@/lib/internal/calls/access";
import { listCalls, listChanges } from "@/lib/internal/calls/data";
import { loadOrgs, outreachDue } from "@/lib/internal/outreach/data";
import { dueTasks, outreachSummary, todayCalls } from "@/lib/internal/overview-today";
import { closeOutTodo, dayMonth, formTodo, moneyRequestTodo, plural, type Attention } from "@/lib/internal/overview-todo";
import { engagementLabels, listTasks } from "@/lib/internal/tasks/data";
import { SECTIONS, sectionAccess } from "@/lib/internal/sections";
import { canSeeInbound, canSeeMoney, canSeeOutreach, isAdmin, type Staff } from "@/lib/internal/session";
import { listDays } from "@/lib/internal/team/attendance";
import { teamOverview } from "@/lib/internal/team/overview";
import { taskNeeds } from "@/lib/internal/tasks/needs";
import { writeHref } from "@/lib/internal/tasks/report-status";
import { addDays } from "@/lib/internal/tasks/calendar";
import { periodLabel, type Task } from "@/lib/internal/tasks/shared";
import {
  daysInMonth,
  formatMoney,
  isWeekend,
  istNow,
  minutesSoFar,
  monthLabel,
  monthOf,
  type AttendanceDay,
} from "@/lib/internal/team/shared";

/**
 * The dashboard's front page, per person: one "Needs you" list across every
 * area they can open, plus each area's numbers. Nothing is loaded for an
 * area someone can't see, so the page is also the access boundary.
 */

function money(byCurrency: Record<string, number>) {
  return Object.entries(byCurrency)
    .filter(([, amount]) => amount > 0)
    .map(([currency, amount]) => formatMoney(amount, currency))
    .join(" + ");
}

/** Client work this month, for the Clients tile. Null when it can't be read. */
async function clientsSummary(scope: ClientScope) {
  // Client team members an admin gave specific clients count only theirs.
  const work = scopeWork(scope, await loadClientWork());
  if (!work.ok) return { ok: false as const, missing: work.missing };
  const today = istNow().date;
  // Archived and paused clients are off this tile, like on the Clients page.
  const live = work.rows.filter(
    (row) => row.engagement.status === "active" && row.client?.status === "active" && !row.client.archived_at,
  );
  return {
    ok: true as const,
    // The same ones the Clients page lists as running: not starting later, not ended.
    active: work.clients.filter(
      (client) =>
        clientGroup(
          client,
          work.engagements.filter((item) => item.client_id === client.id),
          today,
        ) === "running",
    ).length,
    done: live.reduce((sum, row) => sum + row.progress.done, 0),
    planned: live.reduce((sum, row) => sum + row.progress.planned, 0),
  };
}

/** Blog posts by stage, for the Blog card and the to-dos. */
async function blogSummary(staff: Staff & { blog: NonNullable<Staff["blog"]> }) {
  const result = await listPosts(staff);
  if (!result.ok) return null;
  const today = istNow().date;
  const month = monthOf(today);
  const by = (status: string) => result.posts.filter((post) => post.status === status).length;
  return {
    reviewer: staff.blog === "reviewer",
    drafts: by("draft"),
    inReview: by("in_review"),
    changes: by("changes_requested"),
    approved: by("approved"),
    /** Live on the site this month, counted from the site itself: most posts never pass through the dashboard. */
    publishedThisMonth: sitePosts().filter((post) => post.date.startsWith(month) && post.date <= today).length,
    // Writers: their own posts with feedback to act on.
    feedback: result.posts.filter(
      (post) => post.created_by === staff.email && (post.status === "changes_requested" || post.status === "approved"),
    ).length,
  };
}

export async function dashboardOverview(staff: Staff) {
  const admin = isAdmin(staff);
  const now = istNow();
  const month = monthOf(now.date);
  const blogStaff = staff.blog ? (staff as Staff & { blog: NonNullable<Staff["blog"]> }) : null;
  // People who log days but aren't admins see their own day and their interns'.
  const ownEmails = admin ? [] : [...(staff.person ? [staff.person.email] : []), ...staff.interns];

  const founder = canSeeMoney(staff);
  const runsCommunity = staff.community === "manager";

  const [
    pipelines, team, blog, requests, community, ownDays, clientsMine, clients, tasks, outreach, myTasks, myCalls, orgs,
    moneyRequests, events, held, drafts, waiting, labels,
  ] = await Promise.all([
    // Every pipeline this person can open: the hiring ones and, for
    // community staff and admins, hackathon registrations.
    staff.role || staff.community ? hiringOverview() : Promise.resolve(null),
    admin ? teamOverview({ money: founder }) : Promise.resolve(null),
    blogStaff ? blogSummary(blogStaff) : Promise.resolve(null),
    admin ? pendingCount() : Promise.resolve(0),
    staff.community ? communityBadges(staff.email) : Promise.resolve(null),
    ownEmails.length ? listDays({ from: now.date, to: now.date, emails: ownEmails }) : Promise.resolve(null),
    staff.clients ? clientNeeds(staff.email, staff.clientScope) : Promise.resolve(null),
    staff.clients ? clientsSummary(staff.clientScope) : Promise.resolve(null),
    taskNeeds(staff),
    canSeeOutreach(staff) ? outreachDue(staff.email) : Promise.resolve(0),
    // Today, for the person themselves: their own tasks and their own calls.
    staff.person ? listTasks({ emails: [staff.person.email], from: now.date, to: now.date }) : Promise.resolve(null),
    canSeeCalls(staff)
      ? Promise.all([listCalls({ from: now.date }), listChanges(now.date, now.date)])
      : Promise.resolve(null),
    canSeeOutreach(staff) ? loadOrgs() : Promise.resolve(null),
    // Community money and past events are the manager's to deal with.
    runsCommunity ? openMoneyRequests() : Promise.resolve([]),
    runsCommunity ? loadEvents(staff.community) : Promise.resolve(null),
    canSeeInbound(staff) ? heldMailCount() : Promise.resolve(0),
    founder ? waitingDraftCount() : Promise.resolve(0),
    staff.clients === "manager" ? waitingOnClients(staff.clientScope) : Promise.resolve([]),
    staff.person ? engagementLabels() : Promise.resolve(null),
  ]);

  // The Hiring card: job and cohort pipelines only (hackathons have their own).
  const hiring =
    pipelines && staff.role
      ? { ...pipelines, pipelines: pipelines.pipelines.filter((pipeline) => SECTIONS[pipeline.key].area === "hiring") }
      : null;

  const todo: Attention[] = [];
  const add = (item: Attention | null) => {
    if (item) todo.push(item);
  };

  // Decide: somebody is waiting for a yes or a no.
  add(moneyRequestTodo(moneyRequests, (amount) => formatMoney(amount)));
  if (team?.ready && team.money) {
    const { payroll, payments } = team.money;
    if (payroll.claimsWaiting) {
      add({
        area: "money",
        part: "decide",
        what: plural(payroll.claimsWaiting, "expense claim"),
        note: "waiting for approval",
        act: "Approve",
        href: "/money/payroll",
      });
    }
    if (payments.ok && payments.toPay) {
      const amount = money(payments.toPayByCurrency);
      add({
        area: "money",
        part: "decide",
        what: plural(payments.toPay, "payment"),
        note: ["to make", amount || null, payments.flagged ? `${payments.flagged} need a look` : null].filter(Boolean).join(" · "),
        act: "Pay",
        href: "/money/payments",
        urgent: payments.flagged > 0,
      });
    }
    // Payslips: a nudge from the 25th, while some are still unsent.
    const unsent = payroll.salaried - payroll.sent;
    if (unsent > 0 && Number(now.date.slice(8)) >= Math.min(25, daysInMonth(month))) {
      add({
        area: "money",
        part: "decide",
        what: plural(unsent, "payslip"),
        note: `to send for ${monthLabel(month)}`,
        act: "Send",
        href: "/money/payroll",
      });
    }
  }
  if (requests) {
    add({
      area: "access",
      part: "decide",
      what: plural(requests, "person", "people"),
      note: "asking for dashboard access",
      act: "Decide",
      href: "/people",
    });
  }
  if (held) {
    add({ area: "inbound", part: "decide", what: plural(held, "email"), note: "lead or not a lead?", act: "Sort", href: "/inbound/review" });
  }
  if (drafts) {
    add({ area: "inbound", part: "decide", what: plural(drafts, "email draft"), note: "to approve before it goes", act: "Read", href: "/gtm/approvals" });
  }

  // Review: forms, for people who can act on an entry; then posts, pieces and reports.
  for (const pipeline of pipelines?.pipelines ?? []) {
    const section = SECTIONS[pipeline.key];
    if (!pipeline.ok || sectionAccess(staff, section) !== "edit") continue;
    add(formTodo({ key: pipeline.key, path: section.path, awaiting: pipeline.awaiting, overdue: pipeline.overdue }));
  }
  if (blog?.reviewer && blog.inReview) {
    add({ area: "blog", part: "review", what: plural(blog.inReview, "blog post"), note: "waiting for review", act: "Read", href: "/blog/posts?tab=review" });
  } else if (blog && !blog.reviewer && blog.feedback) {
    add({ area: "blog", part: "review", what: plural(blog.feedback, "post"), note: "of yours with feedback", act: "Read", href: "/blog/posts?tab=drafts" });
  }
  if (clientsMine?.toReview) {
    add({ area: "clients", part: "review", what: plural(clientsMine.toReview, "client piece"), note: "waiting for your review", act: "Review", href: "/tasks" });
  }
  if (tasks.reportsToRead) {
    add({ area: "team", part: "review", what: plural(tasks.reportsToRead, "report"), note: "to read", act: "Read", href: "/tasks/reports" });
  }

  // Catch up: late, stuck or overdue. Your own late tasks are in "Due today".
  if (clientsMine) {
    if (clientsMine.late) {
      add({ area: "clients", part: "late", what: plural(clientsMine.late, "client piece"), note: "of yours late", act: clientsMine.late === 1 ? "See it" : "See them", href: "/tasks", urgent: true });
    }
    // Blocked on something other than the client: those are in the next line.
    const stuck = clientsMine.blocked - waiting.filter((piece) => piece.deliverable.blocked && piece.engagement.owner === staff.email).length;
    if (stuck > 0) {
      add({ area: "clients", part: "late", what: plural(stuck, "client piece"), note: "blocked, on work you run", act: "Unblock", href: "/clients", urgent: true });
    }
    if (clientsMine.due) {
      add({ area: "clients", part: "late", what: plural(clientsMine.due, "client piece"), note: "of yours due this week", act: clientsMine.due === 1 ? "See it" : "See them", href: "/tasks" });
    }
  }
  if (waiting.length) {
    add({
      area: "clients",
      part: "late",
      what: plural(waiting.length, "client piece"),
      note: `waiting on clients since ${dayMonth(waiting[0].since)}`,
      act: "Chase",
      href: "/clients",
      urgent: waiting[0].since < addDays(now.date, -7),
    });
  }
  if (events?.ok) {
    add(closeOutTodo(events.rows.filter((event) => event.status !== "done" && phaseOf(event, now.date) === "past")));
  }
  if (community?.sponsors) {
    add({ area: "community", part: "late", what: plural(community.sponsors, "sponsor follow-up"), note: "due", act: "Follow up", href: "/community/sponsors" });
  }
  if (community?.partners) {
    add({ area: "community", part: "late", what: plural(community.partners, "campus follow-up"), note: "due", act: "Follow up", href: "/community/campus" });
  }
  if (community?.tasks) {
    add({ area: "community", part: "late", what: plural(community.tasks, "community task"), note: "due", act: "See them", href: "/community/tasks", urgent: true });
  }
  // Outreach (people given it): their own follow-ups due on organisations still in play.
  if (outreach) {
    add({ area: "outreach", part: "late", what: plural(outreach, "outreach follow-up"), note: "due", act: "Follow up", href: "/outreach?view=due" });
  }
  for (const report of tasks.reportsDue) {
    const what = report.period === "week" ? "weekly" : "monthly";
    add({
      area: "team",
      part: "late",
      what: `Your ${what} report`,
      note: `${report.late ? "is late" : report.status === "returned" ? "was sent back" : "is due"} · ${periodLabel(report.period, report.start)}`,
      act: "Write it",
      href: writeHref(report.period, report.start),
      urgent: report.late || report.status === "returned",
    });
  }
  if (team?.ready) {
    // Their own day has its own button at the top of the page.
    const others = team.notLogged.filter((person) => person.email !== staff.email);
    if (others.length && Number(now.time.slice(0, 2)) >= 12) {
      const names = others.slice(0, 3).map((person) => (person.name || person.email.split("@")[0]).split(" ")[0]);
      add({
        area: "team",
        part: "late",
        what: plural(others.length, "person", "people"),
        note: `not logged today · ${names.join(", ")}${others.length > names.length ? ` and ${others.length - names.length} more` : ""}`,
        act: "See who",
        href: "/people",
      });
    }
  }

  // Your own day (employees who aren't admins; admins see the whole team).
  const days = ownDays && ownDays.ok ? ownDays.days : [];
  const myDay: AttendanceDay | null = staff.person ? (days.find((day) => day.email === staff.person?.email) ?? null) : null;
  /** They log days and haven't started today's. Only said when the days could be read. */
  const startDay = admin
    ? Boolean(staff.person && team?.ready && team.notLogged.some((person) => person.email === staff.email))
    : Boolean(staff.person?.kind === "employee" && ownDays?.ok && !myDay && !isWeekend(now.date));

  const tagOf = (task: Task) => {
    const label = task.engagement_id ? labels?.get(task.engagement_id) : null;
    return label && !label.internal ? label.client : null;
  };

  return {
    admin,
    now,
    todo,
    startDay,
    hiring,
    pipelinesOk: pipelines ? pipelines.pipelines.every((pipeline) => pipeline.ok) : true,
    blog,
    team,
    community: staff.community !== null,
    /** The Clients card: this month across active engagements; null without access. */
    clients,
    /** Your own tasks due today or late; null off the team list, `ok: false` when unread. */
    myTasks: myTasks ? (myTasks.ok ? { ok: true as const, ...dueTasks(myTasks.rows, now.date, tagOf) } : { ok: false as const }) : null,
    /** The calls you're in today; null without the Calls page. */
    myCalls: myCalls
      ? myCalls[0].ok
        ? { ok: true as const, items: todayCalls(myCalls[0].rows, myCalls[1].ok ? myCalls[1].rows : [], staff.email, now.date, now.time) }
        : { ok: false as const }
      : null,
    /** The Outreach card (people given it): the pipeline in numbers; null when it can't be read. */
    outreach: orgs?.ok ? { ...outreachSummary(orgs.rows, now.date), mineDue: outreach } : null,
    mine: staff.person
      ? {
          day: myDay,
          soFar: myDay ? minutesSoFar(myDay, now.time) : null,
        }
      : null,
    interns: staff.interns.length
      ? { total: staff.interns.length, logged: days.filter((day) => staff.interns.includes(day.email)).length }
      : null,
  };
}
