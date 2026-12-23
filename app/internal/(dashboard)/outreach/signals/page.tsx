import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { Lightning } from "@/components/internal/icons";
import {
  Card,
  EmptyState,
  ExternalLink,
  Notice,
  PageHeader,
  formatDate,
  relativeDate,
  NoteText,
} from "@/components/internal/ui";
import { LinkTabs } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { DismissSignalButton } from "@/components/internal/outreach/agent-controls";
import { OrgLogo } from "@/components/internal/outreach/org-marks";
import {
  formatDay,
  ownerName,
  relativeDay,
  todayKey,
} from "@/lib/internal/community/schema";
import { one } from "@/lib/internal/community/stats";
import {
  loadSignals,
  newSignalCount,
  SIGNALS_PAGE_ROWS,
} from "@/lib/internal/gtm/prospects";
import {
  SIGNAL_KINDS,
  httpsUrl,
  parseSignalFilters,
  signalKindLabel,
  signalsByDay,
  type SignalFilters,
} from "@/lib/internal/gtm/signals";
import { requireOutreach } from "@/lib/internal/outreach/access";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Signals" };

const PATH = "/outreach/signals";

/** The Outreach list's own views, as its tabs link to them. */
const VIEWS = [
  { key: "open", label: "All open" },
  { key: "due", label: "Follow-ups due" },
  { key: "mine", label: "Mine" },
  { key: "won", label: "Won" },
  { key: "closed", label: "Lost & not now" },
] as const;

/**
 * One screen from lg: the header, the tabs and the filters on top, and the
 * list takes the rest of the height, scrolling inside its card. 6rem is the
 * dashboard card's own margins and padding.
 */
const ONE_SCREEN = "lg:h-[max(32rem,calc(100dvh-6rem))]";

/**
 * Signals: the agent's reasons to talk to a watched company now, newest
 * day first. Everything in a signal came from outside, so the line is
 * plain text and its source is a link only when it is https.
 */
export default async function OutreachSignalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, params] = await Promise.all([requireOutreach(), searchParams]);
  const filters = parseSignalFilters({
    kind: one(params.kind),
    strength: one(params.strength),
    dismissed: one(params.dismissed),
  });
  const [list, count] = await Promise.all([
    loadSignals(filters),
    newSignalCount(),
  ]);
  const today = todayKey();

  const link = (change: Partial<SignalFilters>) => {
    const next = { ...filters, ...change };
    const query = new URLSearchParams();
    if (next.kind) query.set("kind", next.kind);
    if (next.strength) query.set("strength", next.strength);
    if (next.dismissed) query.set("dismissed", "1");
    return `${PATH}${query.size ? `?${query}` : ""}`;
  };

  const filtered = Boolean(
    filters.kind || filters.strength || filters.dismissed,
  );
  const total = list.ok ? list.value.signals.length : 0;

  return (
    <div className={cn("flex min-w-0 flex-col", ONE_SCREEN)}>
      <PageHeader
        eyebrow="Clients"
        title="Outreach"
        description="Reasons to talk to a watched company now: a funding round, a new DevRel role, a launch, GitHub stars climbing. The agent finds them; you decide."
      />
      <div className="shrink-0">
        <LinkTabs
          active="signals"
          items={[
            ...VIEWS.map((view) => ({
              key: view.key,
              label: view.label,
              href:
                view.key === "open"
                  ? "/outreach"
                  : `/outreach?view=${view.key}`,
            })),
            {
              key: "signals",
              label: "Signals",
              count: count ?? undefined,
              href: PATH,
            },
          ]}
        />
      </div>
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
        <FilterDropdown
          label="Kind"
          items={[
            {
              key: "any",
              label: "Every kind",
              href: link({ kind: "" }),
              on: !filters.kind,
            },
            ...SIGNAL_KINDS.map((kind) => ({
              key: kind,
              label: signalKindLabel(kind),
              href: link({ kind }),
              on: filters.kind === kind,
            })),
          ]}
        />
        <FilterDropdown
          label="Strength"
          items={[
            {
              key: "any",
              label: "Any strength",
              href: link({ strength: "" }),
              on: !filters.strength,
            },
            {
              key: "strong",
              label: "Strong",
              href: link({ strength: "strong" }),
              on: filters.strength === "strong",
            },
            {
              key: "normal",
              label: "Normal",
              href: link({ strength: "normal" }),
              on: filters.strength === "normal",
            },
          ]}
        />
        <FilterDropdown
          label="Show"
          items={[
            {
              key: "new",
              label: "New only",
              href: link({ dismissed: false }),
              on: !filters.dismissed,
            },
            {
              key: "all",
              label: "With dismissed",
              href: link({ dismissed: true }),
              on: filters.dismissed,
            },
          ]}
        />
        {list.ok ? (
          <span className="px-1 text-[12.5px] tabular-nums text-[var(--i-muted)]">
            {total === 1 ? "1 signal" : `${total} signals`}
            {list.value.truncated ? `, the newest ${SIGNALS_PAGE_ROWS}` : ""}
          </span>
        ) : null}
      </div>

      {!list.ok ? (
        <Notice tone="warning">{list.message}</Notice>
      ) : !total ? (
        <Card>
          <EmptyState
            icon={<Lightning size={20} />}
            title={filtered ? "Nothing here" : "No signals yet"}
          >
            {filtered
              ? "Try another kind or strength, or show the dismissed ones."
              : "Watch a prospect from its page. The daily check adds signals here: new DevRel roles, funding, launches and more."}
          </EmptyState>
        </Card>
      ) : (
        <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="internal-scroll min-h-0 flex-1 overflow-y-auto">
            {signalsByDay(list.value.signals).map(({ day, signals }) => (
              <section key={day} aria-label={formatDay(day, today)}>
                <h2 className="sticky top-0 z-[1] flex items-baseline gap-2 border-b border-[var(--i-line)] bg-[var(--i-panel)] px-5 py-2 text-[12.5px] font-medium">
                  {formatDay(day, today)}
                  <span className="font-normal text-[var(--i-muted)]">
                    {relativeDay(day, today)}
                  </span>
                  <span className="ml-auto font-normal tabular-nums text-[var(--i-faint)]">
                    {signals.length}
                  </span>
                </h2>
                <ul className="divide-y divide-[var(--i-line)]">
                  {signals.map((signal) => {
                    const company = list.value.companies.get(signal.org_id);
                    const name = company?.name ?? "A company that has gone";
                    const source = httpsUrl(signal.source_url);
                    const kind = signalKindLabel(signal.kind);
                    return (
                      <li
                        key={signal.id}
                        className={cn(
                          "flex flex-wrap items-start gap-x-3 gap-y-1.5 px-5 py-3 sm:flex-nowrap",
                          signal.dismissed_at && "opacity-60",
                        )}
                      >
                        <span className="mt-0.5 inline-flex w-[7.5rem] shrink-0 items-center gap-1.5 text-[12px] text-[var(--i-ink-2)]">
                          <Lightning
                            size={12}
                            aria-hidden
                            weight={
                              signal.strength === "strong" ? "fill" : "regular"
                            }
                            className="shrink-0 text-[var(--i-muted)]"
                          />
                          <span className="truncate">{kind}</span>
                        </span>
                        <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px]">
                            {company ? (
                              <Link
                                href={`/outreach/${signal.org_id}`}
                                className="inline-flex min-w-0 items-center gap-1.5 font-medium hover:text-[var(--i-accent-text)]"
                              >
                                <OrgLogo
                                  org={{
                                    id: signal.org_id,
                                    name,
                                    website: company.website,
                                  }}
                                  size={16}
                                />
                                <span className="truncate">{name}</span>
                              </Link>
                            ) : (
                              <span className="text-[var(--i-muted)]">
                                {name}
                              </span>
                            )}
                            {signal.strength === "strong" ? (
                              <span className="inline-flex items-center rounded-full bg-[var(--i-sunken)] px-1.5 text-[11.5px] leading-[18px] text-[var(--i-ink-2)] ring-1 ring-inset ring-[var(--i-line)]">
                                Strong
                              </span>
                            ) : null}
                          </p>
                          {/* Outside text: plain, never HTML or Markdown. */}
                          <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--i-ink-2)]">
                            <NoteText value={signal.summary} />
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--i-muted)]">
                            <span title={formatDate(signal.created_at)}>
                              {relativeDate(signal.created_at)}
                            </span>
                            {source ? (
                              <>
                                <span aria-hidden>·</span>
                                <ExternalLink
                                  href={source}
                                  className="text-[12px]"
                                >
                                  Source
                                </ExternalLink>
                              </>
                            ) : null}
                            {signal.dismissed_at ? (
                              <>
                                <span aria-hidden>·</span>
                                <span>
                                  Dismissed
                                  {signal.dismissed_by
                                    ? ` by ${ownerName(signal.dismissed_by)}`
                                    : ""}
                                </span>
                              </>
                            ) : null}
                          </p>
                        </div>
                        {signal.dismissed_at ? null : (
                          <DismissSignalButton
                            signalId={signal.id}
                            label={`Dismiss ${name}'s ${kind.toLowerCase()} signal`}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
