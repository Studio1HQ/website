import type { Metadata } from "next";
import { Plus, Rows, SquaresFour, Tray } from "@/components/internal/icons";
import {
  Card,
  EmptyState,
  Notice,
  PageHeader,
  buttonClass,
} from "@/components/internal/ui";
import { LinkTabs } from "@/components/internal/community/ui";
import { AddLeadDialog } from "@/components/internal/inbound/add-lead-dialog";
import { AgentStatus } from "@/components/internal/inbound/agent-status";
import { BoardFilters } from "@/components/internal/inbound/board-filters";
import { BoardLanes } from "@/components/internal/inbound/board-lanes";
import { BoardTable } from "@/components/internal/inbound/board-table";
import {
  filterCards,
  inBoardOrder,
  lastFailure,
  parseSource,
} from "@/lib/internal/inbound/board";
import { requireInbound } from "@/lib/internal/inbound/access";
import { agentActivity, listInboundLeads } from "@/lib/internal/inbound/data";
import { visibleColumns } from "@/lib/internal/inbound/rules";
import { one } from "@/lib/internal/community/stats";

export const metadata: Metadata = { title: "Inbound" };

/**
 * One screen from lg: the header and toolbar on top, and the board's lanes
 * (or the table) take the rest of the height, scrolling inside themselves.
 * 6rem is the dashboard card's own margins, borders and padding around the
 * page. Short windows get a floor and the page scrolls instead.
 */
const ONE_SCREEN = "lg:h-[max(32rem,calc(100dvh-6rem))]";

export default async function InboundPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, params] = await Promise.all([requireInbound(), searchParams]);
  const source = parseSource(one(params.source));
  const showLost = one(params.lost) === "1";
  const view = one(params.view) === "table" ? "table" : "board";
  const [leads, activity] = await Promise.all([
    listInboundLeads(),
    agentActivity(),
  ]);
  const now = new Date();

  const href = (next: "board" | "table") => {
    const query = new URLSearchParams();
    if (source) query.set("source", source);
    if (showLost) query.set("lost", "1");
    if (next === "table") query.set("view", "table");
    return `/inbound${query.size ? `?${query}` : ""}`;
  };

  const header = (
    <PageHeader
      eyebrow="Clients"
      title="Inbound"
      description="Companies that booked a call or wrote to us. The agent researches each one."
      actionsClassName="max-sm:w-full"
      actions={
        <AddLeadDialog
          trigger={
            <button type="button" className={buttonClass("accent")}>
              <Plus size={14} /> Add lead
            </button>
          }
        />
      }
    />
  );

  if (!leads.ok) {
    return (
      <>
        {header}
        <Notice tone="warning">{leads.message}</Notice>
      </>
    );
  }

  const all = leads.value;
  const cards = inBoardOrder(filterCards(all, source, showLost));
  const columns = visibleColumns(showLost);
  const counts = {
    all: filterCards(all, "", showLost).length,
    call: filterCards(all, "call", showLost).length,
    mail: filterCards(all, "mail", showLost).length,
    lost: filterCards(all, source, true).filter(
      (card) => card.column === "lost",
    ).length,
  };

  return (
    <div className={`flex min-w-0 flex-col ${ONE_SCREEN}`}>
      {header}
      {/* One toolbar, like Clients: the view, the filters and the count on
          the left; the agent's state at the right end (its own line on a phone). */}
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2 [&>nav]:mb-0">
        <LinkTabs
          active={view}
          items={[
            {
              key: "board",
              label: "Board",
              href: href("board"),
              icon: <SquaresFour size={14} />,
            },
            {
              key: "table",
              label: "Table",
              href: href("table"),
              icon: <Rows size={14} />,
            },
          ]}
        />
        <span
          className="mx-1 hidden h-5 w-px bg-[var(--i-line)] sm:block"
          aria-hidden
        />
        <BoardFilters
          source={source}
          showLost={showLost}
          view={view}
          counts={counts}
        />
        <span className="px-1 text-[12.5px] tabular-nums text-[var(--i-muted)]">
          {cards.length === 1 ? "1 lead" : `${cards.length} leads`}
        </span>
        <AgentStatus
          activity={activity.ok ? activity.value : null}
          failure={lastFailure(all)}
          className="w-full pt-1 sm:ml-auto sm:w-auto sm:pt-0"
        />
      </div>

      {!cards.length ? (
        <Card>
          <EmptyState
            icon={<Tray size={20} />}
            title={all.length ? "Nobody here" : "No inbound leads yet"}
          >
            {all.length
              ? "Try another source, or show the lost ones."
              : "A booking or a mail to the leads mailbox adds a lead here. You can also add one by hand."}
          </EmptyState>
        </Card>
      ) : view === "table" ? (
        <BoardTable cards={cards} now={now} />
      ) : (
        <BoardLanes
          cards={cards}
          columns={columns}
          now={now}
          className="min-h-0 flex-1"
        />
      )}
    </div>
  );
}
