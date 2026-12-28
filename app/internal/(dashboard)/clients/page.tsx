import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/components/internal/link";
import { Briefcase, Plus } from "@/components/internal/icons";
import { scopeWork } from "@/lib/internal/clients/scope";
import { requireClients } from "@/lib/internal/session";
import { takesNewMonths } from "@/lib/internal/clients/cycles";
import { loadClientWork, loadCycles, loadTypeOptions, waitingOnClients } from "@/lib/internal/clients/data";
import { finishedTasks } from "@/lib/internal/clients/finished";
import {
  clientGroup,
  daysAgo,
  isOpenEngagement,
  lastWork,
  pauseState,
  toCheck,
  type ClientGroup,
} from "@/lib/internal/clients/overview";
import {
  clientPath,
  formatDay,
  labelOf,
  monthLabel,
  monthOf,
  personName,
  plural,
  shiftMonth,
  thisMonth,
  todayKey,
  type ClientAccount,
  type Engagement,
} from "@/lib/internal/clients/schema";
import { one } from "@/lib/internal/community/stats";
import { Card, CardTitle, EmptyState, Notice, PageHeader, buttonClass } from "@/components/internal/ui";
import { ClientsLoadNotice, ClientsMigrationNotice, OwnerName } from "@/components/internal/clients/ui";
import { ClientDialog } from "@/components/internal/clients/client-dialog";
import { ClientLogo } from "@/components/internal/clients/client-logo";
import { ClientsMenu } from "@/components/internal/clients/clients-menu";
import { CycleStartAllButton } from "@/components/internal/clients/cycle-controls";
import { PauseDialog, ResumeButton } from "@/components/internal/clients/pause-dialog";
import { LiveBar } from "@/components/internal/clients/client-overview";
import { Fold } from "@/components/internal/clients/project-parts";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Clients" };

/** "December 2026" → "December". */
const monthName = (month: string) => monthLabel(month).split(" ")[0];

/** One client with everything its line needs. */
type Line = {
  client: ClientAccount;
  group: ClientGroup;
  engagements: Engagement[];
  /** The one its line is about: open, else the latest. */
  main: Engagement | null;
  done: number;
  planned: number;
  check: number;
  waiting: number;
  waitingSince: string | null;
  last: string | null;
  owner: string | null;
};

/**
 * Who we work with, by what each needs: the running ones with how the month
 * is going, the ones about to start, the ones whose work has ended, the
 * paused ones and why, and past clients in a closed fold. A client opens
 * its page.
 */
export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireClients(), searchParams]);
  const manager = staff.clients === "manager";
  const current = thisMonth();
  const next = shiftMonth(current, 1);
  const today = todayKey();
  const month = monthName(current);

  const [allWork, nextCycles, types, waiting, finished] = await Promise.all([
    loadClientWork(current),
    manager ? loadCycles({ month: next }) : Promise.resolve(null),
    loadTypeOptions(),
    waitingOnClients(staff.clientScope),
    finishedTasks(),
  ]);
  // Client team members an admin gave specific clients see only those.
  const work = scopeWork(staff.clientScope, allWork);

  const denied =
    params.denied !== undefined ? (
      <div className="mb-5">
        <Notice tone="warning">You can see client work but not change that. Ask an admin for the Client manager role.</Notice>
      </div>
    ) : null;

  const addClient = manager ? (
    <ClientDialog
      trigger={
        <button type="button" className={buttonClass("secondary")}>
          <Plus size={14} /> Add client
        </button>
      }
    />
  ) : null;

  if (!work.ok) {
    return (
      <>
        <PageHeader title="Clients" />
        {denied}
        {work.missing ? <ClientsMigrationNotice message={work.message} /> : <Notice tone="error">{work.message}</Notice>}
      </>
    );
  }

  if (!work.clients.length) {
    return (
      <>
        <PageHeader title="Clients" />
        {denied}
        <ClientsLoadNotice show={work.truncated} />
        <Card>
          <EmptyState icon={<Briefcase size={20} />} title="No clients yet" action={addClient}>
            {manager
              ? "Add a company with its status and point of contact. On its page, add a project (like DevRel); each month of it gets a page for its pieces, links and report."
              : "Companies a client manager adds show up here, with their projects."}
          </EmptyState>
        </Card>
      </>
    );
  }

  const lines: Line[] = work.clients.map((client) => {
    const engagements = work.engagements.filter((item) => item.client_id === client.id);
    const ids = new Set(engagements.map((item) => item.id));
    const rows = work.rows.filter((row) => ids.has(row.engagement.id));
    const own = finished.rows.filter((task) => ids.has(task.engagement_id));
    const theirs = waiting.filter((piece) => piece.client.id === client.id);
    const main = engagements.find((item) => isOpenEngagement(item, today)) ?? engagements[0] ?? null;
    return {
      client,
      group: clientGroup(client, engagements, today),
      engagements,
      main,
      done: rows.reduce((sum, row) => sum + row.progress.done, 0),
      planned: rows.reduce((sum, row) => sum + row.progress.planned, 0),
      // Only a client manager can add them, so only they're told.
      check: manager ? toCheck(own, today).length : 0,
      waiting: theirs.length,
      waitingSince: theirs[0]?.since ?? null,
      last: lastWork(own, work.deliverables.filter((item) => ids.has(item.engagement_id))),
      owner: main?.owner ?? engagements.find((item) => item.owner)?.owner ?? null,
    };
  });
  const inGroup = (group: ClientGroup) =>
    lines.filter((line) => line.group === group).sort((a, b) => a.client.name.localeCompare(b.client.name));
  // What needs a hand first: waiting pieces and tasks to check, then the name.
  const running = inGroup("running").sort((a, b) => b.waiting - a.waiting || b.check - a.check);
  const starting = inGroup("starting").sort((a, b) => (a.main?.starts_on ?? "9").localeCompare(b.main?.starts_on ?? "9"));
  const wrapUp = inGroup("wrapUp");
  const paused = inGroup("paused");
  const talking = inGroup("talking");
  const past = inGroup("past");

  // "Starting in January" when they all start that month.
  const startMonths = new Set(starting.map((line) => (line.main?.starts_on ? monthOf(line.main.starts_on) : "")));
  const startsIn = startMonths.size === 1 && !startMonths.has("") ? ` in ${monthName([...startMonths][0])}` : "";

  const owners = [...new Set(running.flatMap((line) => line.owner?.toLowerCase() ?? []))].sort((a, b) =>
    personName(a, work.names).localeCompare(personName(b, work.names)),
  );
  const asked = one(params.by);
  const by = owners.find((email) => email.split("@")[0] === asked) ?? null;
  const shown = by ? running.filter((line) => line.owner?.toLowerCase() === by) : running;

  // The month so far, over everyone we're working for.
  const working = [...running, ...starting, ...wrapUp];
  const total = (key: "done" | "planned" | "check") => working.reduce((sum, line) => sum + line[key], 0);
  const planned = total("planned");
  const check = total("check");

  // Near the month's end: start next month's projects in one go. Only the
  // ones the button would start: not a paused, ended or archived client's,
  // and not one that ends before then.
  const startable = new Set(work.clients.filter(takesNewMonths).map((client) => client.id));
  const nextHas = new Set(nextCycles?.ok ? nextCycles.rows.map((cycle) => cycle.engagement_id) : []);
  const missingNext = nextCycles?.ok
    ? work.engagements.filter(
        (item) =>
          item.status === "active" &&
          startable.has(item.client_id) &&
          !(item.ends_on && item.ends_on < `${next}-01`) &&
          !(item.starts_on && monthOf(item.starts_on) > next) &&
          !nextHas.has(item.id),
      ).length
    : 0;
  const showStartNext = manager && missingNext > 0 && Number(today.slice(8)) >= 25;

  const summary = [
    `${running.length} running`,
    starting.length ? `${starting.length} starting${startsIn}` : "",
    wrapUp.length ? `${wrapUp.length} to wrap up` : "",
    paused.length ? `${paused.length} paused` : "",
  ]
    .filter(Boolean)
    .join(", ");

  /** "DevRel retainer", "Campaign, ends 10 January". */
  const kindOf = (line: Line, dates = true) => {
    const kinds = [
      ...new Set(
        (line.engagements.some((item) => isOpenEngagement(item, today))
          ? line.engagements.filter((item) => isOpenEngagement(item, today))
          : line.engagements.slice(0, 1)
        ).map((item) => labelOf(types, item.type)),
      ),
    ].join(" and ");
    const ends = dates && line.main?.ends_on && line.main.ends_on >= today ? `ends ${formatDay(line.main.ends_on, today)}` : "";
    return [kinds || "No project yet", ends].filter(Boolean).join(", ");
  };
  const checkText = (count: number) => (count ? `${plural(count, "finished task")} to check` : "");

  const nameCell = (line: Line, under: ReactNode) => (
    <Link href={clientPath(line.client.slug)} className="group flex min-w-0 items-center gap-3">
      <ClientLogo slug={line.client.slug} name={line.client.name} website={line.client.website} size={28} />
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-medium leading-snug group-hover:text-[var(--i-accent-text)]">{line.client.name}</span>
        <span className="block truncate text-[12.5px] leading-snug text-[var(--i-muted)]">{under}</span>
      </span>
    </Link>
  );
  const monthCell = (line: Line) => (
    <span className="block min-w-0">
      {line.planned ? (
        <LiveBar done={line.done} planned={line.planned} />
      ) : (
        <span className="block text-[13px] text-[var(--i-accent-text)]">No plan for {month}</span>
      )}
      {line.check ? <span className="mt-0.5 block text-[12.5px] text-[var(--i-muted)]">{checkText(line.check)}</span> : null}
    </span>
  );
  const waitingCell = (line: Line) =>
    line.waiting ? (
      <span className="block min-w-0">
        <span className="block text-[13px]">{plural(line.waiting, "piece")}</span>
        <span className="block text-[12.5px] text-[var(--i-muted)]">
          {line.waiting > 1 ? "oldest since" : "since"} {formatDay(line.waitingSince, today)}
        </span>
      </span>
    ) : (
      <span className="text-[13px] text-[var(--i-muted)]">Nothing</span>
    );
  const lastCell = (line: Line) => {
    if (!line.last) return <span className="text-[13px] text-[var(--i-accent-text)]">Nothing logged lately</span>;
    const ago = daysAgo(line.last, today);
    return (
      <span className="block min-w-0">
        <span className="block text-[13px]">{formatDay(line.last, today)}</span>
        <span className={cn("block text-[12.5px]", ago.quiet ? "text-[var(--i-accent-text)]" : "text-[var(--i-muted)]")}>{ago.text}</span>
      </span>
    );
  };

  /** A short list of clients in a card, each with one action. */
  const groupCard = (title: string, items: readonly Line[], under: (line: Line) => ReactNode, action: (line: Line) => ReactNode) =>
    items.length ? (
      <Card className="h-fit">
        <CardTitle>{title}</CardTitle>
        <ul className="divide-y divide-[var(--i-line)] px-5 pb-1.5">
          {items.map((line) => (
            <li key={line.client.id} className="flex items-center justify-between gap-3 py-2.5">
              {nameCell(line, under(line))}
              <span className="flex shrink-0 items-center gap-1.5">{action(line)}</span>
            </li>
          ))}
        </ul>
      </Card>
    ) : null;
  const open = (line: Line, label: string) =>
    manager ? (
      <Link href={clientPath(line.client.slug)} className={buttonClass("secondary", "sm")}>
        {label}
      </Link>
    ) : null;

  return (
    <>
      <PageHeader
        title="Clients"
        description={summary}
        actions={
          <>
            <ClientsMenu items={manager ? [{ label: "Templates", href: "/clients/templates" }] : []} />
            {addClient}
            {showStartNext ? <CycleStartAllButton month={next} label={`Set up ${monthName(next)}`} variant="accent" /> : null}
          </>
        }
      />
      {denied}
      <ClientsLoadNotice show={work.truncated || !finished.ok} />

      <Card className="mb-6">
        <dl className="grid divide-y divide-[var(--i-line)] sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0">
          <Figure value={planned ? `${total("done")} of ${planned}` : String(total("done"))} label={`${month} pieces live`} />
          {manager ? <Figure value={check} label="finished tasks not counted yet" /> : null}
          <Figure
            value={waiting.length}
            label={waiting.length ? `waiting on clients since ${formatDay(waiting[0].since, today)}` : "waiting on clients"}
          />
        </dl>
      </Card>

      {running.length ? (
        <>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-medium">Running now</h2>
            {owners.length > 1 ? (
              <FilterDropdown
                label="Run by"
                align="end"
                items={[
                  { key: "all", label: "Anyone", href: "/clients", on: !by },
                  ...owners.map((email) => ({
                    key: email,
                    label: personName(email, work.names),
                    href: `/clients?by=${encodeURIComponent(email.split("@")[0])}`,
                    on: by === email,
                    note: String(running.filter((line) => line.owner?.toLowerCase() === email).length),
                  })),
                ]}
              />
            ) : null}
          </div>
          <Card className="mb-6">
            {/* Phones and tablets: a compact block per client. */}
            <ul className="divide-y divide-[var(--i-line)] lg:hidden">
              {shown.map((line) => (
                <li key={line.client.id} className="space-y-2 px-4 py-3">
                  {nameCell(line, `${kindOf(line)}${line.owner ? ` · ${personName(line.owner, work.names)}` : ""}`)}
                  {monthCell(line)}
                  <p className="text-[12.5px] text-[var(--i-muted)]">
                    {line.waiting ? `${plural(line.waiting, "piece")} waiting on them since ${formatDay(line.waitingSince, today)}. ` : ""}
                    Last work {line.last ? daysAgo(line.last, today).text : "not logged lately"}.
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden lg:block">
              <table className="w-full table-fixed border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--i-line)] text-[12.5px] text-[var(--i-muted)] [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
                    <th scope="col" className="w-[29%]">Client</th>
                    <th scope="col" className="w-[25%]">{month}</th>
                    <th scope="col" className="w-[17%]">Waiting on them</th>
                    <th scope="col" className="w-[14%]">Last work</th>
                    <th scope="col" className="w-[15%]">Run by</th>
                  </tr>
                </thead>
                <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-3 [&>tr>td]:py-2.5 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
                  {shown.map((line) => (
                    <tr key={line.client.id} className="transition-colors hover:bg-[var(--i-hover)]">
                      <td>{nameCell(line, kindOf(line))}</td>
                      <td>{monthCell(line)}</td>
                      <td>{waitingCell(line)}</td>
                      <td>{lastCell(line)}</td>
                      <td>
                        <span className="flex text-[13px]">
                          <OwnerName email={line.owner} names={work.names} empty="Nobody yet" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}

      <div className="mb-4 grid gap-4 lg:grid-cols-2 [&:empty]:hidden lg:[&>:last-child:nth-child(odd)]:col-span-2">
        {groupCard(
          startsIn ? `Starting${startsIn}` : "Starting soon",
          starting,
          (line) =>
            [
              kindOf(line, false),
              line.main?.starts_on ? (line.main.starts_on > today ? `from ${formatDay(line.main.starts_on, today)}` : "") : "no start date",
              nextHas.has(line.main?.id ?? "") || line.planned ? "" : manager ? "no plan yet" : "",
            ]
              .filter(Boolean)
              .join(", "),
          (line) => open(line, "Get ready"),
        )}
        {groupCard(
          "To wrap up",
          wrapUp,
          (line) =>
            [line.main?.ends_on ? `Ended ${formatDay(line.main.ends_on, today)}` : "Ended", checkText(line.check)].filter(Boolean).join(", "),
          (line) => open(line, "Wrap up"),
        )}
        {groupCard(
          "Paused",
          paused,
          (line) => {
            const pause = pauseState(line.client, today);
            const back = pause.until ? (pause.due ? `Was due back ${formatDay(pause.until, today)}` : `Back on ${formatDay(pause.until, today)}`) : "No date to be back yet";
            const note = manager ? line.client.status_note?.trim() : "";
            return (
              <span className={cn(pause.due && "text-[var(--i-accent-text)]")} title={note || undefined}>
                {back}
                {note ? `. ${note}` : ""}
              </span>
            );
          },
          (line) =>
            manager ? (
              <>
                <PauseDialog
                  clientId={line.client.id}
                  name={line.client.name}
                  until={line.client.paused_until}
                  note={line.client.status_note}
                  paused
                  trigger={
                    <button type="button" className={buttonClass("ghost", "sm")}>
                      {line.client.status_note || line.client.paused_until ? "Edit" : "Add a note"}
                    </button>
                  }
                />
                <ResumeButton clientId={line.client.id} name={line.client.name} />
              </>
            ) : null,
        )}
        {groupCard(
          "Talking to",
          talking,
          (line) => line.client.contact_name || line.client.contact_email || "No point of contact yet",
          (line) => open(line, "Open"),
        )}
      </div>

      {past.length ? (
        <Fold title="Past clients" note={String(past.length)} open={one(params.archived) === "1"}>
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((line) => (
              <li key={line.client.id} className="min-w-0">
                {nameCell(
                  line,
                  [
                    kindOf(line, false),
                    line.client.archived_at ? "archived" : line.main?.ends_on && line.main.ends_on < today ? `ended ${formatDay(line.main.ends_on, today)}` : "",
                  ]
                    .filter(Boolean)
                    .join(", "),
                )}
              </li>
            ))}
          </ul>
        </Fold>
      ) : null}
    </>
  );
}

/** One number and its few words, on a line. */
function Figure({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="flex items-baseline gap-2.5 px-5 py-3.5">
      <dd className="order-1 shrink-0 text-[22px] font-medium leading-none tracking-[-0.02em] tabular-nums">{value}</dd>
      <dt className="order-2 text-[12.5px] leading-snug text-[var(--i-ink-2)]">{label}</dt>
    </div>
  );
}
