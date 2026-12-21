"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, MagnifyingGlass, SlidersHorizontal, XCircle } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CONTROL, FilterSelect } from "@/components/paper/paper-form";
import { CARD, LABEL, SmallLogo, writeQuery } from "@/components/startup-graveyard/graveyard-shared";
import { PageWindow, Pagination, usePagedListId, usePagination } from "@/components/paper/pagination";
import {
  AUDIENCE_LABELS,
  EMPTY_LAUNCH_FILTERS,
  LAUNCH_CATEGORIES,
  PRICING_LABELS,
  filterLaunchSites,
  getLaunchCategory,
  sortLaunchSites,
  type LaunchAudience,
  type LaunchCategory,
  type LaunchFilters,
  type LaunchPricing,
  type LaunchSite,
} from "@/lib/launch-directories";
import { withUtm } from "@/lib/startup-credits";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const PRICE_STYLE: Record<LaunchPricing, string> = {
  free: "bg-[#e8f3ec] text-[#2f6f4f]",
  freemium: "bg-[#fff1e6] text-[#c2410c]",
  paid: "bg-[#141414]/[0.07] text-[#141414]/70",
};

function SiteRow({ site }: { site: LaunchSite }) {
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-3 border-b border-[#141414]/[0.07] px-4 py-4 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-5">
      <SmallLogo domain={site.domain} name={site.name} size={20} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-[15.5px] font-medium tracking-[-0.02em]">{site.name}</span>
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", PRICE_STYLE[site.pricing])}>
            {PRICING_LABELS[site.pricing]}
          </span>
          {site.linkType === "dofollow" ? (
            <span className="rounded-full bg-[#141414]/[0.07] px-2 py-0.5 text-[11px] font-semibold text-[#141414]/70">Dofollow</span>
          ) : null}
          {site.devtoolFit ? (
            <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ background: PRINT }}>
              Good for devtools
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-[13.5px] text-[#141414]/70">{site.oneLiner}</p>
        <p className="mt-1.5 text-[12.5px] leading-[1.5] text-[#141414]/50">
          {getLaunchCategory(site.category)?.label} · {site.howItWorks}
          {site.priceText ? ` · ${site.priceText}` : ""}
        </p>
      </div>
      <a
        href={withUtm(site.submitUrl ?? site.url, "launch_directories")}
        target="_blank"
        rel="noopener"
        aria-label={`${site.submitUrl ? "Submit to" : "Visit"} ${site.name}`}
        className="col-start-2 inline-flex h-9 items-center gap-2 self-center justify-self-start rounded-full bg-[#141414] py-1 pl-4 pr-1 text-[13px] font-medium text-[#f4efe7] sm:col-start-3 sm:justify-self-end"
      >
        {site.submitUrl ? "Submit" : "Visit"}
        <span className="flex size-7 items-center justify-center rounded-full" style={{ background: PRINT }}>
          <ArrowUpRight weight="bold" className="size-3.5" />
        </span>
      </a>
    </li>
  );
}

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "flex h-11 items-center gap-2.5 rounded-[6px] px-4 text-left text-[13px] font-medium transition-colors",
        on ? "bg-[#141414] text-[#f4efe7]" : "bg-[#f8f5ef] ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-white",
      )}
    >
      <span className={cn("flex size-4 items-center justify-center rounded-[3px] ring-1 ring-inset", on ? "bg-[#f97316] ring-[#f97316]" : "ring-[#141414]/30")}>
        {on ? <Check weight="bold" className="size-3 text-white" /> : null}
      </span>
      {children}
    </button>
  );
}

export function LaunchDirectory({
  sites,
  index,
  category,
  categoryCounts,
}: {
  sites: LaunchSite[];
  index: number;
  category?: LaunchCategory;
  categoryCounts: Record<string, number>;
}) {
  const [filters, setFilters] = useState<LaunchFilters>({ ...EMPTY_LAUNCH_FILTERS, category: category ?? null });
  const [sort, setSort] = useState<"category" | "name">("category");
  const [showFilters, setShowFilters] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loaded.current = true;
    if (!params.size) return;
    const cat = params.get("cat");
    const pricing = params.get("price");
    const audience = params.get("for");
    setFilters({
      query: params.get("q") ?? "",
      category: category ?? (cat && getLaunchCategory(cat) ? (cat as LaunchCategory) : null),
      pricing: pricing && pricing in PRICING_LABELS ? (pricing as LaunchPricing) : null,
      audience: audience && audience in AUDIENCE_LABELS ? (audience as LaunchAudience) : null,
      devtoolOnly: params.get("devtools") === "1",
      dofollowOnly: params.get("dofollow") === "1",
    });
    if (params.get("sort") === "name") setSort("name");
  }, [category]);

  useEffect(() => {
    if (!loaded.current) return;
    const params = new URLSearchParams();
    if (filters.query) params.set("q", filters.query);
    if (filters.category && !category) params.set("cat", filters.category);
    if (filters.pricing) params.set("price", filters.pricing);
    if (filters.audience) params.set("for", filters.audience);
    if (filters.devtoolOnly) params.set("devtools", "1");
    if (filters.dofollowOnly) params.set("dofollow", "1");
    if (sort === "name") params.set("sort", "name");
    writeQuery(params);
  }, [filters, sort, category]);

  const visible = useMemo(() => sortLaunchSites(filterLaunchSites(sites, filters), sort), [sites, filters, sort]);
  const listId = usePagedListId();
  const paging = usePagination({ total: visible.length, size: 25, resetKey: visible, scrollId: listId });
  const set = (patch: Partial<LaunchFilters>) => setFilters((current) => ({ ...current, ...patch }));
  const active =
    [filters.query, filters.pricing, filters.audience, filters.devtoolOnly, filters.dofollowOnly].filter(Boolean).length +
    (filters.category && !category ? 1 : 0);

  return (
    <PaperSection id="directory" tone="paper" className="!pt-4 pb-24 md:!pt-6 md:pb-28">
      <Container>
        <IndexBar index={index} name={category ? `All ${getLaunchCategory(category)?.noun}` : "Every place to launch"} aside={`${sites.length} checked`} />

        {!category ? (
          <div className="mt-6 flex flex-wrap gap-1.5">
            {[{ slug: null, label: "All" }, ...LAUNCH_CATEGORIES]
              .filter((option) => option.slug === null || categoryCounts[option.slug])
              .map((option) => {
                const on = filters.category === option.slug;
                return (
                  <button
                    key={option.slug ?? "all"}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ category: option.slug as LaunchCategory | null })}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                      on ? "bg-[#141414] text-[#f4efe7]" : "bg-white/70 ring-1 ring-inset ring-[#141414]/10 hover:bg-white",
                    )}
                  >
                    {option.label}
                    <span className="tabular-nums opacity-55">{option.slug ? categoryCounts[option.slug] : sites.length}</span>
                  </button>
                );
              })}
          </div>
        ) : null}

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
          <aside className={cn("content-start gap-2 lg:sticky lg:top-28 lg:grid lg:self-start", showFilters ? "grid" : "hidden")}>
            <p className={LABEL}>Narrow it down</p>
            <FilterSelect
              id="ld-price"
              label="Price"
              value={filters.pricing ? PRICING_LABELS[filters.pricing] : null}
              options={Object.values(PRICING_LABELS)}
              allLabel="Any price"
              onChange={(value) =>
                set({ pricing: (Object.entries(PRICING_LABELS).find(([, label]) => label === value)?.[0] as LaunchPricing) ?? null })
              }
            />
            <FilterSelect
              id="ld-audience"
              label="Audience"
              value={filters.audience ? AUDIENCE_LABELS[filters.audience] : null}
              options={Object.values(AUDIENCE_LABELS)}
              allLabel="Any audience"
              onChange={(value) =>
                set({ audience: (Object.entries(AUDIENCE_LABELS).find(([, label]) => label === value)?.[0] as LaunchAudience) ?? null })
              }
            />
            <FilterSelect
              id="ld-sort"
              label="Sort"
              value={sort === "name" ? "A–Z" : null}
              options={["A–Z"]}
              allLabel="By category"
              onChange={(value) => setSort(value ? "name" : "category")}
            />
            <Toggle on={filters.devtoolOnly} onClick={() => set({ devtoolOnly: !filters.devtoolOnly })}>
              Good for devtools
            </Toggle>
            <Toggle on={filters.dofollowOnly} onClick={() => set({ dofollowOnly: !filters.dofollowOnly })}>
              Dofollow link stated
            </Toggle>
            {active ? (
              <button
                type="button"
                onClick={() => setFilters({ ...EMPTY_LAUNCH_FILTERS, category: category ?? null })}
                className="mt-1 justify-self-start text-[13px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
              >
                Clear {active} filter{active === 1 ? "" : "s"}
              </button>
            ) : null}
          </aside>

          <div className="min-w-0">
            <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <MagnifyingGlass className="pointer-events-none absolute left-4 top-1/2 z-[1] size-4 -translate-y-1/2 text-[#141414]/50" weight="bold" />
              <input
                type="search"
                value={filters.query}
                onChange={(event) => set({ query: event.target.value })}
                placeholder="Search Product Hunt, Reddit, MCP…"
                aria-label="Search launch sites and directories"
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
              <button
                type="button"
                onClick={() => setShowFilters((open) => !open)}
                aria-expanded={showFilters}
                className="flex h-11 shrink-0 items-center gap-2 rounded-[6px] bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7] lg:hidden"
              >
                <SlidersHorizontal weight="bold" className="size-4" />
                Filters{active ? ` · ${active}` : ""}
              </button>
            </div>
            <p aria-live="polite" className={cn("mb-3 mt-4 text-[13px] font-medium tabular-nums", MUTED)}>
              {visible.length === sites.length ? `${sites.length} places` : `${visible.length} of ${sites.length} places`}
            </p>
            {visible.length ? (
              <>
                <PageWindow listId={listId} start={paging.start} end={paging.end} />
                <ul id={listId} role="list" className={cn("scroll-mt-40 overflow-hidden", CARD)}>
                  {visible.map((site) => (
                    <SiteRow key={site.id} site={site} />
                  ))}
                </ul>
                <Pagination {...paging} noun="places" />
              </>
            ) : (
              <p className={cn("p-8 text-center text-[15px]", CARD, MUTED)}>Nothing matches those filters.</p>
            )}
          </div>
        </div>
      </Container>
    </PaperSection>
  );
}
