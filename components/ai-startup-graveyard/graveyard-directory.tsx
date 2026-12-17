"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowsClockwise,
  Check,
  Lightbulb,
  MagnifyingGlass,
  Shuffle,
  SlidersHorizontal,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { Accent, IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CONTROL, FilterSelect } from "@/components/paper/paper-form";
import {
  CAUSE_LABELS,
  EMPTY_GRAVEYARD_FILTERS,
  GRAVEYARD_CATEGORIES,
  GRAVEYARD_PATH,
  STATUS_LABELS,
  diedYear,
  filterStartups,
  formatDied,
  formatMoney,
  getGraveyardCategory,
  graveyardCategoryPath,
  lifespan,
  logoUrl,
  sortStartups,
  type DeadStartup,
  type GraveyardCategory,
  type GraveyardCause,
  type GraveyardFilters,
  type GraveyardSort,
  type GraveyardStatus,
} from "@/lib/ai-startup-graveyard";
import { PRINT } from "@/lib/paper";
import { GraveyardTabs } from "@/components/startup-graveyard/graveyard-shared";
import type { GraveyardTab } from "@/lib/startup-graveyard";
import { cn } from "@/lib/utils";

const CARD =
  "rounded-[6px] bg-[#fbf9f5] shadow-[0_20px_44px_-34px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.06]";
const LABEL = "text-[11px] font-medium uppercase tracking-[0.14em] text-[#141414]/50";

const SORTS: { label: string; value: GraveyardSort }[] = [
  { label: "Most recent", value: "died" },
  { label: "Most funding", value: "funding" },
  { label: "A–Z", value: "name" },
];

const STAMP: Record<GraveyardStatus, string> = {
  "shut-down": "text-[#141414] ring-[#141414]/70",
  "acqui-hired": "text-[#c2410c] ring-[#c2410c]/70",
  absorbed: "text-[#c2410c] ring-[#c2410c]/70",
  pivoted: "text-[#2f6f4f] ring-[#2f6f4f]/70",
};

type Stat = { value: string; label: string };

function Logo({ startup, size = 22 }: { startup: DeadStartup; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-inset ring-[#141414]/[0.08]"
      style={{ width: size + 14, height: size + 14 }}
    >
      {failed ? (
        <span className="text-[13px] font-semibold text-[#141414]/60">{startup.name.charAt(0)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a remote favicon, sized by us
        <img
          ref={img}
          src={logoUrl(startup.domain)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
          className="object-contain grayscale"
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}

function Stamp({ status }: { status: GraveyardStatus }) {
  return (
    <span
      className={cn(
        "inline-block -rotate-6 rounded-[4px] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] ring-2 ring-inset",
        STAMP[status],
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

/** The second-life side of a card. */
function SecondLife({ startup, compact = false }: { startup: DeadStartup; compact?: boolean }) {
  return (
    <span className="flex h-full flex-col text-left">
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: PRINT }}>
        <Lightbulb weight="fill" className="size-3.5" /> Second life
      </span>
      <span className="mt-2 block text-[17px] font-medium leading-[1.2] tracking-[-0.03em]">{startup.name}</span>
      <span className={cn("mt-3 grid gap-2.5", compact ? "text-[13px]" : "text-[13.5px]", "leading-[1.45]")}>
        <span className="block">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#141414]/45">The lesson</span>
          {startup.lesson}
        </span>
        <span className="block">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#141414]/45">What&apos;s changed</span>
          {startup.whatsChanged}
        </span>
        <span className="block rounded-[6px] bg-[#fff1e6] px-3 py-2">
          <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#c2410c]">Try it now as</span>
          {startup.tryItNow}
        </span>
      </span>
    </span>
  );
}

/** A tombstone that flips to its second-life side. */
export function Tombstone({ startup, startFlipped = false }: { startup: DeadStartup; startFlipped?: boolean }) {
  const [on, setFlipped] = useState(startFlipped);
  return (
    <button
      type="button"
      id={`grave-${startup.id}`}
      onClick={() => setFlipped((value) => !value)}
      aria-pressed={on}
      aria-label={on ? `${startup.name}: second life. Press to see the facts.` : `${startup.name}. Press to see its second life.`}
      className="group relative block h-[392px] w-full scroll-mt-32 text-left [perspective:1400px] focus-visible:outline-none"
    >
      <span
        className={cn(
          "relative block h-full w-full transition-transform duration-500 [transform-style:preserve-3d] motion-reduce:transition-none",
          on && "[transform:rotateY(180deg)]",
        )}
      >
        {/* Front: the facts */}
        <span
          aria-hidden={on}
          className={cn(
            "absolute inset-0 flex flex-col items-center rounded-b-[8px] rounded-t-[140px] bg-[#ebe5dc] px-6 pb-5 pt-9 text-center ring-1 ring-inset ring-[#141414]/[0.08] [backface-visibility:hidden] group-focus-visible:ring-2 group-focus-visible:ring-[#f97316]",
            "shadow-[inset_0_-14px_0_rgba(20,20,20,0.04),0_22px_40px_-30px_rgba(20,20,20,0.5)]",
          )}
        >
          <Logo startup={startup} />
          <span className="mt-3 block text-[11px] font-semibold uppercase tracking-[0.22em] text-[#141414]/45">
            Here lies
          </span>
          <span className="mt-1 block text-[22px] font-medium leading-[1.1] tracking-[-0.035em]">{startup.name}</span>
          <span className="mt-1 block text-[13px] tabular-nums text-[#141414]/55">{lifespan(startup)}</span>
          <span className="mt-2 block text-[13px] leading-[1.4] text-[#141414]/70">{startup.oneLiner}</span>
          <span className="mt-3"><Stamp status={startup.status} /></span>
          <span className="mt-3 line-clamp-3 text-[12.5px] leading-[1.45] text-[#141414]/65">{startup.cause}</span>
          <span className="mt-auto flex w-full items-end justify-between border-t border-dashed border-[#141414]/15 pt-3 text-[12px]">
            <span className="text-left">
              <span className="block text-[10.5px] uppercase tracking-[0.14em] text-[#141414]/45">
                {startup.fundingUsd ? "Raised" : formatDied(startup.died)}
              </span>
              <span className="font-medium tabular-nums">
                {startup.fundingUsd ? formatMoney(startup.fundingUsd) : STATUS_LABELS[startup.status]}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 font-medium" style={{ color: PRINT }}>
              <ArrowsClockwise weight="bold" className="size-3.5" /> Second life
            </span>
          </span>
        </span>
        {/* Back: the second life */}
        <span
          aria-hidden={!on}
          className="absolute inset-0 overflow-hidden rounded-b-[8px] rounded-t-[28px] bg-[#fbf9f5] p-5 ring-1 ring-inset ring-[#f97316]/30 [backface-visibility:hidden] [transform:rotateY(180deg)] group-focus-visible:ring-2 group-focus-visible:ring-[#f97316]"
        >
          <SecondLife startup={startup} compact />
        </span>
      </span>
    </button>
  );
}

/** Hero panel: one idea brought back to life, reshuffled on demand. */
function Resurrector({
  pool,
  onShow,
  start = 0,
}: {
  pool: DeadStartup[];
  onShow: (startup: DeadStartup) => void;
  start?: number;
}) {
  const [index, setIndex] = useState(start < pool.length ? start : 0);
  const startup = pool[index];
  if (!startup) return null;
  const next = () => {
    if (pool.length < 2) return;
    let pick = index;
    while (pick === index) pick = Math.floor(Math.random() * pool.length);
    setIndex(pick);
  };
  return (
    <div className={cn("relative p-6", CARD)}>
      <div className="flex items-center justify-between gap-3">
        <p className={LABEL}>Idea resurrector</p>
        <p className="text-[12px] tabular-nums text-[#141414]/45">
          {lifespan(startup)} · {STATUS_LABELS[startup.status]}
        </p>
      </div>
      <div aria-live="polite" className="mt-4 min-h-[300px]">
        <SecondLife startup={startup} />
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={next}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7]"
        >
          <Shuffle weight="bold" className="size-4" /> Resurrect another idea
        </button>
        <button
          type="button"
          onClick={() => onShow(startup)}
          className="inline-flex h-10 items-center rounded-full px-4 text-[13px] font-medium ring-1 ring-inset ring-[#141414]/15 hover:bg-white"
        >
          See its grave
        </button>
      </div>
    </div>
  );
}

export function GraveyardDirectory({
  startups,
  categoryCounts,
  pageSlugs,
  category,
  title,
  summary,
  stats,
  revivable,
  causes,
  tabCounts,
  afterHero,
  beforeGraves,
  indexOffset = 0,
  gravesIndex,
}: {
  startups: DeadStartup[];
  categoryCounts: Record<string, number>;
  pageSlugs: GraveyardCategory[];
  category?: GraveyardCategory;
  title: { lead: string; accent: string };
  summary: string;
  stats: Stat[];
  /** Ideas we think fit today, shown first and used by the resurrector. */
  revivable: DeadStartup[];
  /** Cause tag counts for the chart, largest first. */
  causes: { tag: GraveyardCause; count: number }[];
  tabCounts?: Partial<Record<GraveyardTab, number>>;
  /** Server-rendered sections between the header and the causes chart. */
  afterHero?: ReactNode;
  /** Server-rendered sections just above the list. */
  beforeGraves?: ReactNode;
  /** Added to the section numbers when afterHero adds a numbered section. */
  indexOffset?: number;
  /** Section number for the list, when beforeGraves adds a numbered section. */
  gravesIndex?: number;
}) {
  const [filters, setFilters] = useState<GraveyardFilters>(EMPTY_GRAVEYARD_FILTERS);
  const [sort, setSort] = useState<GraveyardSort>("died");
  const [showFilters, setShowFilters] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  // Read shared filters after the first render, so the server still sends the full list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loaded.current = true;
    if (!params.size) return;
    const cat = params.get("cat");
    const status = params.get("status");
    const cause = params.get("cause");
    setFilters({
      query: params.get("q") ?? "",
      category: !category && cat && getGraveyardCategory(cat) ? (cat as GraveyardCategory) : null,
      status: status && status in STATUS_LABELS ? (status as GraveyardStatus) : null,
      cause: cause && cause in CAUSE_LABELS ? (cause as GraveyardCause) : null,
      year: Number(params.get("year")) || null,
      revivable: params.get("revive") === "1",
    });
    const savedSort = params.get("sort") as GraveyardSort | null;
    if (savedSort && SORTS.some((option) => option.value === savedSort)) setSort(savedSort);
  }, [category]);

  useEffect(() => {
    if (!loaded.current) return;
    const params = new URLSearchParams();
    if (filters.query) params.set("q", filters.query);
    if (filters.category) params.set("cat", filters.category);
    if (filters.status) params.set("status", filters.status);
    if (filters.cause) params.set("cause", filters.cause);
    if (filters.year) params.set("year", String(filters.year));
    if (filters.revivable) params.set("revive", "1");
    if (sort !== "died") params.set("sort", sort);
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [filters, sort]);

  // "/" focuses search.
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

  const visible = useMemo(() => sortStartups(filterStartups(startups, filters), sort), [startups, filters, sort]);
  const set = (patch: Partial<GraveyardFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const activeCount = [
    filters.query !== "",
    filters.category !== null,
    filters.status !== null,
    filters.cause !== null,
    filters.year !== null,
    filters.revivable,
  ].filter(Boolean).length;
  const years = useMemo(
    () => [...new Set(startups.map(diedYear))].sort((a, b) => b - a).map(String),
    [startups],
  );
  const maxCause = Math.max(1, ...causes.map((cause) => cause.count));

  /** Clear the filters and bring one grave into view, flipped. */
  const showGrave = (startup: DeadStartup) => {
    setFilters(EMPTY_GRAVEYARD_FILTERS);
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
            {[{ slug: null, label: "All categories" }, ...GRAVEYARD_CATEGORIES]
              .filter((option) => option.slug === null || categoryCounts[option.slug])
              .map((option) => {
                const on = filters.category === option.slug;
                return (
                  <li key={option.slug ?? "all"}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ category: option.slug as GraveyardCategory | null })}
                      className={cn(
                        "flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px] font-medium transition-colors",
                        on ? "bg-[#141414] text-[#f4efe7]" : "hover:bg-white",
                      )}
                    >
                      {option.label}
                      <span className="tabular-nums opacity-50">
                        {option.slug ? categoryCounts[option.slug] : startups.length}
                      </span>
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
          id="grave-status"
          label="What happened"
          value={filters.status ? STATUS_LABELS[filters.status] : null}
          options={Object.values(STATUS_LABELS)}
          allLabel="Any outcome"
          onChange={(value) =>
            set({
              status:
                (Object.entries(STATUS_LABELS).find(([, label]) => label === value)?.[0] as GraveyardStatus) ?? null,
            })
          }
        />
        <FilterSelect
          id="grave-cause"
          label="Cause"
          value={filters.cause ? CAUSE_LABELS[filters.cause] : null}
          options={Object.values(CAUSE_LABELS)}
          allLabel="Any cause"
          onChange={(value) =>
            set({
              cause:
                (Object.entries(CAUSE_LABELS).find(([, label]) => label === value)?.[0] as GraveyardCause) ?? null,
            })
          }
        />
        <FilterSelect
          id="grave-year"
          label="Year"
          value={filters.year ? String(filters.year) : null}
          options={years}
          allLabel="Any year"
          onChange={(value) => set({ year: value ? Number(value) : null })}
        />
        <button
          type="button"
          aria-pressed={filters.revivable}
          onClick={() => set({ revivable: !filters.revivable })}
          className={cn(
            "flex h-11 items-center gap-2.5 rounded-[6px] px-4 text-left text-[13px] font-medium transition-colors",
            filters.revivable ? "bg-[#141414] text-[#f4efe7]" : "bg-[#f8f5ef] ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-white",
          )}
        >
          <span
            className={cn(
              "flex size-4 items-center justify-center rounded-[3px] ring-1 ring-inset",
              filters.revivable ? "bg-[#f97316] ring-[#f97316]" : "ring-[#141414]/30",
            )}
          >
            {filters.revivable ? <Check weight="bold" className="size-3 text-white" /> : null}
          </span>
          Ideas worth reviving
        </button>
      </div>
      {activeCount ? (
        <button
          type="button"
          onClick={() => setFilters(EMPTY_GRAVEYARD_FILTERS)}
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
                  <Link href={GRAVEYARD_PATH} className="underline-offset-4 hover:underline">
                    AI startup graveyard
                  </Link>
                  <span aria-hidden> / </span>
                  <span className="text-[#141414]">{getGraveyardCategory(category)?.label}</span>
                </nav>
              ) : (
                <GraveyardTabs active="ai" counts={tabCounts} />
              )}
              <h1 className="mt-7 text-[42px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[60px] md:text-[72px]">
                {title.lead} <Accent>{title.accent}</Accent>
              </h1>
              {/* Answer-first: the paragraph answer engines quote */}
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
            {revivable.length ? (
              // Opens on an idea that isn't already in the "most revivable" band below.
              <Resurrector pool={revivable} onShow={showGrave} start={category ? 0 : 6} />
            ) : null}
          </div>
        </Container>
      </PaperPageHeader>

      {afterHero}

      {causes.length ? (
        <PaperSection id="causes" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
          <Container>
            <IndexBar index={1 + indexOffset} name="Causes of death" aside={`${startups.length} startups`} />
            <ul role="list" className="mt-6 grid gap-2.5 md:grid-cols-2 md:gap-x-10">
              {causes.map((cause) => {
                const on = filters.cause === cause.tag;
                return (
                  <li key={cause.tag}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        set({ cause: on ? null : cause.tag });
                        document.getElementById("graves")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-left"
                    >
                      <span className={cn("text-[14px] font-medium", on && "underline decoration-[#f97316] decoration-2 underline-offset-4")}>
                        {CAUSE_LABELS[cause.tag]}
                      </span>
                      <span className="text-[13px] tabular-nums text-[#141414]/55">{cause.count}</span>
                      <span className="col-span-2 block h-2.5 overflow-hidden rounded-full bg-[#141414]/[0.07]">
                        <span
                          className="block h-full rounded-full transition-[width] duration-500 group-hover:opacity-80"
                          style={{
                            width: `${(cause.count / maxCause) * 100}%`,
                            background: cause.tag === "killed-by-model-provider" ? PRINT : "#141414",
                          }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Container>
        </PaperSection>
      ) : null}

      {!category && revivable.length ? (
        <PaperSection id="revivable" tone="paper" className="!pt-0 pb-14 md:pb-16">
          <Container>
            <IndexBar index={2 + indexOffset} name="Most revivable ideas" aside="Ideas that fit better today" />
            <ul role="list" className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {revivable.slice(0, 6).map((startup) => (
                <li key={startup.id} className={cn("min-w-0 p-5", CARD)}>
                  <SecondLife startup={startup} compact />
                </li>
              ))}
            </ul>
          </Container>
        </PaperSection>
      ) : null}

      {beforeGraves}

      <PaperSection id="graves" tone="paper" className="!pt-0 pb-24 md:pb-28">
        <Container>
          <div className="scroll-mt-28">
            <IndexBar
              index={gravesIndex ?? (!category && revivable.length ? 3 : 2) + indexOffset}
              name={category ? `All ${getGraveyardCategory(category)?.label.toLowerCase()}` : "Every grave"}
              aside="Tap a stone for its second life"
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
                    placeholder="Search Humane, Windsurf, app builders…"
                    aria-label="Search the graveyard"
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
                    id="grave-sort"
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

              <p aria-live="polite" className={cn("mb-4 mt-4 text-[13px] font-medium tabular-nums", MUTED)}>
                {visible.length === startups.length
                  ? `${startups.length} startups`
                  : `${visible.length} of ${startups.length} startups`}
              </p>

              {visible.length ? (
                <ul role="list" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {visible.map((startup) => (
                    <li key={startup.id} className="min-w-0">
                      <Tombstone
                        key={highlight === startup.id ? `${startup.id}-open` : startup.id}
                        startup={startup}
                        startFlipped={highlight === startup.id}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className={cn("flex flex-col items-center gap-4 px-6 py-14 text-center", CARD)}>
                  <p className="text-[20px] font-medium tracking-[-0.035em]">No startups match those filters</p>
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_GRAVEYARD_FILTERS)}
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
                        href={graveyardCategoryPath(slug)}
                        className="font-medium text-[#141414] underline decoration-[#141414]/20 underline-offset-4 hover:decoration-[#f97316]"
                      >
                        {getGraveyardCategory(slug)?.label}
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
