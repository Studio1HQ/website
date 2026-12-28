import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/internal/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Briefcase, PencilSimple, Plus } from "@/components/internal/icons";
import { inScope } from "@/lib/internal/clients/scope";
import { canSeeMoney, requireClients, staffName } from "@/lib/internal/session";
import { readLinks } from "@/lib/internal/clients/links";
import { cleanMonth } from "@/lib/internal/clients/clean";
import { ensureNextCycles, takesNewMonths } from "@/lib/internal/clients/cycles";
import {
  devrelReady,
  incomplete,
  loadClientBySlug,
  loadCycles,
  loadDeliverables,
  loadEngagements,
  loadMilestones,
  loadPartners,
  loadPeople,
  loadScopeLines,
  loadTemplates,
  ownerChoices,
} from "@/lib/internal/clients/data";
import { finishedTasks } from "@/lib/internal/clients/finished";
import { isTarget, metricKey, numberRuns } from "@/lib/internal/clients/numbers";
import {
  STARS,
  STARS_TARGET,
  clientGroup,
  guessPiece,
  isOneOff,
  isOpenEngagement,
  pauseState,
  readySteps,
  reminderText,
  toCheck,
  untickRepeats,
  dayRange,
  type ReadyStep,
} from "@/lib/internal/clients/overview";
import { canChangeDeliverable, isWithClient, withClientSince } from "@/lib/internal/clients/rules";
import { projectName, projectPath } from "@/lib/internal/clients/projects";
import {
  DELIVERABLE_KINDS,
  daysBetween,
  engagementTypes,
  formatDay,
  labelOf,
  lastDay,
  monthLabel,
  monthOf,
  namesFrom,
  personName,
  plural,
  shiftMonth,
  templateFor,
  thisMonth,
  todayKey,
  type Engagement,
} from "@/lib/internal/clients/schema";
import { one } from "@/lib/internal/community/stats";
import { Card, CardTitle, EmptyState, ExternalLink, Field, Fields, Notice, PageHeader, buttonClass, NoteText } from "@/components/internal/ui";
import { LinkTabs, Pill } from "@/components/internal/community/ui";
import { ClientsLoadNotice, ClientsMigrationNotice } from "@/components/internal/clients/ui";
import { ClientArchiveButton, ClientDialog } from "@/components/internal/clients/client-dialog";
import { EngagementDialog } from "@/components/internal/clients/engagement-dialog";
import { CycleStartButton } from "@/components/internal/clients/cycle-controls";
import { KeyNumbers } from "@/components/internal/clients/key-numbers";
import { Partners } from "@/components/internal/clients/partners";
import { Milestones } from "@/components/internal/clients/milestones";
import { ClientDocs, ClientLinks, ClientLinksDialog } from "@/components/internal/clients/client-links";
import { FactsStrip, PieceStep, PlanCard, StepRow, StepsCard, WaitingCard } from "@/components/internal/clients/client-overview";
import { ClientStatusMenu } from "@/components/internal/clients/client-status-menu";
import { FinishedTasks, type TickTask } from "@/components/internal/clients/finished-tasks";
import { PauseDialog, ResumeButton } from "@/components/internal/clients/pause-dialog";
import { ReminderDialog } from "@/components/internal/clients/reminder-dialog";
import { StarsDialog } from "@/components/internal/clients/stars-dialog";
import { WrapUpDialog } from "@/components/internal/clients/wrap-up-dialog";
import { ClientLogo } from "@/components/internal/clients/client-logo";
import { EngagementDetails, Fold, ProjectList, countNote } from "@/components/internal/clients/project-parts";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  // The title is data too: check access before reading the client.
  const [staff, { slug }] = await Promise.all([requireClients(), params]);
  const found = await loadClientBySlug(slug);
  return {
    title: found.ok && found.client && inScope(staff.clientScope, found.client.id) ? found.client.name : "Client",
  };
}

const backLink = (
  <Link href="/clients" className="inline-flex items-center gap-1 hover:text-[var(--i-ink)]">
    <ArrowLeft size={13} /> Clients
  </Link>
);

const counts = new Intl.NumberFormat("en-US");

/**
 * A client, shown by the kind of work it is:
 *
 *   monthly      the month against its plan (`?m=` for another month)
 *   one-off      its pieces as steps, and Wrap up
 *   starting     what to have ready before the first day
 *   paused       until when and why, then the same as above
 *
 * beside what's waiting on them and the finished tasks nobody has added
 * yet. Every month, key numbers, partners and the company's details sit
 * folded at the bottom; a month's own page has every piece.
 */
export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, { slug }, query] = await Promise.all([requireClients(), params, searchParams]);
  const manager = staff.clients === "manager";
  // Invoices and the contract are money: the founders' alone. Notes are for
  // client managers, not the Client team.
  const money = canSeeMoney(staff);
  const found = await loadClientBySlug(slug);
  if (!found.ok) {
    return (
      <>
        <PageHeader eyebrow={backLink} title="Client" />
        {found.missing ? <ClientsMigrationNotice message={found.message} /> : <Notice tone="error">{found.message}</Notice>}
      </>
    );
  }
  const client = found.client;
  // Not there, or not one of the clients an admin gave this person.
  if (!client || !inScope(staff.clientScope, client.id)) notFound();

  // Links from before projects had pages of their own (?month=, ?tab=work):
  // the month they meant is a project now.
  const oldMonth = cleanMonth(one(query.month));
  const oldTab = one(query.tab);
  if (oldMonth || oldTab === "work" || oldTab === "week" || one(query.view) === "month")
    redirect(projectPath(client.slug, oldMonth ?? thisMonth(), { engagement: one(query.engagement) ?? null }));
  if (oldTab === "report") redirect(projectPath(client.slug, thisMonth(), { view: "report" }));

  const links = readLinks(client.links);
  const today = todayKey();
  const current = thisMonth();
  const next = shiftMonth(current, 1);

  const [engagements, people, templates, owners, finished] = await Promise.all([
    loadEngagements({ clientId: client.id }),
    loadPeople(),
    loadTemplates(),
    ownerChoices(),
    finishedTasks(),
  ]);
  if (!engagements.ok && engagements.missing) {
    return (
      <>
        <PageHeader eyebrow={backLink} title={client.name} />
        <ClientsMigrationNotice message={engagements.message} />
      </>
    );
  }
  const engagementRows = engagements.ok ? engagements.rows : [];
  const engagementIds = engagementRows.map((item) => item.id);
  const names = people.ok ? namesFrom(people.rows) : {};
  const types = engagementTypes(templates.ok ? templates.rows : []);
  // A new project's checklist opens on its type's template.
  const plans = Object.fromEntries(types.map((type) => [type.value, templateFor(type.value, templates.ok ? templates.rows : []).lines]));
  const running = engagementRows.filter((item) => item.status === "active");
  // The one new partners, milestones and readings are added to.
  const primary = running[0] ?? engagementRows[0] ?? null;

  const devrelPromise = Promise.all([
    devrelReady(),
    engagementIds.length ? loadMilestones(engagementIds) : null,
    engagementIds.length ? loadPartners(engagementIds) : null,
  ]);
  let cycles = engagementIds.length ? await loadCycles({ engagementIds }) : null;
  // This month's projects start themselves: a running engagement with no row
  // for the current month gets one (last month's plan carried over) the first
  // time anyone opens the company. Running it twice changes nothing. Not
  // for a client that is paused, ended or archived.
  const missingNow = cycles?.ok
    ? running.filter((item) => !cycles!.ok || !cycles!.rows.some((cycle) => cycle.engagement_id === item.id && cycle.month === current))
    : [];
  if (missingNow.length && takesNewMonths(client)) {
    const started = await ensureNextCycles({ month: current, by: staff.email, engagementIds: missingNow.map((item) => item.id) });
    // Read again, past this request's kept copy (it's from before the months
    // were made). Also when nothing was made here: someone else opening the
    // page at the same moment may have started them.
    if (started.ok) cycles = await loadCycles({ engagementIds }, { fresh: true });
  }
  const allCycles = cycles?.ok ? cycles.rows : [];
  const cycleIds = allCycles.map((cycle) => cycle.id);
  const [lines, deliverables, [devrel, milestones, partners]] = await Promise.all([
    loadScopeLines(cycleIds),
    loadDeliverables({ cycleIds }),
    devrelPromise,
  ]);
  const lineRows = lines.ok ? lines.rows : [];
  const pieces = deliverables.ok ? deliverables.rows : [];
  // Every engagement's rows, not only the running one's: what was logged on
  // an ended or second engagement stays on the company's page.
  const milestoneRows = milestones?.ok ? milestones.rows : [];
  const partnerRows = partners?.ok ? partners.rows : [];
  // Partners and milestones: when new ones would go to DevRel-style work, or
  // the company already has some on any engagement.
  const devrelWork = Boolean(
    primary && devrel && (!["blogs_only", "internal"].includes(primary.type) || milestoneRows.length || partnerRows.length),
  );
  const devrelMissing = Boolean((milestones && !milestones.ok && milestones.missing) || (partners && !partners.ok && partners.missing));


  // What kind of client this is, and the month it's showing.
  const group = clientGroup(client, engagementRows, today);
  const several = engagementRows.length > 1;
  const open = engagementRows.filter((item) => isOpenEngagement(item, today));
  /** The work the page is about: what's still on, else the latest that ended. */
  const about = open.length ? open : engagementRows.slice(0, 1);
  const main = about[0] ?? null;
  const oneOff = isOneOff(about);
  const askedMonth = cleanMonth(one(query.m));
  const startMonth = group === "starting" && main?.starts_on ? monthOf(main.starts_on) : null;
  const month = askedMonth ?? startMonth ?? current;
  const name = (value: string) => monthLabel(value).split(" ")[0];
  const cyclesOf = (value: string) => allCycles.filter((cycle) => cycle.month === value);
  const shownCycles = cyclesOf(month);
  const linesIn = (cycleId: string) => lineRows.filter((line) => line.cycle_id === cycleId);
  const piecesIn = (cycleId: string) => pieces.filter((item) => item.cycle_id === cycleId);

  // Up to three months to switch between: the one shown, and those around it.
  const months = [...new Set([...allCycles.map((cycle) => cycle.month), month, ...(open.length ? [current] : [])])].sort();
  const at = months.indexOf(month);
  const nearby = months.slice(Math.max(0, Math.min(at - 1, months.length - 3)), Math.max(0, Math.min(at - 1, months.length - 3)) + 3);

  // All time, for the facts along the bottom.
  const live = pieces.filter((item) => item.status === "published");
  const reach = live.reduce((sum, item) => sum + (item.views ?? 0), 0);
  const firstMonth = [...allCycles].map((cycle) => cycle.month).sort()[0];

  // What they still have to answer, from any month, longest first.
  const withThem = pieces
    .filter(isWithClient)
    .map((deliverable) => ({ deliverable, since: withClientSince(deliverable) }))
    .sort((a, b) => a.since.localeCompare(b.since));

  // Finished tasks nobody has added as a piece: a client manager's to pick.
  const own = finished.rows.filter((task) => engagementIds.includes(task.engagement_id));
  const checking = toCheck(own, today);
  const ticks: TickTask[] = untickRepeats(
    checking.map((task) => {
      const guess = guessPiece(task.title);
      return {
        id: task.id,
        title: task.title,
        who: [personName(task.email, names), formatDay(task.done_on, today)].filter(Boolean).join(", "),
        ...guess,
        link: task.link,
      };
    }),
  ).sort((a, b) => Number(b.tick) - Number(a.tick));

  const runs = numberRuns(milestoneRows);
  const reading = (metric: string) => runs.find((run) => metricKey(run.metric) === metricKey(metric))?.latest.value ?? null;
  const stars = reading(STARS);
  const target = reading(STARS_TARGET);

  // Near the month's end, a running project without next month gets a start button.
  const nextMissing =
    manager && takesNewMonths(client) && Number(today.slice(8)) >= 25
      ? open.filter(
          (item) =>
            item.status === "active" &&
            !(item.ends_on && item.ends_on < `${next}-01`) &&
            !(item.starts_on && monthOf(item.starts_on) > next) &&
            !allCycles.some((cycle) => cycle.engagement_id === item.id && cycle.month === next),
        )
      : [];

  const kinds = [...new Set(about.map((item) => labelOf(types, item.type)))].join(" and ");
  const datesOf = (item: Engagement) =>
    item.starts_on && item.ends_on
      ? dayRange(item.starts_on, item.ends_on, (value) => formatDay(value, today))
      : item.ends_on
        ? `until ${formatDay(item.ends_on, today)}`
        : item.starts_on && item.starts_on > today
          ? `from ${formatDay(item.starts_on, today)}`
          : "";
  const subtitle = [
    kinds,
    main && about.length === 1 ? datesOf(main) : "",
    main?.owner ? `run by ${personName(main.owner, names)}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  const newProject = manager ? (
    <EngagementDialog
      clientId={client.id}
      workspacePath={`/clients/${client.slug}`}
      owners={owners}
      names={names}
      me={staff.email}
      types={types}
      money={money}
      plans={plans}
      trigger={
        <button type="button" className={buttonClass(engagementRows.length ? "secondary" : "accent", "sm")}>
          <Plus size={13} /> New project
        </button>
      }
    />
  ) : null;

  /* ------------------------------------------------ the month, by kind */

  const planGroups = about
    .map((engagement) => {
      const cycle = shownCycles.find((item) => item.engagement_id === engagement.id) ?? null;
      const planLines = cycle ? linesIn(cycle.id).filter((line) => line.planned > 0 || piecesIn(cycle.id).some((item) => item.scope_line_id === line.id)) : [];
      const outside = cycle ? piecesIn(cycle.id).filter((item) => !linesIn(cycle.id).some((line) => line.id === item.scope_line_id)) : [];
      const outsideLive = outside.filter((item) => item.status === "published").length;
      const growth = engagement.type === "github_growth" && stars !== null && target !== null;
      return {
        key: engagement.id,
        name: about.length > 1 ? projectName(engagement, client.name, types) : undefined,
        cycle,
        lines: [
          ...(growth ? [{ key: "stars", label: STARS, done: stars, planned: target }] : []),
          ...planLines.map((line) => ({
            key: line.id,
            label: line.label || labelOf(DELIVERABLE_KINDS, line.kind),
            done: piecesIn(cycle!.id).filter((item) => item.scope_line_id === line.id && item.status === "published").length,
            planned: line.planned,
          })),
          ...(outsideLive ? [{ key: "outside", label: "Outside the plan", done: outsideLive, planned: 0 }] : []),
        ],
        empty: cycle ? (
          planLines.length ? undefined : (
            <>
              No plan for {name(month)}.{" "}
              {manager ? (
                <Link
                  href={projectPath(client.slug, month, { engagement: several ? engagement.id : null })}
                  className="underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]"
                >
                  Set it
                </Link>
              ) : null}
            </>
          )
        ) : (
          <span className="flex flex-wrap items-center justify-between gap-2">
            {name(month)} hasn&apos;t been started.
            {manager ? <CycleStartButton engagementId={engagement.id} month={month} label={`Start ${name(month)}`} /> : null}
          </span>
        ),
      };
    });
  const monthPlanned = shownCycles.reduce((sum, cycle) => sum + linesIn(cycle.id).reduce((all, line) => all + Math.max(0, line.planned), 0), 0);
  const monthLive = shownCycles.reduce((sum, cycle) => sum + piecesIn(cycle.id).filter((item) => item.status === "published").length, 0);
  const daysLeft = month === current ? daysBetween(today, lastDay(month)) : 0;
  const monthHref = projectPath(client.slug, month, { engagement: several && shownCycles[0] ? shownCycles[0].engagement_id : null });
  const reportHref = projectPath(client.slug, month, { engagement: several && shownCycles[0] ? shownCycles[0].engagement_id : null, view: "report" });
  const viewer = { email: staff.email, clients: staff.clients };

  const planCard = (
    <PlanCard
      title={
        group === "starting"
          ? `${plural(monthPlanned, "piece")} planned`
          : monthPlanned
            ? `${monthLive} of ${monthPlanned} live`
            : `${monthLive} live in ${name(month)}`
      }
      note={group === "wrapUp" && main?.ends_on ? `Ended ${formatDay(main.ends_on, today)}` : month === current ? (daysLeft ? `${plural(daysLeft, "day")} left in ${name(month)}` : `Last day of ${name(month)}`) : monthLabel(month)}
      groups={planGroups}
      href={shownCycles.length ? monthHref : undefined}
      hrefLabel={`Every ${name(month)} piece`}
    />
  );

  // A one-off's pieces from every month are its steps, and what's planned but not added yet comes after.
  const aboutIds = new Set(about.map((item) => item.id));
  const stepPieces = pieces
    .filter((item) => aboutIds.has(item.engagement_id))
    .sort((a, b) => Number(b.status === "published") - Number(a.status === "published") || (a.published_at ?? a.created_at).localeCompare(b.published_at ?? b.created_at));
  const gaps = lineRows
    .filter((line) => allCycles.some((cycle) => cycle.id === line.cycle_id && aboutIds.has(cycle.engagement_id)))
    .flatMap((line) => {
      const have = stepPieces.filter((item) => item.scope_line_id === line.id).length;
      return line.planned > have ? [{ id: line.id, label: line.label || labelOf(DELIVERABLE_KINDS, line.kind), left: line.planned - have }] : [];
    });
  const steps = stepPieces.length + gaps.reduce((sum, gap) => sum + gap.left, 0);
  const stepsDone = stepPieces.filter((item) => item.status === "published").length;
  const stepsCard = (
    <StepsCard
      title={steps ? `${stepsDone} of ${steps} done` : "No pieces yet"}
      note={main ? projectName(main, client.name, types) : undefined}
      footer={
        shownCycles.length ? (
          <Link href={monthHref} className="text-[12.5px] text-[var(--i-ink-2)] underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]">
            Add or edit pieces
          </Link>
        ) : undefined
      }
    >
      {stepPieces.map((piece) => (
        <PieceStep key={piece.id} piece={piece} today={today} canChange={canChangeDeliverable(viewer, piece)} />
      ))}
      {gaps.map((gap) => (
        <StepRow key={gap.id} done={false} label={gap.label}>
          {gap.left} to add
        </StepRow>
      ))}
    </StepsCard>
  );

  const ready = readySteps({
    client,
    engagement: main,
    planned: shownCycles.some((cycle) => linesIn(cycle.id).some((line) => line.planned > 0)),
    month: name(month),
    stars: stars !== null && target !== null,
    links: links.length,
  });
  const readyCount = ready.filter((step) => step.done).length;
  const editEngagement = (label: string) =>
    manager && main ? (
      <EngagementDialog
        engagement={money ? main : { ...main, contract_url: null }}
        clientId={client.id}
        workspacePath={`/clients/${client.slug}`}
        owners={owners}
        names={names}
        types={types}
        money={money}
        trigger={
          <button type="button" className={buttonClass("secondary", "sm")}>
            {label}
          </button>
        }
      />
    ) : null;
  const startsIn = main?.starts_on ? daysBetween(today, main.starts_on) : null;
  /** What's there already, or the button that adds it. */
  const readyRight = (step: ReadyStep): ReactNode => {
    if (step.key === "dates") return step.done && main ? datesOf(main) : editEngagement("Add dates");
    if (step.key === "owner") return step.done ? personName(main?.owner ?? "", names) : editEngagement("Pick someone");
    if (step.key === "contact")
      return step.done
        ? client.contact_name || client.contact_email
        : manager ? (
            <ClientDialog
              client={client}
              trigger={
                <button type="button" className={buttonClass("secondary", "sm")}>
                  Add contact
                </button>
              }
            />
          ) : null;
    if (step.key === "plan") {
      if (shownCycles.length)
        return (
          <Link href={monthHref} className={step.done ? "underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]" : buttonClass("secondary", "sm")}>
            {step.done ? plural(shownCycles.reduce((sum, cycle) => sum + linesIn(cycle.id).reduce((all, line) => all + line.planned, 0), 0), "piece") : "Set the plan"}
          </Link>
        );
      return manager && main ? <CycleStartButton engagementId={main.id} month={month} label="Set the plan" small /> : null;
    }
    if (step.key === "stars") {
      const both = stars !== null && target !== null;
      return (
        <span className="flex items-center gap-2">
          {both ? `${counts.format(stars)} to ${counts.format(target)}` : null}
          {manager && main ? <StarsDialog engagementId={main.id} now={stars} target={target} label={both ? "Update" : "Add both"} /> : null}
        </span>
      );
    }
    return step.done ? plural(links.length, "link") : manager ? <ClientLinksDialog clientId={client.id} links={links} label="Add links" button /> : null;
  };
  const readyCard = (
    <StepsCard
      title={startsIn === null ? "No start date yet" : startsIn > 0 ? `Starts in ${plural(startsIn, "day")}` : "Ready to start"}
      note={`${readyCount} of ${ready.length} things ready`}
    >
      {ready.map((step) => (
        <StepRow key={step.key} done={step.done} label={step.label}>
          {readyRight(step)}
        </StepRow>
      ))}
    </StepsCard>
  );

  const waitingCard = (
    <WaitingCard
      name={client.name}
      pieces={withThem}
      today={today}
      mayChange={(deliverable) => canChangeDeliverable(viewer, deliverable)}
      action={
        <ReminderDialog
          name={client.name}
          text={reminderText({
            contact: client.contact_name ?? "",
            from: staffName(staff).split(" ")[0],
            pieces: withThem.map(({ deliverable, since }) => ({
              title: deliverable.title,
              since,
              link: deliverable.review_url || deliverable.draft_url || deliverable.pr_url || null,
            })),
            today,
            day: (value) => formatDay(value, today),
          })}
        />
      }
    />
  );
  const tickList =
    manager && ticks.length && group !== "past" ? <FinishedTasks clientId={client.id} tasks={ticks} canLeaveOut={finished.canLeaveOut} /> : null;

  // Its work, or the reason there's none to show.
  const showWork = Boolean(main) && group !== "past" && group !== "talking" && (group !== "paused" || shownCycles.length > 0);
  const workCard = !showWork ? null : group === "starting" ? readyCard : oneOff ? stepsCard : planCard;
  const pause = pauseState(client, today);
  const left = [
    checking.length ? `${plural(checking.length, "finished task")} to check` : "",
    withThem.length ? `${plural(withThem.length, "piece")} waiting on ${client.name}` : "",
  ].filter(Boolean);
  const foldOpen = !workCard;

  return (
    <>
      <PageHeader
        eyebrow={backLink}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <ClientLogo slug={client.slug} name={client.name} website={client.website} size={28} className="mr-0.5" />
            {client.name}
            <ClientStatusMenu clientId={client.id} name={client.name} status={client.status} canEdit={manager && !client.archived_at} />
            {client.archived_at ? <Pill>Archived</Pill> : null}
          </span>
        }
        description={subtitle || undefined}
        actions={
          <>
            {showWork && group !== "starting" && !oneOff && nearby.length > 1 ? (
              <span className="[&>nav]:mb-0">
                <LinkTabs
                  active={month}
                  items={nearby.map((value) => ({
                    key: value,
                    label: name(value),
                    href: value === current ? `/clients/${client.slug}` : `/clients/${client.slug}?m=${value}`,
                  }))}
                />
              </span>
            ) : null}
            {showWork && group !== "starting" && shownCycles.length ? (
              <Link href={reportHref} className={buttonClass(group === "wrapUp" ? "secondary" : "primary")}>
                Client report
              </Link>
            ) : null}
            {manager && showWork && (group === "wrapUp" || (group === "running" && oneOff)) ? (
              <WrapUpDialog clientId={client.id} name={client.name} left={left} main={group === "wrapUp"} />
            ) : null}
          </>
        }
      />

      {client.archived_at ? (
        <div className="mb-5">
          <Notice>This client is archived: it&apos;s hidden from the list, and its past projects stay here for reports.</Notice>
        </div>
      ) : null}
      <ClientsLoadNotice show={incomplete(engagements, people, templates, cycles, lines, deliverables) || !finished.ok} />

      {group === "paused" ? (
        <Card className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <p className="text-[14.5px] font-medium">
                {pause.until
                  ? pause.due
                    ? `Paused, and was due back on ${formatDay(pause.until, today)}`
                    : `Paused until ${formatDay(pause.until, today)}`
                  : "Paused, with no date to be back yet"}
              </p>
              {manager && client.status_note ? <p className="mt-0.5 text-[13px] text-[var(--i-ink-2)]">{client.status_note}</p> : null}
            </div>
            {manager ? (
              <div className="flex items-center gap-1.5">
                <PauseDialog
                  clientId={client.id}
                  name={client.name}
                  until={client.paused_until}
                  note={client.status_note}
                  paused
                  trigger={
                    <button type="button" className={buttonClass("ghost", "sm")}>
                      {client.status_note || client.paused_until ? "Edit" : "Add a note"}
                    </button>
                  }
                />
                <ResumeButton clientId={client.id} name={client.name} />
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      {workCard || tickList || withThem.length ? (
        <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            {workCard}
            {tickList && (withThem.length || !workCard) ? waitingCard : null}
          </div>
          <div className="min-w-0 space-y-4">
            {tickList ?? (group === "starting" && shownCycles.length && !withThem.length ? planCard : waitingCard)}
          </div>
        </div>
      ) : null}

      <FactsStrip
        facts={[
          {
            label: firstMonth ? `Since ${monthLabel(firstMonth)}` : "So far",
            value: `${plural(live.length, "piece")} live${reach ? `, ${counts.format(reach)} views` : ""}`,
          },
          {
            label: "Contact",
            value: client.contact_email ? (
              <a href={`mailto:${client.contact_email}`} className="underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:decoration-[var(--i-ink)]">
                {client.contact_name || client.contact_email}
              </a>
            ) : (
              client.contact_name || <span className="text-[var(--i-faint)]">Not added yet</span>
            ),
          },
          {
            label: "With us since",
            value: client.started_on ? formatDay(client.started_on, today) : <span className="text-[var(--i-faint)]">Not added yet</span>,
          },
          {
            label: "Links",
            value: links.length ? (
              <a href="#links" className="underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:decoration-[var(--i-ink)]">
                {plural(links.length, "saved link")}
              </a>
            ) : (
              <span className="text-[var(--i-faint)]">None yet</span>
            ),
          },
        ]}
      />

      <div className="space-y-3">
        <Fold title="All months" note={allCycles.length ? String(allCycles.length) : undefined} open={foldOpen} id="months">
          {manager ? (
            <div className="-mt-1 mb-3 flex flex-wrap items-center justify-end gap-2">
              {nextMissing.map((item) => (
                <CycleStartButton
                  key={item.id}
                  engagementId={item.id}
                  month={next}
                  label={`Set up ${nextMissing.length > 1 ? `${projectName(item, client.name, types)} · ` : ""}${name(next)}`}
                  small
                />
              ))}
              {engagementRows.length ? newProject : null}
            </div>
          ) : null}
          {allCycles.length ? (
            <div className="-mx-5 -mb-4">
          <ProjectList
              slug={client.slug}
              company={client.name}
              engagements={engagementRows}
              cycles={allCycles}
              lines={lineRows}
              deliverables={pieces}
              types={types}
              several={engagementRows.length > 1}
              today={today}
            />
          </div>
          ) : engagementRows.length ? (
            <EmptyState icon={<Briefcase size={20} />} title="No months yet">
              {manager
                ? `Start a month and it becomes a project here, like ${projectName(engagementRows[0], client.name, types)} · ${monthLabel(current)}.`
                : "A client manager starts the first month."}
              {manager ? (
                <span className="mt-4 flex flex-wrap justify-center gap-2">
                  {engagementRows
                    .filter((item) => item.status !== "ended")
                    .map((item) => (
                      <CycleStartButton
                        key={item.id}
                        engagementId={item.id}
                        month={current}
                        label={`Start ${projectName(item, client.name, types)} · ${monthLabel(current, true)}`}
                      />
                    ))}
                </span>
              ) : null}
            </EmptyState>
          ) : (
            <EmptyState icon={<Briefcase size={20} />} title="No projects yet" action={newProject}>
              {manager
                ? "A project is a line of work for this company, like DevRel or Blogs. Each month of it gets its own page: the plan, every piece and its links, and the report."
                : "A client manager adds this company's projects."}
            </EmptyState>
          )}
        </Fold>
        {primary && devrelWork && !devrelMissing ? (
          <>
            <Fold title="Key numbers and milestones" note={countNote(milestoneRows.length, "milestone")} id="milestones">
              <div className="max-w-3xl space-y-4">
                <KeyNumbers engagementId={primary.id} milestones={milestoneRows} />
                <Milestones engagementId={primary.id} milestones={milestoneRows.filter((item) => !isTarget(item.metric))} viewer={{ email: staff.email, manager }} />
              </div>
            </Fold>
            <Fold title="Partners" note={countNote(partnerRows.length, "partner")} id="partners">
              <Partners engagementId={primary.id} partners={partnerRows} viewer={{ email: staff.email, manager }} owners={owners} names={names} />
            </Fold>
          </>
        ) : null}
        <Fold title={`About ${client.name}`} note="contact, links, projects, docs" id="about">
          <div id="links" className="mb-4 flex scroll-mt-24 flex-wrap items-start justify-between gap-3 [&>div:first-child]:my-0">
            <ClientLinks clientId={client.id} links={links} canEdit={manager} />
            {manager ? (
              <span className="flex items-center gap-2">
                <ClientArchiveButton clientId={client.id} archived={Boolean(client.archived_at)} />
                <ClientDialog
                  client={client}
                  trigger={
                    <button type="button" className={buttonClass("secondary", "sm")}>
                      <PencilSimple size={13} /> Edit details
                    </button>
                  }
                />
              </span>
            ) : null}
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-4">
              {engagementRows.map((item) => (
                <EngagementDetails
                  key={item.id}
                  engagement={money ? item : { ...item, contract_url: null }}
                  types={types}
                  money={money}
                  manager={manager}
                  rhythm={templateFor(item.type, templates.ok ? templates.rows : []).rhythm ?? ""}
                  names={names}
                  action={
                    manager ? (
                      <EngagementDialog
                        engagement={money ? item : { ...item, contract_url: null }}
                        clientId={client.id}
                        workspacePath={`/clients/${client.slug}`}
                        owners={owners}
                        names={names}
                        types={types}
                        money={money}
                        trigger={
                          <button type="button" className={buttonClass("ghost", "sm")}>
                            <PencilSimple size={13} /> Edit
                          </button>
                        }
                      />
                    ) : null
                  }
                />
              ))}
              <ClientDocs clientId={client.id} links={links} canEdit={manager} />
            </div>
            <Card className="h-fit">
              <CardTitle>Company details</CardTitle>
              <div className="px-5 py-4">
                <Fields>
                  <Field label="Point of contact">
                    {client.contact_name || client.contact_email ? (
                      <span className="flex min-w-0 flex-col">
                        {client.contact_name ? <span>{client.contact_name}</span> : null}
                        {client.contact_email ? (
                          <a
                            href={`mailto:${client.contact_email}`}
                            className="truncate text-[12.5px] text-[var(--i-muted)] underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]"
                          >
                            {client.contact_email}
                          </a>
                        ) : null}
                      </span>
                    ) : null}
                  </Field>
                  <Field label="Slack channel">{client.slack_channel_id || null}</Field>
                  <Field label="Website">{client.website ? <ExternalLink href={client.website} /> : null}</Field>
                  <Field label="Start date">{client.started_on ? formatDay(client.started_on, today) : null}</Field>
                  {manager && client.notes ? (
                    <Field label="Notes" wide>
                      <NoteText value={client.notes} />
                    </Field>
                  ) : null}
                </Fields>
              </div>
            </Card>
          </div>
        </Fold>
      </div>
    </>
  );
}
