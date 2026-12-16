"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CaretDown, Lightbulb, MagnifyingGlass, Shuffle, SlidersHorizontal, XCircle } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { Accent, IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CONTROL, FilterSelect } from "@/components/paper/paper-form";
import {
  CARD,
  CausesChart,
  GraveyardTabs,
  LABEL,
  SmallLogo,
  StatusStamp,
  writeQuery,
} from "@/components/startup-graveyard/graveyard-shared";
import { formatMoney } from "@/lib/ai-startup-graveyard";
import {
  CAUSE_LABELS,
  EMPTY_STARTUP_FILTERS,
  GOOGLE_GRAVEYARD_PATH,
  GRAVE_GROUPS,
  STARTUP_CATEGORIES,
  STARTUP_GRAVEYARD_PATH,
  STATUS_LABELS,
  decadeOf,
  filterGraveStartups,
  formatMonth,
  graveGroup,
  getStartupCategory,
  sortGraveStartups,
  startupCategoryPath,
  startupLifespan,
  yearOf,
  type GraveGroup,
  type GraveStartup,
  type StartupCategory,
  type StartupFilters,
  type StartupSort,
  type GraveyardTab,
} from "@/lib/startup-graveyard";
import type { GraveyardCause, GraveyardStatus } from "@/lib/ai-startup-graveyard";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const SORTS: { label: string; value: StartupSort }[] = [
  { label: "Most recent", value: "died" },
  { label: "Most funding", value: "funding" },
  { label: "A–Z", value: "name" },
];
/** Rows rendered before "Show more"; the server sends them all for search engines. */
const PAGE = 80;

type Stat = { value: string; label: string };

function SecondLife({ startup }: { startup: GraveStartup }) {
  return (
    <span className="grid gap-2 text-[13.5px] leading-[1.45]">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: PRINT }}>
        <Lightbulb weight="fill" className="size-3.5" /> Second life
      </span>
      <span className="block">
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#141414]/45">The lesson</span>
        {startup.lesson}
      </span>
      <span className="block rounded-[6px] bg-[#fff1e6] px-3 py-2">
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#c2410c]">Try it now as</span>
        {startup.tryItNow}
      </span>
    </span>
  );
}

const yearsLabel = (years: number) => (years < 1 ? "Under a year" : years === 1 ? "1 year" : `${years} years`);

function GraveRow({ startup, open }: { startup: GraveStartup; open?: boolean }) {
  return (
    <li id={`grave-${startup.id}`} className="scroll-mt-32 border-b border-[#141414]/[0.07] last:border-b-0 [content-visibility:auto] [contain-intrinsic-size:auto_76px]">
      <details open={open} className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 px-4 py-3.5 transition-colors hover:bg-white sm:px-5 [&::-webkit-details-marker]:hidden">
          <SmallLogo domain={startup.domain} name={startup.name} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-[15.5px] font-medium tracking-[-0.02em]">{startup.name}</span>
              <span className="text-[12.5px] tabular-nums text-[#141414]/50">{startupLifespan(startup)}</span>
              <StatusStamp status={startup.status} />
              {startup.google ? (
                <span className="rounded-full bg-[#141414]/[0.07] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#141414]/70">Google</span>
              ) : null}
              {startup.ai ? (
                <span className="rounded-full bg-[#fff1e6] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#c2410c]">AI</span>
              ) : null}
            </span>
            <span className="mt-0.5 block truncate text-[13px] text-[#141414]/60">{startup.oneLiner}</span>
          </span>
          <span className="flex items-center gap-3 text-right">
            <span className="hidden sm:block">
              <span className="block text-[10.5px] uppercase tracking-[0.14em] text-[#141414]/45">
                {startup.fundingUsd ? "Raised" : "Died"}
              </span>
              <span className="text-[13.5px] font-medium tabular-nums">
                {startup.fundingUsd ? formatMoney(startup.fundingUsd) : formatMonth(startup.died)}
              </span>
            </span>
            <CaretDown weight="bold" className="size-4 text-[#141414]/40 transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="grid gap-4 px-4 pb-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:px-5 sm:pl-[64px]">
          <div className="text-[13.5px] leading-[1.55] text-[#141414]/75">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#141414]/45">What happened</p>
            <p className="mt-1">{startup.cause}</p>
            <p className="mt-2 text-[12.5px] text-[#141414]/50">
              {startup.google ? "Google product" : getStartupCategory(startup.category)?.label} · {STATUS_LABELS[startup.status]}{" "}
              {formatMonth(startup.died)}
              {startup.fundingUsd ? ` · raised ${formatMoney(startup.fundingUsd)}` : ""}
            </p>
          </div>
          {startup.google ? (
            <div className="self-start rounded-[6px] bg-white p-3.5 text-[13.5px] leading-[1.5] ring-1 ring-inset ring-[#141414]/[0.08]">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#141414]/45">Replaced by</p>
              <p className="mt-1">{startup.replacedBy ?? "Nothing directly"}</p>
              <p className="mt-2 text-[12.5px] text-[#141414]/50">
                {startup.founded ? `${yearsLabel(yearOf(startup.died) - startup.founded)} from launch to shutdown. ` : ""}
                <a href={GOOGLE_GRAVEYARD_PATH} className="underline underline-offset-4">
                  More Google shutdowns
                </a>
              </p>
            </div>
          ) : (
            <SecondLife startup={startup} />
          )}
        </div>
      </details>
    </li>
  );
}

function Resurrector({ pool, onShow }: { pool: GraveStartup[]; onShow: (startup: GraveStartup) => void }) {
  const [index, setIndex] = useState(0);
  const startup = pool[index];
  if (!startup) return null;
  const next = () => {
    if (pool.length < 2) return;
    let pick = index;
    while (pick === index) pick = Math.floor(Math.random() * pool.length);
    setIndex(pick);
  };
  return (
    <div className={cn("p-6", CARD)}>
      <div className="flex items-center justify-between gap-3">
        <p className={LABEL}>Idea resurrector</p>
        <p className="text-[12px] tabular-nums text-[#141414]/45">
          {startupLifespan(startup)} · {STATUS_LABELS[startup.status]}
        </p>
      </div>
      <div aria-live="polite" className="mt-4 min-h-[250px]">
        <p className="text-[20px] font-medium tracking-[-0.03em]">{startup.name}</p>
        <p className="mb-4 mt-1 text-[13.5px] text-[#141414]/60">{startup.oneLiner}</p>
        <SecondLife startup={startup} />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={next} className="inline-flex h-10 items-center gap-2 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7]">
          <Shuffle weight="bold" className="size-4" /> Resurrect another idea
        </button>
        <button type="button" onClick={() => onShow(startup)} className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-medium ring-1 ring-inset ring-[#141414]/15 hover:bg-white">
          See its grave
        </button>
      </div>
    </div>
  );
}

export function StartupsDirectory({
  startups,
  category,
  categoryCounts,
  pageSlugs,
  title,
  summary,
  stats,
  causes,
  tabCounts,
  resurrect,
  afterHero,
  beforeGraves,
  indexOffset = 0,
  gravesIndex,
}: {
  startups: GraveStartup[];
  category?: StartupCategory;
  categoryCounts: Record<string, number>;
  pageSlugs: StartupCategory[];
  title: { lead: string; accent: string };
  summary: string;
  stats: Stat[];
  causes: { tag: GraveyardCause; count: number }[];
  tabCounts: Partial<Record<GraveyardTab, number>>;
  /** Pool for the idea resurrector, best first. */
  resurrect: GraveStartup[];
  /** Server-rendered sections between the header and the causes chart. */
  afterHero?: ReactNode;
  /** Server-rendered sections just above the list. */
  beforeGraves?: ReactNode;
  /** Added to the section numbers when afterHero adds a numbered section. */
  indexOffset?: number;
  /** Section number for the list, when beforeGraves adds a numbered section. */
  gravesIndex?: number;
}) {
  const [filters, setFilters] = useState<StartupFilters>(EMPTY_STARTUP_FILTERS);
  const [sort, setSort] = useState<StartupSort>("died");
  const [limit, setLimit] = useState(PAGE);
  const [showFilters, setShowFilters] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loaded.current = true;
    if (!params.size) return;
    const cat = params.get("cat");
    const status = params.get("status");
    const cause = params.get("cause");
    const group = params.get("group");
    setFilters({
      query: params.get("q") ?? "",
      category: !category && cat && getStartupCategory(cat) ? (cat as StartupCategory) : null,
      status: status && status in STATUS_LABELS ? (status as GraveyardStatus) : null,
      cause: cause && cause in CAUSE_LABELS ? (cause as GraveyardCause) : null,
      decade: params.get("decade"),
      group: params.get("ai") === "1" ? "ai" : group && group in GRAVE_GROUPS ? (group as GraveGroup) : null,
    });
    const savedSort = params.get("sort") as StartupSort | null;
    if (savedSort && SORTS.some((option) => option.value === savedSort)) setSort(savedSort);
  }, [category]);

  useEffect(() => {
    if (!loaded.current) return;
    const params = new URLSearchParams();
    if (filters.query) params.set("q", filters.query);
    if (filters.category) params.set("cat", filters.category);
    if (filters.status) params.set("status", filters.status);
    if (filters.cause) params.set("cause", filters.cause);
    if (filters.decade) params.set("decade", filters.decade);
    if (filters.group) params.set("group", filters.group);
    if (sort !== "died") params.set("sort", sort);
    writeQuery(params);
  }, [filters, sort]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (event.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        event.preventDefault();
        searchRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const visible = useMemo(() => sortGraveStartups(filterGraveStartups(startups, filters), sort), [startups, filters, sort]);
  const set = (patch: Partial<StartupFilters>) => {
    setLimit(PAGE);
    setFilters((current) => ({ ...current, ...patch }));
  };
  const decades = useMemo(
    () => [...new Set(startups.map((startup) => decadeOf(yearOf(startup.died))))].sort().reverse(),
    [startups],
  );
  const activeCount = [
    filters.query !== "",
    filters.category !== null,
    filters.status !== null,
    filters.cause !== null,
    filters.decade !== null,
    filters.group !== null,
  ].filter(Boolean).length;
  const noun = startups.some((startup) => startup.google) ? "entries" : "startups";
  const groupCounts = useMemo(() => {
    const counts: Record<GraveGroup, number> = { ai: 0, google: 0, other: 0 };
    for (const startup of startups) counts[graveGroup(startup)] += 1;
    return counts;
  }, [startups]);

  const showGrave = (startup: GraveStartup) => {
    setFilters(EMPTY_STARTUP_FILTERS);
    setSort("died");
    const position = sortGraveStartups(startups, "died").findIndex((item) => item.id === startup.id);
    setLimit((current) => Math.max(current, position + 1));
    setHighlight(startup.id);
    requestAnimationFrame(() =>
      document.getElementById(`grave-${startup.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };

  const filterPanel = (
    <div className="grid gap-5">
      {!category ? (
        <div>
          <p className={LABEL}>Category</p>
          <ul role="list" className="mt-2 grid gap-0.5">
            {[{ slug: null, label: "All categories" }, ...STARTUP_CATEGORIES]
              .filter((option) => option.slug === null || categoryCounts[option.slug])
              .map((option) => {
                const on = filters.category === option.slug;
                return (
                  <li key={option.slug ?? "all"}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ category: option.slug as StartupCategory | null })}
                      className={cn(
                        "flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px] font-medium transition-colors",
                        on ? "bg-[#141414] text-[#f4efe7]" : "hover:bg-white",
                      )}
                    >
                      {option.label}
                      <span className="tabular-nums opacity-50">{option.slug ? categoryCounts[option.slug] : startups.length}</span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ) : null}
      <div className="grid gap-2">
        <p className={LABEL}>Narrow it down</p>
        <FilterSelect
          id="sg-status"
          label="What happened"
          value={filters.status ? STATUS_LABELS[filters.status] : null}
          options={Object.values(STATUS_LABELS)}
          allLabel="Any outcome"
          onChange={(value) =>
            set({ status: (Object.entries(STATUS_LABELS).find(([, label]) => label === value)?.[0] as GraveyardStatus) ?? null })
          }
        />
        <FilterSelect
          id="sg-cause"
          label="Cause"
          value={filters.cause ? CAUSE_LABELS[filters.cause] : null}
          options={Object.values(CAUSE_LABELS)}
          allLabel="Any cause"
          onChange={(value) =>
            set({ cause: (Object.entries(CAUSE_LABELS).find(([, label]) => label === value)?.[0] as GraveyardCause) ?? null })
          }
        />
        <FilterSelect
          id="sg-decade"
          label="Decade"
          value={filters.decade}
          options={decades}
          allLabel="Any decade"
          onChange={(value) => set({ decade: value })}
        />
        {groupCounts.google || groupCounts.ai ? (
          <div role="group" aria-label="Show" className="grid grid-cols-2 gap-1 rounded-[6px] bg-[#f8f5ef] p-1 ring-1 ring-inset ring-[#141414]/[0.12]">
            {([null, "ai", "google", "other"] as (GraveGroup | null)[])
              .filter((group) => group === null || groupCounts[group])
              .map((group) => {
                const on = filters.group === group;
                return (
                  <button
                    key={group ?? "all"}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ group })}
                    className={cn(
                      "flex h-9 items-center justify-between gap-2 rounded-[4px] px-3 text-[12.5px] font-medium transition-colors",
                      on ? "bg-[#141414] text-[#f4efe7]" : "hover:bg-white",
                    )}
                  >
                    {group ? GRAVE_GROUPS[group] : "All"}
                    <span className="tabular-nums opacity-55">{group ? groupCounts[group] : startups.length}</span>
                  </button>
                );
              })}
          </div>
        ) : null}
      </div>
      {activeCount ? (
        <button
          type="button"
          onClick={() => setFilters(EMPTY_STARTUP_FILTERS)}
          className="justify-self-start text-[13px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
        >
          Clear {activeCount} filter{activeCount === 1 ? "" : "s"}
        </button>
      ) : null}
    </div>
  );

  return (
    <>
      <PaperPageHeader className="pb-16 pt-36 md:pb-24 md:pt-44">
        <Container>
          <div className="grid grid-cols-1 items-start gap-14 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-16">
            <div className="min-w-0">
              {category ? (
                <nav aria-label="Breadcrumb" className="text-[13px] font-medium text-[#141414]/55">
                  <Link href={STARTUP_GRAVEYARD_PATH} className="underline-offset-4 hover:underline">
                    Startup graveyard
                  </Link>
                  <span aria-hidden> / </span>
                  <span className="text-[#141414]">{getStartupCategory(category)?.label}</span>
                </nav>
              ) : (
                <GraveyardTabs active="all" counts={tabCounts} />
              )}
              <h1 className="mt-7 text-[42px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[60px] md:text-[72px]">
                {title.lead} <Accent>{title.accent}</Accent>
              </h1>
              <p className="mt-6 max-w-[600px] text-[17px] leading-[1.6] text-[#141414]/75">{summary}</p>
              <dl className="mt-9 grid max-w-[600px] grid-cols-2 gap-x-6 gap-y-5 border-t border-[#141414]/[0.12] pt-6 sm:grid-cols-4">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[12.5px] text-[#141414]/55">{stat.label}</dt>
                    <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {resurrect.length ? <Resurrector pool={resurrect} onShow={showGrave} /> : null}
          </div>
        </Container>
      </PaperPageHeader>

      {afterHero}

      {causes.length ? (
        <PaperSection id="causes" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
          <Container>
            <IndexBar index={1 + indexOffset} name="Causes of death" aside={`${startups.length} startups`} />
            <div className="mt-6">
              <CausesChart
                causes={causes}
                active={filters.cause}
                onPick={(tag) => {
                  set({ cause: tag });
                  document.getElementById("graves")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
              />
            </div>
          </Container>
        </PaperSection>
      ) : null}

      {beforeGraves}

      <PaperSection id="graves" tone="paper" className="!pt-0 pb-24 md:pb-28">
        <Container>
          <div className="scroll-mt-28">
            <IndexBar
              index={gravesIndex ?? 2 + indexOffset}
              name={category ? `All ${getStartupCategory(category)?.noun}` : "Every grave"}
              aside="Open a row for its second life"
            />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-8">
            <aside className="hidden lg:block">
              <div className="sticky top-28">{filterPanel}</div>
            </aside>
            <div className="min-w-0">
              <div className="sticky top-24 z-20 flex gap-2 rounded-[6px] bg-[#f4efe7]/90 py-2 backdrop-blur-md">
                <div className="relative min-w-0 flex-1">
                  <MagnifyingGlass className="pointer-events-none absolute left-4 top-1/2 z-[1] size-4 -translate-y-1/2 text-[#141414]/50" weight="bold" />
                  <input
                    ref={searchRef}
                    type="search"
                    value={filters.query}
                    onChange={(event) => set({ query: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") set({ query: "" });
                    }}
                    placeholder="Search a startup, idea or category…"
                    aria-label="Search the startup graveyard"
                    className={cn(CONTROL, "h-11 bg-white pl-10 pr-10 text-[14px] [&::-webkit-search-cancel-button]:hidden")}
                  />
                  {filters.query ? (
                    <button
                      type="button"
                      onClick={() => set({ query: "" })}
                      aria-label="Clear search"
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#141414]/45 hover:text-[#141414]"
                    >
                      <XCircle className="size-4" weight="fill" />
                    </button>
                  ) : null}
                </div>
                <div className="hidden w-[170px] shrink-0 sm:block">
                  <FilterSelect
                    id="sg-sort"
                    label="Sort"
                    value={sort === "died" ? null : SORTS.find((option) => option.value === sort)?.label ?? null}
                    options={SORTS.slice(1).map((option) => option.label)}
                    allLabel="Most recent"
                    onChange={(value) => setSort(SORTS.find((option) => option.label === value)?.value ?? "died")}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilters((open) => !open)}
                  aria-expanded={showFilters}
                  className="flex h-11 shrink-0 items-center gap-2 rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7] lg:hidden"
                >
                  <SlidersHorizontal weight="bold" className="size-4" />
                  Filters{activeCount ? ` · ${activeCount}` : ""}
                </button>
              </div>
              {showFilters ? <div className={cn("mt-3 p-4 lg:hidden", CARD)}>{filterPanel}</div> : null}

              <p aria-live="polite" className={cn("mb-3 mt-4 text-[13px] font-medium tabular-nums", MUTED)}>
                {visible.length === startups.length ? `${startups.length} ${noun}` : `${visible.length} of ${startups.length} ${noun}`}
              </p>

              {visible.length ? (
                <>
                  <ul role="list" className={cn("overflow-hidden", CARD)}>
                    {visible.slice(0, limit).map((startup) => (
                      <GraveRow key={startup.id} startup={startup} open={highlight === startup.id ? true : undefined} />
                    ))}
                  </ul>
                  {visible.length > limit ? (
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setLimit((current) => current + PAGE * 2)}
                        className="inline-flex h-11 items-center rounded-full bg-[#141414] px-5 text-[13.5px] font-medium text-[#f4efe7]"
                      >
                        Show more ({visible.length - limit} left)
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className={cn("flex flex-col items-center gap-4 px-6 py-14 text-center", CARD)}>
                  <p className="text-[20px] font-medium tracking-[-0.035em]">No startups match those filters</p>
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_STARTUP_FILTERS)}
                    className="text-[14px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                  >
                    Clear filters
                  </button>
                </div>
              )}

              {!category && pageSlugs.length ? (
                <p className="mt-6 text-[13.5px] leading-[1.8] text-[#141414]/60">
                  Browse by category:{" "}
                  {pageSlugs.map((slug, index) => (
                    <span key={slug}>
                      <Link
                        href={startupCategoryPath(slug)}
                        className="font-medium text-[#141414] underline decoration-[#141414]/20 underline-offset-4 hover:decoration-[#f97316]"
                      >
                        {getStartupCategory(slug)?.label}
                      </Link>
                      {index < pageSlugs.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
          </div>
        </Container>
      </PaperSection>
    </>
  );
}
