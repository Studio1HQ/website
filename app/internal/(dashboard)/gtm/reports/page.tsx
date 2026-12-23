import type { Metadata } from "next";
import Link from "@/components/internal/link";
import type { ReactNode } from "react";
import { Pill, Stat } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { StatsStages } from "@/components/internal/inbound/stats-stages";
import { Card, CardTitle, Notice, PageHeader } from "@/components/internal/ui";
import { formatDay, todayKey } from "@/lib/internal/community/schema";
import type { GtmLoad } from "@/lib/internal/gtm/drafts";
import { pickReportMonth, reportMonths } from "@/lib/internal/gtm/reports";
import { loadGtmReport } from "@/lib/internal/gtm/reports-data";
import { spanLabel } from "@/lib/internal/inbound/stats-math";
import { usdLabel } from "@/lib/internal/inbound/wording";
import { requireOwner } from "@/lib/internal/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "GTM reports" };

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

function money(usd: number | null, partial = false) {
  if (usd === null) return "None yet";
  return `${partial ? "at least " : ""}${usdLabel(usd)}`;
}

/** A card whose body scrolls inside it. */
function Panel({
  title,
  note,
  children,
  className,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden", className)}
    >
      <CardTitle>{title}</CardTitle>
      {note ? (
        <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
          {note}
        </p>
      ) : null}
      <div className="internal-scroll-fade min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-2 max-xl:max-h-[24rem]">
        {children}
      </div>
    </Card>
  );
}

function Problem({ load }: { load: { missing: boolean; message: string } }) {
  return (
    <Notice tone={load.missing ? "warning" : "error"}>{load.message}</Notice>
  );
}

/** One figure on its own line: a label and its number. */
function Figure({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-[var(--i-line)] py-2 text-[13px] last:border-0">
      <span className="text-[var(--i-ink-2)]">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

function Count<T>({
  load,
  render,
}: {
  load: GtmLoad<T>;
  render: (value: T) => ReactNode;
}) {
  return load.ok ? (
    <>{render(load.value)}</>
  ) : (
    <span className="text-[var(--i-faint)]">
      {load.missing ? "Not set up" : "Not loaded"}
    </span>
  );
}

/**
 * GTM for one month (IST), for the founders: new leads and how they came,
 * how far the month's leads got, the time to a first brief, what closed
 * and why, the agent's spend, and the prospects' numbers. On one screen
 * from xl; each list scrolls inside its card. No deal values: Inbound never
 * reads them, so there is nothing here to show.
 */
export default async function GtmReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireOwner(), searchParams]);
  const today = todayKey();
  const asked = Array.isArray(params.month) ? params.month[0] : params.month;
  const month = pickReportMonth(asked, today);
  const months = reportMonths(today);
  const report = await loadGtmReport(staff, month);
  if (!report) return null;
  const { leads, spend, prospects } = report;
  const label = months.find((item) => item.key === month)?.label ?? month;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Leads and prospects for one month: what came in, how far it got, what closed and why, and what the agent spent."
        actions={
          <FilterDropdown
            label="Month"
            always
            align="end"
            items={months.map((item, index) => ({
              key: item.key,
              label: item.label,
              href:
                index === 0 ? "/gtm/reports" : `/gtm/reports?month=${item.key}`,
              on: item.key === month,
            }))}
          />
        }
      />
      <div className="flex min-w-0 flex-col gap-4 xl:h-[clamp(30rem,calc(100dvh-13rem),54rem)]">
        <div className="grid shrink-0 grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Stat
            label="New leads"
            value={leads.ok ? leads.value.bySource.total : "Not loaded"}
            note={
              leads.ok
                ? `${leads.value.bySource.call} by call, ${leads.value.bySource.mail} by mail`
                : "Not loaded"
            }
          />
          <Stat
            label="Proposals out"
            value={leads.ok ? leads.value.proposals : "Not loaded"}
            note={`In ${label}`}
          />
          <Stat
            label="Won"
            value={
              leads.ok
                ? leads.value.closed.filter((lead) => lead.outcome === "won")
                    .length
                : "Not loaded"
            }
            note={
              leads.ok
                ? `${leads.value.closed.filter((lead) => lead.outcome === "lost").length} lost`
                : "Not loaded"
            }
          />
          <Stat
            label="Time to a first brief"
            value={
              leads.ok && leads.value.research.medianMs !== null
                ? spanLabel(leads.value.research.medianMs)
                : "None yet"
            }
            note={
              leads.ok && leads.value.research.timed
                ? `Typical time, over ${plural(leads.value.research.timed, "lead")}`
                : "No new lead has a finished brief"
            }
          />
          <Stat
            label="Agent spend"
            value={spend ? money(spend.totalUsd, spend.partial) : "Not loaded"}
            note={
              spend && spend.perLeadUsd !== null
                ? `About ${usdLabel(spend.perLeadUsd)} a lead, over ${plural(spend.leadsWithSpend, "lead")}`
                : "Known cost at list prices"
            }
          />
        </div>

        <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:grid-rows-[minmax(0,1fr)]">
          <Panel
            title="How far they got"
            note={`The ${leads.ok ? plural(leads.value.bySource.total, "lead") : "leads"} that came in this month, by the stage saved on each.`}
          >
            {leads.ok ? (
              <StatsStages stages={leads.value.stages} />
            ) : (
              <Problem load={leads} />
            )}
          </Panel>

          <Panel
            title="Why it closed"
            note="Won and lost this month, in the agent's words from the thread."
          >
            {!leads.ok ? (
              <Problem load={leads} />
            ) : !leads.value.closed.length ? (
              <p className="text-[13px] text-[var(--i-muted)]">
                Nothing was won or lost this month.
              </p>
            ) : (
              <ul className="space-y-4">
                {leads.value.closed.map((lead) => (
                  <li key={lead.id} className="min-w-0">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <Link
                        href={`/inbound/${lead.id}`}
                        className="min-w-0 truncate text-[13.5px] font-medium hover:text-[var(--i-accent-text)]"
                      >
                        {lead.name}
                      </Link>
                      <Pill tone={lead.outcome === "won" ? "emerald" : "rose"}>
                        {lead.outcome === "won" ? "Won" : "Lost"}
                      </Pill>
                    </div>
                    {lead.closedOn ? (
                      <p className="text-[12px] text-[var(--i-muted)]">
                        {formatDay(lead.closedOn, today)}
                      </p>
                    ) : null}
                    {lead.why.length ? (
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-[var(--i-ink-2)] marker:text-[var(--i-faint)]">
                        {lead.why.map((line, index) => (
                          <li
                            key={index}
                            className="whitespace-pre-wrap break-words"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-[12.5px] text-[var(--i-faint)]">
                        The agent wrote no reason.
                      </p>
                    )}
                    {lead.reason ? (
                      <p className="mt-1 whitespace-pre-wrap break-words text-[12.5px] text-[var(--i-muted)]">
                        Reason given: {lead.reason}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="Agent spend"
            note="Known cost at list prices. Only the founders see this."
          >
            {!spend ? (
              <Notice tone="error">
                Couldn&apos;t read the spend just now. Reload in a minute.
              </Notice>
            ) : (
              <>
                <Figure
                  label="In all"
                  value={money(spend.totalUsd, spend.partial)}
                />
                <Figure
                  label="On leads"
                  value={money(spend.leadsUsd, spend.partial)}
                />
                <Figure
                  label="On prospects"
                  value={money(spend.prospectsUsd, spend.partial)}
                />
                <Figure
                  label="A lead, on average"
                  value={
                    spend.perLeadUsd === null
                      ? "None yet"
                      : usdLabel(spend.perLeadUsd)
                  }
                />
                {spend.top.length ? (
                  <>
                    <h3 className="mt-4 text-[12px] text-[var(--i-muted)]">
                      The leads that cost the most
                    </h3>
                    <ul className="mt-1">
                      {spend.top.map((lead) => (
                        <li
                          key={lead.id}
                          className="flex items-baseline justify-between gap-3 py-1 text-[13px]"
                        >
                          <Link
                            href={`/inbound/${lead.id}`}
                            className="min-w-0 truncate hover:text-[var(--i-accent-text)]"
                          >
                            {lead.name}
                          </Link>
                          <span className="shrink-0 tabular-nums">
                            {usdLabel(lead.usd)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </>
            )}
          </Panel>

          <Panel
            title="Prospects"
            note="Companies we go after: the watch list and what the agent made for them."
          >
            <Figure
              label="On the watch list now"
              value={
                <Count load={prospects.watched} render={(value) => value} />
              }
            />
            <Figure
              label="Prospect kits made"
              value={<Count load={prospects.kits} render={(value) => value} />}
            />
            <Figure
              label="Drafts approved"
              value={
                <Count
                  load={prospects.drafts}
                  render={(value) => value.approved}
                />
              }
            />
            <Figure
              label="Drafts dropped"
              value={
                <Count
                  load={prospects.drafts}
                  render={(value) => value.dropped}
                />
              }
            />
            <h3 className="mt-4 text-[12px] text-[var(--i-muted)]">
              Signals found
            </h3>
            {prospects.signals.ok ? (
              <div className="mt-1">
                {prospects.signals.value.map((row) => (
                  <Figure key={row.kind} label={row.label} value={row.count} />
                ))}
              </div>
            ) : (
              <div className="mt-2">
                <Problem load={prospects.signals} />
              </div>
            )}
            {[prospects.watched, prospects.kits, prospects.drafts].some(
              (load) => !load.ok && load.missing,
            ) && prospects.signals.ok ? (
              <div className="mt-3">
                <Notice tone="warning">
                  Some of these need the GTM tables first: run
                  supabase/migrations/20261201100000_agent_gtm.sql in the
                  Supabase SQL editor, then reload.
                </Notice>
              </div>
            ) : null}
          </Panel>
        </div>
      </div>
    </>
  );
}
