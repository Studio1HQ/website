"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, MagnifyingGlass, XCircle } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { DarkHero, HeroStats, HeroSummary, HeroTitle } from "@/components/paper/brand-bands";
import { PageWindow, Pagination, usePagedListId, usePagination } from "@/components/paper/pagination";
import { IndexBar, MUTED, PaperSection } from "@/components/paper/paper-sections";
import { CONTROL, FilterSelect } from "@/components/paper/paper-form";
import { CARD, GraveyardTabs, writeQuery } from "@/components/startup-graveyard/graveyard-shared";
import {
  EMPTY_GOOGLE_FILTERS,
  GOOGLE_TYPES,
  decadeOf,
  filterGoogleProducts,
  formatMonth,
  sortGoogleProducts,
  yearOf,
  yearsAlive,
  type GoogleFilters,
  type GoogleProduct,
  type GoogleType,
  type GraveyardTab,
} from "@/lib/startup-graveyard";
import { cn } from "@/lib/utils";

type Stat = { value: string; label: string };

function ProductStone({ product }: { product: GoogleProduct }) {
  const years = yearsAlive(product);
  return (
    <li className="min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_210px]">
      <article
        className={cn(
          "flex h-full flex-col rounded-b-[6px] rounded-t-[60px] px-5 pb-4 pt-6 text-center ring-1 ring-inset",
          product.scheduled ? "bg-[#fff7f0] ring-[#f97316]/35" : "bg-[#ebe5dc] ring-[#141414]/[0.07]",
        )}
      >
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#141414]/45">
          {product.scheduled ? `Dies ${formatMonth(product.died)}` : "Here lies"}
        </p>
        <h3 className="mt-1 text-[18px] font-medium leading-[1.15] tracking-[-0.03em]">{product.name}</h3>
        <p className="mt-1 text-[12.5px] tabular-nums text-[#141414]/55">
          {yearOf(product.launched)} – {yearOf(product.died)} · {years < 1 ? "under a year" : `${years} year${years === 1 ? "" : "s"}`}
        </p>
        <p className="mt-2 text-[13px] leading-[1.45] text-[#141414]/70">{product.oneLiner}</p>
        <p className="mt-auto flex flex-wrap items-center justify-center gap-1.5 pt-3 text-[11px] font-medium">
          <span className="rounded-full bg-white/80 px-2 py-0.5 ring-1 ring-inset ring-[#141414]/10">{GOOGLE_TYPES[product.type]}</span>
          {product.ai ? <span className="rounded-full bg-[#fff1e6] px-2 py-0.5 text-[#c2410c]">AI</span> : null}
          {product.replacedBy ? (
            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[#141414]/70 ring-1 ring-inset ring-[#141414]/10">
              → {product.replacedBy}
            </span>
          ) : null}
        </p>
      </article>
    </li>
  );
}

export function GoogleDirectory({
  products,
  summary,
  stats,
  tabCounts,
}: {
  products: GoogleProduct[];
  summary: string;
  stats: Stat[];
  tabCounts: Partial<Record<GraveyardTab, number>>;
}) {
  const [filters, setFilters] = useState<GoogleFilters>(EMPTY_GOOGLE_FILTERS);
  const loaded = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loaded.current = true;
    if (!params.size) return;
    const type = params.get("type");
    setFilters({
      query: params.get("q") ?? "",
      type: type && type in GOOGLE_TYPES ? (type as GoogleType) : null,
      decade: params.get("decade"),
      aiOnly: params.get("ai") === "1",
    });
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    const params = new URLSearchParams();
    if (filters.query) params.set("q", filters.query);
    if (filters.type) params.set("type", filters.type);
    if (filters.decade) params.set("decade", filters.decade);
    if (filters.aiOnly) params.set("ai", "1");
    writeQuery(params);
  }, [filters]);

  const visible = useMemo(() => sortGoogleProducts(filterGoogleProducts(products, filters)), [products, filters]);
  const listId = usePagedListId();
  const paging = usePagination({ total: visible.length, size: 24, resetKey: visible, scrollId: listId });
  const set = (patch: Partial<GoogleFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  };
  const decades = useMemo(
    () => [...new Set(products.map((product) => decadeOf(yearOf(product.died))))].sort().reverse(),
    [products],
  );
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of products) counts[product.type] = (counts[product.type] ?? 0) + 1;
    return counts;
  }, [products]);

  return (
    <>
      <DarkHero>
        <GraveyardTabs active="google" counts={tabCounts} />
        <HeroTitle lead="Shut down by" accent="Google" wide />
        <HeroSummary className="max-w-[680px]">{summary}</HeroSummary>
        <HeroStats stats={stats} className="max-w-[680px]" />
      </DarkHero>

      <PaperSection id="products" tone="paper" className="!pt-4 pb-24 md:!pt-6 md:pb-28">
        <Container>
          <IndexBar index={1} name="Every product" aside="Newest first" />
          <div className="sticky top-24 z-20 mt-6 flex flex-wrap gap-2 rounded-[6px] bg-[#f4efe7]/90 py-2 backdrop-blur-md">
            <div className="relative min-w-[220px] flex-1">
              <MagnifyingGlass className="pointer-events-none absolute left-4 top-1/2 z-[1] size-4 -translate-y-1/2 text-[#141414]/50" weight="bold" />
              <input
                type="search"
                value={filters.query}
                onChange={(event) => set({ query: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Escape") set({ query: "" });
                }}
                placeholder="Search Reader, Stadia, Inbox…"
                aria-label="Search products Google shut down"
                className={cn(CONTROL, "h-11 bg-white pl-10 pr-10 text-[14px] [&::-webkit-search-cancel-button]:hidden")}
              />
              {filters.query ? (
                <button type="button" onClick={() => set({ query: "" })} aria-label="Clear search" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#141414]/45 hover:text-[#141414]">
                  <XCircle className="size-4" weight="fill" />
                </button>
              ) : null}
            </div>
            <div className="w-[160px] shrink-0">
              <FilterSelect
                id="gg-type"
                label="Type"
                value={filters.type ? GOOGLE_TYPES[filters.type] : null}
                options={Object.entries(GOOGLE_TYPES).filter(([key]) => typeCounts[key]).map(([, label]) => label)}
                allLabel="Any type"
                onChange={(value) =>
                  set({ type: (Object.entries(GOOGLE_TYPES).find(([, label]) => label === value)?.[0] as GoogleType) ?? null })
                }
              />
            </div>
            <div className="w-[150px] shrink-0">
              <FilterSelect id="gg-decade" label="Decade" value={filters.decade} options={decades} allLabel="Any decade" onChange={(value) => set({ decade: value })} />
            </div>
            <button
              type="button"
              aria-pressed={filters.aiOnly}
              onClick={() => set({ aiOnly: !filters.aiOnly })}
              className={cn(
                "flex h-11 items-center gap-2.5 rounded-[6px] px-4 text-[13px] font-medium transition-colors",
                filters.aiOnly ? "bg-[#141414] text-[#f4efe7]" : "bg-[#f8f5ef] ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-white",
              )}
            >
              <span className={cn("flex size-4 items-center justify-center rounded-[3px] ring-1 ring-inset", filters.aiOnly ? "bg-[#f97316] ring-[#f97316]" : "ring-[#141414]/30")}>
                {filters.aiOnly ? <Check weight="bold" className="size-3 text-white" /> : null}
              </span>
              AI products
            </button>
          </div>

          <p aria-live="polite" className={cn("mb-4 mt-4 text-[13px] font-medium tabular-nums", MUTED)}>
            {visible.length === products.length ? `${products.length} products` : `${visible.length} of ${products.length} products`}
          </p>

          {visible.length ? (
            <>
              <PageWindow listId={listId} start={paging.start} end={paging.end} />
              <ul id={listId} role="list" className="grid scroll-mt-40 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((product) => (
                  <ProductStone key={product.id} product={product} />
                ))}
              </ul>
              <Pagination {...paging} noun="products" />
            </>
          ) : (
            <div className={cn("flex flex-col items-center gap-4 px-6 py-14 text-center", CARD)}>
              <p className="text-[20px] font-medium tracking-[-0.035em]">No products match those filters</p>
              <button type="button" onClick={() => setFilters(EMPTY_GOOGLE_FILTERS)} className="text-[14px] font-medium underline decoration-[#f97316] decoration-2 underline-offset-[5px]">
                Clear filters
              </button>
            </div>
          )}
        </Container>
      </PaperSection>
    </>
  );
}
