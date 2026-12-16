"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Brain,
  CaretDown,
  ChartLineUp,
  Check,
  Cloud,
  Cpu,
  Database,
  EnvelopeSimple,
  Globe,
  MagnifyingGlass,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Ticket,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import {
  Accent,
  IndexBar,
  MUTED,
  PaperSection,
} from "@/components/paper/paper-sections";
import { CONTROL, FilterSelect } from "@/components/paper/paper-form";
import {
  AUDIENCE_LABELS,
  CREDIT_CATEGORIES,
  CREDITS_PATH,
  EMPTY_FILTERS,
  categoryPath,
  filterPrograms,
  formatCreditDate,
  formatUsd,
  getCreditCategory,
  logoUrl,
  sortPrograms,
  listUseCases,
  withUtm,
  type CreditAudience,
  type CreditCategory,
  type CreditFilters,
  type CreditProgram,
  type CreditSort,
  type SeasonalOffer,
} from "@/lib/startup-credits";
import { GRAIN, INK, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const CARD =
  "rounded-[6px] bg-[#fbf9f5] shadow-[0_20px_44px_-34px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.06]";
const CHIP =
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset";
const LABEL =
  "text-[11px] font-medium uppercase tracking-[0.14em] text-[#141414]/50";

const MIN_VALUES = [
  { label: "$1K+", value: 1_000 },
  { label: "$10K+", value: 10_000 },
  { label: "$100K+", value: 100_000 },
];
const UPDATED = [
  { label: "Last 7 days", value: 7 },
  { label: "Last 30 days", value: 30 },
  { label: "Last 90 days", value: 90 },
];
const SORTS: { label: string; value: CreditSort }[] = [
  { label: "Highest value", value: "value" },
  { label: "Newest updates", value: "updated" },
  { label: "A–Z", value: "name" },
];

/** "What do you need credits for?" tiles. Each sets one filter. */
const NEEDS: {
  label: string;
  icon: Icon;
  match: Partial<Pick<CreditFilters, "useCase" | "category">>;
}[] = [
  { label: "LLM APIs", icon: Brain, match: { useCase: "llm api" } },
  { label: "Cloud & hosting", icon: Cloud, match: { category: "cloud-hosting" } },
  { label: "GPUs", icon: Cpu, match: { useCase: "gpu" } },
  { label: "Web search & scraping", icon: Globe, match: { category: "web-search-scraping" } },
  { label: "Databases", icon: Database, match: { category: "database-storage" } },
  { label: "Email & messaging", icon: EnvelopeSimple, match: { category: "email-messaging" } },
  { label: "Auth & security", icon: ShieldCheck, match: { category: "auth-security" } },
  { label: "Monitoring & analytics", icon: ChartLineUp, match: { category: "observability-analytics" } },
];

function Logo({ program, size = 24 }: { program: CreditProgram; size?: number }) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A logo can fail before hydration, when onError isn't attached yet.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-white ring-1 ring-inset ring-[#141414]/[0.08]"
      style={{ width: size + 16, height: size + 16 }}
    >
      {failed ? (
        <span className="text-[14px] font-semibold" style={{ color: PRINT }}>
          {program.company.charAt(0)}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a remote favicon, sized by us
        <img
          ref={img}
          src={logoUrl(program.domain)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="object-contain"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

function ApplyLink({ program, compact }: { program: CreditProgram; compact?: boolean }) {
  return (
    <a
      href={withUtm(program.url)}
      target="_blank"
      rel="noopener"
      aria-label={`Apply for ${program.program} on ${program.domain}`}
      className={cn(
        "group/apply inline-flex shrink-0 items-center gap-2 rounded-full py-1 pr-1 font-medium text-[#f4efe7] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316]/60",
        compact ? "h-8 pl-3.5 text-[12.5px]" : "h-9 pl-4 text-[13px]",
      )}
      style={{ background: INK }}
    >
      Apply
      <span
        className={cn(
          "flex items-center justify-center rounded-full text-white transition-transform duration-300 group-hover/apply:rotate-45",
          compact ? "size-6" : "size-7",
        )}
        style={{ background: PRINT }}
      >
        <ArrowUpRight weight="bold" className="size-3.5" />
      </span>
    </a>
  );
}

const valueLabel = (program: CreditProgram) =>
  program.valueUsd ? formatUsd(program.valueUsd) : "Free";

/** The hero's printed receipt: the biggest programs, totalled. */
function Receipt({
  programs,
  total,
  updatedAt,
}: {
  programs: CreditProgram[];
  total: number;
  updatedAt: string;
}) {
  return (
    <div className="relative mx-auto w-full max-w-[400px] rotate-[1.5deg] lg:mr-0">
      <span
        aria-hidden
        className="absolute -top-4 left-1/2 z-10 h-8 w-28 -translate-x-1/2 -rotate-[4deg] bg-[#f4efe7]/80 shadow-[0_2px_6px_-2px_rgba(20,20,20,0.25)] ring-1 ring-[#141414]/[0.06]"
      />
      <div className="relative bg-white px-7 pb-6 pt-9 shadow-[0_40px_80px_-40px_rgba(20,20,20,0.5)]">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12] mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />
        <div className="relative">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">
            <span>Studio1 / Credits</span>
            <span className="tabular-nums">{formatCreditDate(updatedAt)}</span>
          </div>
          <p className={cn(LABEL, "mt-7")}>Biggest open programs</p>
          <ul role="list" className="mt-3 space-y-2.5">
            {programs.map((program) => (
              <li key={program.id} className="flex items-baseline gap-2 text-[14px]">
                <span className="min-w-0 truncate font-medium">{program.company}</span>
                <span
                  aria-hidden
                  className="min-w-6 flex-1 translate-y-[-3px] border-b-[1.5px] border-dotted border-[#141414]/25"
                />
                <span className="shrink-0 tabular-nums">{valueLabel(program)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-baseline justify-between border-t-[1.5px] border-[#141414] pt-4">
            <span className="text-[13px] font-medium uppercase tracking-[0.14em]">
              Published total
            </span>
            <span
              className="text-[34px] font-medium leading-none tracking-[-0.05em]"
              style={{ color: PRINT }}
            >
              {formatUsd(total)}
            </span>
          </div>
          <p className="mt-2 text-right text-[11.5px] text-[#141414]/50">
            The largest amount each program publishes
          </p>
        </div>
      </div>
      {/* Torn receipt edge */}
      <div
        aria-hidden
        className="h-3 w-full bg-white"
        style={{
          clipPath:
            "polygon(0 0,100% 0,100% 40%,95% 100%,90% 40%,85% 100%,80% 40%,75% 100%,70% 40%,65% 100%,60% 40%,55% 100%,50% 40%,45% 100%,40% 40%,35% 100%,30% 40%,25% 100%,20% 40%,15% 100%,10% 40%,5% 100%,0 40%)",
        }}
      />
    </div>
  );
}

/** A featured program, printed as a voucher with a perforated value stub. */
function Voucher({ program }: { program: CreditProgram }) {
  return (
    <article
      className={cn(
        "relative grid h-full min-w-0 grid-cols-[minmax(0,1fr)_96px] overflow-hidden",
        CARD,
      )}
    >
      <div className="flex min-w-0 flex-col p-5">
        <div className="flex min-w-0 items-center gap-3">
          <Logo program={program} size={22} />
          <p className="min-w-0 truncate text-[13px] font-medium">{program.company}</p>
        </div>
        <h3 className="mt-3 line-clamp-2 text-[16px] font-medium leading-snug tracking-[-0.025em]">
          {program.program}
        </h3>
        <div className="mt-auto pt-4">
          <ApplyLink program={program} compact />
        </div>
      </div>
      <div className="relative flex flex-col items-center justify-center border-l-[1.5px] border-dashed border-[#141414]/20 bg-white px-2 text-center">
        {["-top-3", "-bottom-3"].map((edge) => (
          <span
            key={edge}
            aria-hidden
            className={cn("absolute -left-3 size-6 rounded-full bg-[#f4efe7]", edge)}
          />
        ))}
        <p
          className="text-[24px] font-medium leading-none tracking-[-0.05em]"
          style={{ color: PRINT }}
        >
          {valueLabel(program)}
        </p>
        <p className="mt-1.5 text-[10px] uppercase tracking-[0.14em] text-[#141414]/50">
          {program.valueUsd ? "up to" : "credits"}
        </p>
      </div>
    </article>
  );
}

/** One program in the ledger. Its details open in place, without scrolling. */
function LedgerRow({ program }: { program: CreditProgram }) {
  const category = getCreditCategory(program.category);
  return (
    <li className="[contain-intrinsic-size:auto_88px] [content-visibility:auto]">
      <details className="group border-b border-[#141414]/[0.09] open:bg-white/60">
        <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-4 transition-colors hover:bg-white/70 sm:px-5 [&::-webkit-details-marker]:hidden">
          <Logo program={program} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-medium text-[#141414]/55">
              {program.company}
              <span className="hidden sm:inline"> · {category?.label}</span>
            </p>
            <h3 className="truncate text-[16px] font-medium tracking-[-0.025em]">
              {program.program}
            </h3>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {program.needsPartner ? (
                <span className={cn(CHIP, "text-[#141414]/70 ring-[#141414]/15")}>
                  Needs VC or accelerator
                </span>
              ) : (
                <span className={cn(CHIP, "bg-[#141414] text-[#f4efe7] ring-[#141414]")}>
                  <Check weight="bold" className="size-2.5" />
                  Apply directly
                </span>
              )}
              {program.audience
                .filter((audience) => audience !== "startup")
                .map((audience) => (
                  <span key={audience} className={cn(CHIP, "text-[#c2410c] ring-[#f97316]/35")}>
                    {AUDIENCE_LABELS[audience]}
                  </span>
                ))}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[20px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-[24px]">
              {valueLabel(program)}
            </p>
            <p className="mt-1 text-[11px] text-[#141414]/45">
              {program.valueUsd ? "up to" : "credits"}
            </p>
          </div>
          <CaretDown
            weight="bold"
            className="hidden size-4 shrink-0 text-[#141414]/40 transition-transform group-open:rotate-180 sm:block"
          />
        </summary>
        <div className="grid gap-4 px-4 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:px-5 sm:pl-[76px]">
          <dl className="grid gap-2.5 text-[14px] leading-[1.55]">
            <div>
              <dt className={LABEL}>What you get</dt>
              <dd className="mt-0.5">{program.valueText}</dd>
            </div>
            {program.eligibility ? (
              <div>
                <dt className={LABEL}>Who can apply</dt>
                <dd className={cn("mt-0.5", MUTED)}>{program.eligibility}</dd>
              </div>
            ) : null}
            {program.howToApply ? (
              <div>
                <dt className={LABEL}>How to apply</dt>
                <dd className={cn("mt-0.5", MUTED)}>{program.howToApply}</dd>
              </div>
            ) : null}
            <p className="text-[12px] tabular-nums text-[#141414]/45">
              Updated {formatCreditDate(program.updatedAt)} · {program.domain}
            </p>
          </dl>
          <ApplyLink program={program} />
        </div>
      </details>
    </li>
  );
}


/** Time-limited holiday and year-end offers, on a print-orange band. */
function SeasonalOffers({ offers }: { offers: SeasonalOffer[] }) {
  const rail = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: offers.length <= 3 });
  const update = () => {
    const el = rail.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  };
  const page = (direction: 1 | -1) => {
    const el = rail.current;
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: "smooth" });
  };
  const arrow =
    "flex size-10 items-center justify-center rounded-full bg-white text-[#141414] transition-opacity disabled:opacity-35";
  return (
    <section
      aria-labelledby="seasonal-title"
      className="relative isolate overflow-hidden py-14 text-white md:py-16"
      style={{ background: PRINT }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.16] mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-white/80">
              <Snowflake weight="bold" className="size-4" />
              Limited time · {offers.length} offers
            </p>
            <h2
              id="seasonal-title"
              className="mt-3 text-[32px] font-medium leading-[1.05] tracking-[-0.045em] md:text-[44px]"
            >
              Holiday and year-end offers
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous offers" disabled={edges.start} onClick={() => page(-1)} className={arrow}>
              <ArrowUpRight weight="bold" className="size-4 -rotate-[135deg]" />
            </button>
            <button type="button" aria-label="More offers" disabled={edges.end} onClick={() => page(1)} className={arrow}>
              <ArrowUpRight weight="bold" className="size-4 rotate-45" />
            </button>
          </div>
        </div>
        <ul
          ref={rail}
          role="list"
          onScroll={update}
          className="mt-8 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {offers.map((offer) => (
            <li
              key={offer.id}
              className="w-[85%] shrink-0 snap-start sm:w-[calc((100%-12px)/2)] lg:w-[calc((100%-24px)/3)]"
            >
              <article className="flex h-[250px] flex-col rounded-[6px] bg-white p-5 text-[#141414] shadow-[0_30px_60px_-30px_rgba(20,20,20,0.5)]">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Logo program={offer} size={22} />
                    <p className="min-w-0 truncate text-[13px] font-medium">{offer.company}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#141414] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#f4efe7]">
                    {offer.endsAt ? `Ends ${formatCreditDate(offer.endsAt)}` : "Limited time"}
                  </span>
                </div>
                <h3 className="mt-3 truncate text-[16px] font-medium tracking-[-0.025em]">
                  {offer.program}
                </h3>
                <p className={cn("mt-1.5 line-clamp-2 text-[14px] leading-[1.5]", MUTED)}>
                  {offer.valueText}
                </p>
                {offer.howToApply ? (
                  <p className="mt-1.5 line-clamp-2 text-[12.5px] text-[#141414]/55">
                    {offer.howToApply}
                  </p>
                ) : null}
                <div className="mt-auto pt-3">
                  <ApplyLink program={offer} compact />
                </div>
              </article>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}

type Stat = { label: string; value: string };

export function CreditsDirectory({
  programs,
  categoryCounts,
  pageSlugs,
  category,
  title,
  summary,
  stats,
  updatedAt,
  featured,
  receipt,
  totalUsd,
  seasonal = [],
  spotlight = [],
}: {
  programs: CreditProgram[];
  /** Program count per category across the whole directory. */
  categoryCounts: Record<string, number>;
  /** Categories that have their own page. */
  pageSlugs: CreditCategory[];
  /** Set on a category page: the list is already that category's programs. */
  category?: CreditCategory;
  title: { lead: string; accent: string };
  summary: string;
  stats: Stat[];
  updatedAt: string;
  /** Biggest self-serve programs, shown as vouchers. */
  featured: CreditProgram[];
  /** Hand-picked programs shown first, main page only. */
  spotlight?: CreditProgram[];
  /** Biggest programs, printed on the hero receipt. */
  receipt: CreditProgram[];
  totalUsd: number;
  /** Live holiday and year-end offers, already filtered by date. */
  seasonal?: SeasonalOffer[];
}) {
  const [filters, setFilters] = useState<CreditFilters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<CreditSort>("value");
  const [showFilters, setShowFilters] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // Read shared filters after the first render, so the server still sends
  // the full list to search engines. Never scrolls the page.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    loaded.current = true;
    if (!params.size) return;
    const cat = params.get("cat");
    setFilters({
      query: params.get("q") ?? "",
      category:
        !category && cat && getCreditCategory(cat) ? (cat as CreditCategory) : null,
      useCase: params.get("use"),
      audience: (params.get("for") as CreditAudience | null) ?? null,
      selfServe: params.get("direct") === "1",
      minValue: Number(params.get("min")) || 0,
      updatedWithinDays: Number(params.get("updated")) || 0,
    });
    const savedSort = params.get("sort") as CreditSort | null;
    if (savedSort && SORTS.some((option) => option.value === savedSort))
      setSort(savedSort);
    loaded.current = true;
  }, [category]);

  useEffect(() => {
    if (!loaded.current) return;
    const params = new URLSearchParams();
    if (filters.query) params.set("q", filters.query);
    if (filters.category) params.set("cat", filters.category);
    if (filters.useCase) params.set("use", filters.useCase);
    if (filters.audience) params.set("for", filters.audience);
    if (filters.selfServe) params.set("direct", "1");
    if (filters.minValue) params.set("min", String(filters.minValue));
    if (filters.updatedWithinDays)
      params.set("updated", String(filters.updatedWithinDays));
    if (sort !== "value") params.set("sort", sort);
    const query = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${query ? `?${query}` : ""}`,
    );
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

  const useCases = useMemo(() => listUseCases(programs), [programs]);
  const visible = useMemo(
    () => sortPrograms(filterPrograms(programs, filters), sort),
    [programs, filters, sort],
  );
  // The shortlist follows the filters: the biggest direct-apply programs in view.
  const spotlightShown = !category && spotlight.length > 0;
  const picks = useMemo(
    () =>
      sortPrograms(
        filterPrograms(programs, { ...filters, query: "", selfServe: true }).filter(
          (program) => program.valueUsd,
        ),
        "value",
      ).slice(0, 3),
    [programs, filters],
  );
  const pickScope = filters.category
    ? getCreditCategory(filters.category)?.label.toLowerCase()
    : filters.useCase ?? null;
  const set = (patch: Partial<CreditFilters>) =>
    setFilters((current) => ({ ...current, ...patch }));
  const activeCount = [
    filters.query !== "",
    filters.category !== null,
    filters.useCase !== null,
    filters.audience !== null,
    filters.selfServe,
    filters.minValue > 0,
    filters.updatedWithinDays > 0,
  ].filter(Boolean).length;
  const totalCount = Object.values(categoryCounts).reduce((a, b) => a + b, 0);

  const needs = NEEDS.map((need) => {
    const matched = filterPrograms(programs, { ...EMPTY_FILTERS, ...need.match });
    const top = sortPrograms(matched, "value")[0];
    return { ...need, count: matched.length, top };
    // Only the full directory gets the tiles; a category page is already one need.
  }).filter((need) => !category && need.count > 0);

  /** A tile sets its filter and brings the list's top into view. */
  const pickNeed = (match: (typeof NEEDS)[number]["match"]) => {
    setFilters({ ...EMPTY_FILTERS, ...match });
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    if (top > window.innerHeight * 0.6 || top < 0)
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const audienceOptions = Object.values(AUDIENCE_LABELS);
  const audienceFromLabel = (label: string | null) =>
    (Object.entries(AUDIENCE_LABELS).find(([, value]) => value === label)?.[0] ??
      null) as CreditAudience | null;

  const filterPanel = (
    <div className="grid gap-5">
      {!category ? (
        <div>
          <p className={LABEL}>Category</p>
          <ul role="list" className="mt-2 grid gap-0.5">
            {[{ slug: null, label: "All categories" }, ...CREDIT_CATEGORIES]
              .filter((option) => option.slug === null || categoryCounts[option.slug])
              .map((option) => {
                const on = filters.category === option.slug;
                return (
                  <li key={option.slug ?? "all"}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ category: option.slug as CreditCategory | null })}
                      className={cn(
                        "flex w-full items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left text-[13.5px] font-medium transition-colors",
                        on ? "bg-[#141414] text-[#f4efe7]" : "hover:bg-white",
                      )}
                    >
                      {option.label}
                      <span className="tabular-nums opacity-50">
                        {option.slug ? categoryCounts[option.slug] : totalCount}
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
          id="credit-use"
          label="Use case"
          value={filters.useCase}
          options={useCases}
          allLabel="Any use case"
          onChange={(value) => set({ useCase: value })}
        />
        <FilterSelect
          id="credit-for"
          label="Who it's for"
          value={filters.audience ? AUDIENCE_LABELS[filters.audience] : null}
          options={audienceOptions}
          allLabel="Anyone"
          onChange={(value) => set({ audience: audienceFromLabel(value) })}
        />
        <FilterSelect
          id="credit-min"
          label="Minimum value"
          value={MIN_VALUES.find((option) => option.value === filters.minValue)?.label ?? null}
          options={MIN_VALUES.map((option) => option.label)}
          allLabel="Any value"
          onChange={(value) =>
            set({ minValue: MIN_VALUES.find((option) => option.label === value)?.value ?? 0 })
          }
        />
        <FilterSelect
          id="credit-updated"
          label="Last updated"
          value={
            UPDATED.find((option) => option.value === filters.updatedWithinDays)?.label ?? null
          }
          options={UPDATED.map((option) => option.label)}
          allLabel="Updated any time"
          onChange={(value) =>
            set({
              updatedWithinDays: UPDATED.find((option) => option.label === value)?.value ?? 0,
            })
          }
        />
        <button
          type="button"
          aria-pressed={filters.selfServe}
          onClick={() => set({ selfServe: !filters.selfServe })}
          className={cn(
            "flex h-11 items-center gap-2.5 rounded-[6px] px-4 text-left text-[13px] font-medium transition-colors",
            filters.selfServe
              ? "bg-[#141414] text-[#f4efe7]"
              : "bg-[#f8f5ef] ring-1 ring-inset ring-[#141414]/[0.12] hover:bg-white",
          )}
        >
          <span
            className={cn(
              "flex size-4 items-center justify-center rounded-[3px] ring-1 ring-inset",
              filters.selfServe ? "bg-[#f97316] ring-[#f97316]" : "ring-[#141414]/30",
            )}
          >
            {filters.selfServe ? <Check weight="bold" className="size-3 text-white" /> : null}
          </span>
          No VC or accelerator needed
        </button>
      </div>
      {activeCount ? (
        <button
          type="button"
          onClick={() => setFilters(EMPTY_FILTERS)}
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
          <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-20">
            <div className="min-w-0">
              {category ? (
                <nav aria-label="Breadcrumb" className="text-[13px] font-medium text-[#141414]/55">
                  <Link href={CREDITS_PATH} className="underline-offset-4 hover:underline">
                    Startup credits
                  </Link>
                  <span aria-hidden> / </span>
                  <span className="text-[#141414]">{getCreditCategory(category)?.label}</span>
                </nav>
              ) : (
                <p className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-1.5 text-[13px] font-medium ring-1 ring-inset ring-[#141414]/10">
                  <Ticket weight="duotone" className="size-4" style={{ color: PRINT }} />
                  Updated {formatCreditDate(updatedAt)}
                </p>
              )}
              <h1 className="mt-7 text-[42px] font-medium leading-[1.02] tracking-[-0.055em] sm:text-[60px] md:text-[72px]">
                {title.lead} <Accent>{title.accent}</Accent>
              </h1>
              {/* Answer-first: the paragraph answer engines quote */}
              <p className="mt-6 max-w-[600px] text-[17px] leading-[1.6] text-[#141414]/75">
                {summary}
              </p>
              <dl className="mt-9 grid max-w-[600px] grid-cols-2 gap-x-6 gap-y-5 border-t border-[#141414]/[0.12] pt-6 sm:grid-cols-4">
                {stats.map((stat) => (
                  <div key={stat.label}>
                    <dt className="text-[12.5px] text-[#141414]/55">{stat.label}</dt>
                    <dd className="mt-1 text-[26px] font-medium leading-none tracking-[-0.045em]">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            {receipt.length ? (
              <Receipt programs={receipt} total={totalUsd} updatedAt={updatedAt} />
            ) : null}
          </div>
        </Container>
      </PaperPageHeader>

      {!category && seasonal.length ? <SeasonalOffers offers={seasonal} /> : null}

      {!category && spotlight.length ? (
        <PaperSection id="featured-programs" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
          <Container>
            <IndexBar index={1} name="Featured programs" aside="Picked by the Studio1 team" />
            <ul
              role="list"
              className={cn(
                "mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2",
                spotlight.length === 4 ? "xl:grid-cols-4" : "lg:grid-cols-3",
              )}
            >
              {spotlight.map((program) => (
                <li key={program.id} className="min-w-0">
                  <Voucher program={program} />
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[14px] leading-[1.6] text-[#141414]/65">
              Run a credit program for startups or developers? Email{" "}
              <a
                href="mailto:contact@studio1hq.com?subject=Feature%20our%20program%20on%20Studio1%20startup%20credits"
                className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
              >
                contact@studio1hq.com
              </a>{" "}
              to get it featured here.
            </p>
          </Container>
        </PaperSection>
      ) : null}

      {needs.length ? (
        <PaperSection id="needs" tone="paper" className="!pt-4 pb-14 md:!pt-6 md:pb-16">
          <Container>
            <IndexBar index={spotlightShown ? 2 : 1} name="What do you need credits for?" aside="Pick one to filter the list" />
            <ul role="list" className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {needs.map((need) => {
                const NeedIcon = need.icon;
                return (
                  <li key={need.label}>
                    <button
                      type="button"
                      onClick={() => pickNeed(need.match)}
                      className={cn(
                        "group flex h-full w-full flex-col items-start p-4 text-left transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-white sm:p-5",
                        CARD,
                      )}
                    >
                      <span className="flex w-full items-center justify-between">
                        <NeedIcon weight="duotone" className="size-6" style={{ color: PRINT }} />
                        <ArrowUpRight
                          weight="bold"
                          className="size-4 text-[#141414]/30 transition-transform group-hover:rotate-45 group-hover:text-[#141414]"
                        />
                      </span>
                      <span className="mt-5 text-[16px] font-medium tracking-[-0.025em]">
                        {need.label}
                      </span>
                      <span className="mt-1 text-[12.5px] text-[#141414]/55">
                        {need.count} program{need.count === 1 ? "" : "s"}
                        {need.top?.valueUsd ? ` · up to ${formatUsd(need.top.valueUsd)}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Container>
        </PaperSection>
      ) : null}

      {featured.length ? (
        <PaperSection id="featured" tone="paper" className="!pt-0 pb-14 md:pb-16">
          <Container>
            <IndexBar
              index={(spotlightShown ? 1 : 0) + (needs.length ? 1 : 0) + 1}
              name={
                pickScope
                  ? `Biggest ${pickScope} credits you can apply for directly`
                  : "Biggest credits you can apply for directly"
              }
              aside="No VC or accelerator needed"
            />
            {picks.length ? (
              <ul role="list" className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {picks.map((program) => (
                  <li key={program.id} className="min-w-0">
                    <Voucher program={program} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn("mt-6 text-[14px]", MUTED)}>
                No direct-apply programs with a published amount match these filters. The full list below still has every match.
              </p>
            )}
          </Container>
        </PaperSection>
      ) : null}

      <PaperSection id="credits" tone="paper" className="!pt-0 pb-24 md:pb-28">
        <Container>
          <div ref={listRef} className="scroll-mt-28">
            <IndexBar
              index={(spotlightShown ? 1 : 0) + (needs.length ? 1 : 0) + (featured.length ? 1 : 0) + 1}
              name={
                category
                  ? `All ${getCreditCategory(category)?.label.toLowerCase()} credits`
                  : "Every program"
              }
              aside={`${programs.length} open programs`}
            />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
            <aside className="hidden lg:block">
              <div className="sticky top-28">{filterPanel}</div>
            </aside>

            <div className="min-w-0">
              <div className="sticky top-24 z-20 flex gap-2 rounded-[6px] bg-[#f4efe7]/90 py-2 backdrop-blur-md">
                <div className="relative min-w-0 flex-1">
                  <MagnifyingGlass
                    className="pointer-events-none absolute left-4 top-1/2 z-[1] size-4 -translate-y-1/2 text-[#141414]/50"
                    weight="bold"
                  />
                  <input
                    ref={searchRef}
                    type="search"
                    value={filters.query}
                    onChange={(event) => set({ query: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") set({ query: "" });
                    }}
                    placeholder="Search Exa, OpenAI, Neon, email…"
                    aria-label="Search credit programs"
                    className={cn(
                      CONTROL,
                      "h-11 bg-white pl-10 pr-10 text-[14px] [&::-webkit-search-cancel-button]:hidden",
                    )}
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
                <div className="hidden w-[180px] shrink-0 sm:block">
                  <FilterSelect
                    id="credit-sort"
                    label="Sort"
                    value={
                      sort === "value"
                        ? null
                        : SORTS.find((option) => option.value === sort)?.label ?? null
                    }
                    options={SORTS.slice(1).map((option) => option.label)}
                    allLabel="Highest value"
                    onChange={(value) =>
                      setSort(SORTS.find((option) => option.label === value)?.value ?? "value")
                    }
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

              {showFilters ? (
                <div className={cn("mt-3 p-4 lg:hidden", CARD)}>{filterPanel}</div>
              ) : null}

              <p
                aria-live="polite"
                className={cn("mb-3 mt-4 text-[13px] font-medium tabular-nums", MUTED)}
              >
                {visible.length === programs.length
                  ? `${programs.length} programs`
                  : `${visible.length} of ${programs.length} programs`}
              </p>

              {visible.length ? (
                <ul role="list" className={cn("overflow-hidden", CARD)}>
                  {visible.map((program) => (
                    <LedgerRow key={program.id} program={program} />
                  ))}
                </ul>
              ) : (
                <div className={cn("flex flex-col items-center gap-4 px-6 py-14 text-center", CARD)}>
                  <p className="text-[20px] font-medium tracking-[-0.035em]">
                    No programs match those filters
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilters(EMPTY_FILTERS)}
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
                        href={categoryPath(slug)}
                        className="font-medium text-[#141414] underline decoration-[#141414]/20 underline-offset-4 hover:decoration-[#f97316]"
                      >
                        {getCreditCategory(slug)?.label}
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
