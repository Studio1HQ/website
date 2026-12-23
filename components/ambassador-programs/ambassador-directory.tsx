"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CaretDown,
  MagnifyingGlass,
} from "@phosphor-icons/react/dist/ssr";
import { ProgramLogo } from "@/components/ambassador-programs/program-logo";
import { WaitlistDialog } from "@/components/ambassador-programs/waitlist-dialog";
import {
  AMBASSADOR_TYPES,
  bannerRole,
  brandColour,
  formatCheckedDate,
  matchesSearch,
  perkList,
  sortedPrograms,
  typeCounts,
  type AmbassadorProgram,
  type AmbassadorType,
} from "@/lib/ambassador-programs";
import { cn } from "@/lib/utils";

/** The outlined card shared by programs and the Studio1 promo. */
const CARD =
  "rounded-[18px] border-[1.5px] border-[#141414] bg-white transition-transform duration-300 hover:-translate-y-1";

const LABEL =
  "text-[11px] font-semibold uppercase tracking-[0.1em] text-[#141414]/45";

/** Programs per page; the Studio1 card makes the ninth. */
const PAGE_SIZE = 8;

function ProgramCard({ program }: { program: AmbassadorProgram }) {
  const [open, setOpen] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const note = program.closesOn
    ? `Closes ${formatCheckedDate(program.closesOn)}`
    : program.waitlist
      ? "Waitlist"
      : null;
  const brand = brandColour(program.company);
  const perks = perkList(program.perks);
  return (
    <article className={cn("flex h-full min-w-0 flex-col p-3", CARD)}>
      {/* The banner: the program page's own share image, or its brand colour */}
      <div
        className="relative aspect-[1.9/1] overflow-hidden rounded-[12px]"
        style={{ background: brand.hex }}
      >
        {program.banner && !bannerFailed ? (
          // eslint-disable-next-line @next/next/no-img-element -- the program's own share image, on its own host
          <img
            src={program.banner}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className={cn(
              "size-full",
              program.bannerFit === "contain"
                ? "object-contain p-[8%]"
                : "object-cover",
            )}
          />
        ) : (
          <div
            className={cn(
              "grid size-full grid-cols-[1fr_auto_1fr] items-center gap-3 px-4",
              brand.darkText ? "text-[#141414]" : "text-white",
            )}
          >
            <span className="truncate text-right text-[12px] font-semibold uppercase tracking-[0.14em]">
              {program.company}
            </span>
            <ProgramLogo
              company={program.company}
              domain={program.domain}
              size={26}
              className="rounded-[12px] ring-0"
            />
            <span className="truncate text-[12px] font-semibold uppercase tracking-[0.14em]">
              {bannerRole(program.program)}
            </span>
          </div>
        )}
        {note ? (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#141414] shadow-sm">
            {note}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col px-2 pb-1 pt-4">
        <div className="flex items-center gap-2.5">
          <ProgramLogo
            company={program.company}
            domain={program.domain}
            size={22}
            fill
            className="rounded-[6px]"
          />
          <p className="truncate text-[13px] font-medium text-[#141414]/60">
            {program.company}
          </p>
        </div>
        <h3 className="mt-2 text-[17px] font-semibold leading-[1.25] tracking-[-0.02em]">
          {program.program}
        </h3>
        <ul role="list" className="mt-3 grid gap-1.5">
          {perks.slice(0, 3).map((perk) => (
            <li
              key={perk}
              className="flex items-baseline gap-2 text-[13.5px] leading-[1.4] text-[#141414]/75"
            >
              <span
                aria-hidden
                className="size-1.5 shrink-0 translate-y-[-1px] rounded-full"
                style={{ background: "#f97316" }}
              />
              <span className="min-w-0">{perk}</span>
            </li>
          ))}
        </ul>

        {open ? (
          <div className="mt-4 border-t border-[#141414]/10 pt-4">
            {perks.length > 3 ? (
              <>
                <p className={LABEL}>More benefits</p>
                <ul role="list" className="mb-4 mt-1.5 grid gap-1">
                  {perks.slice(3).map((perk) => (
                    <li key={perk} className="text-[13.5px] leading-[1.45]">
                      {perk}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className={LABEL}>Eligibility</p>
            <p className="mt-1.5 text-[13px] leading-[1.5] text-[#141414]/65">
              {program.whoCanApply}
            </p>
            <p className="mt-4 text-[12px] text-[#141414]/50">
              {AMBASSADOR_TYPES[program.type].noun} · {program.region}
              {program.paid ? " · Pays cash" : ""}
            </p>
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-3 pt-4">
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#141414]/70 transition-colors hover:text-[#141414]"
          >
            {open ? "Less" : "Details"}
            <CaretDown
              weight="bold"
              className={cn(
                "size-3 transition-transform",
                open && "rotate-180",
              )}
            />
          </button>
          <a
            href={program.url}
            target="_blank"
            rel="noopener"
            aria-label={`Apply for ${program.program} on ${program.domain}`}
            className="group/apply inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#141414] px-3.5 py-1.5 text-[13px] font-medium transition-colors hover:bg-[#141414] hover:text-white"
          >
            {program.waitlist ? "Join waitlist" : "Apply"}
            <ArrowUpRight
              weight="bold"
              className="size-3.5 transition-transform group-hover/apply:rotate-45"
            />
          </a>
        </div>
      </div>
    </article>
  );
}

/** Studio1's own program, set into the grid like the programs around it. */
function Studio1Card() {
  return (
    <div
      className={cn(
        "relative flex h-full min-h-[360px] flex-col justify-between overflow-hidden p-6 text-white",
        CARD,
      )}
      style={{ background: "#f97316" }}
    >
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/80">
        Studio1 Ambassador program
      </p>
      <div>
        <p className="text-[26px] font-semibold leading-[1.12] tracking-[-0.035em]">
          Lead a developer community, with Studio1 behind you.
        </p>
        <p className="mt-3 text-[14.5px] leading-[1.55] text-white/85">
          Internships, first access to our events, certification and real
          industry work.
        </p>
      </div>
      <WaitlistDialog className="inline-flex w-fit items-center gap-1.5 rounded-full border-[1.5px] border-[#141414] bg-white px-4 py-2 text-[14px] font-medium text-[#141414] transition-transform hover:-translate-y-0.5">
        Join the waitlist
        <ArrowRight weight="bold" className="size-3.5" />
      </WaitlistDialog>
    </div>
  );
}

type Filter = "all" | AmbassadorType | "paid" | "upcoming";

export function AmbassadorDirectory({
  programs,
}: {
  programs: readonly AmbassadorProgram[];
}) {
  const [filter, setFilterState] = useState<Filter>("all");
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  // Any change to the filters starts again from the first page.
  const setFilter = (value: Filter) => {
    setFilterState(value);
    setPage(0);
  };
  const setQuery = (value: string) => {
    setQueryState(value);
    setPage(0);
  };
  const counts = useMemo(() => typeCounts(programs), [programs]);
  const paidCount = programs.filter((program) => program.paid).length;
  const isUpcoming = (program: AmbassadorProgram) =>
    Boolean(program.closesOn || program.waitlist);
  const upcomingCount = programs.filter(isUpcoming).length;
  const shown = useMemo(
    () =>
      (filter === "upcoming"
        ? // Closing dates first, soonest first; then waitlists that open later.
          sortedPrograms(programs)
            .filter(isUpcoming)
            .sort((a, b) =>
              (a.closesOn ?? "9999").localeCompare(b.closesOn ?? "9999"),
            )
        : sortedPrograms(programs)
      ).filter(
        (program) =>
          (filter === "all" ||
            filter === "upcoming" ||
            (filter === "paid" ? program.paid : program.type === filter)) &&
          matchesSearch(program, query),
      ),
    [programs, filter, query],
  );

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const onPage = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const goTo = (next: number) => {
    setPage(Math.max(0, Math.min(pages - 1, next)));
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const cells: ({ promo: true } | AmbassadorProgram)[] = [...onPage];
  // The Studio1 card sits in the middle of every page, whatever the filter.
  if (cells.length > 0) {
    cells.splice(Math.ceil(cells.length / 2), 0, { promo: true });
  }

  const filters: { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: programs.length },
    { value: "upcoming", label: "Upcoming", count: upcomingCount },
    ...counts.map(({ type, count }) => ({
      value: type as Filter,
      label: AMBASSADOR_TYPES[type].label,
      count,
    })),
    { value: "paid", label: "Pays cash", count: paidCount },
  ];
  const heading = filters.find((item) => item.value === filter)?.label ?? "All";

  return (
    <div
      ref={top}
      className="grid scroll-mt-28 gap-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10"
    >
      <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start">
        <label className="relative block">
          <span className="sr-only">Search programs</span>
          <MagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#141414]/50" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search"
            className="h-11 w-full rounded-[10px] border border-[#141414]/20 bg-white pl-10 pr-3 text-[14px] text-[#141414] caret-[#141414] outline-none [color-scheme:light] placeholder:text-[#141414]/40 focus:border-[#141414]"
          />
        </label>
        <div
          role="group"
          aria-label="Filter programs"
          className="mt-5 flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0"
        >
          {filters.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={cn(
                  "flex w-fit shrink-0 items-center gap-2 whitespace-nowrap rounded-full border-[1.5px] px-3 py-1 text-left text-[14px] transition-colors",
                  active
                    ? "border-[#141414] font-medium"
                    : "border-transparent text-[#141414]/65 hover:text-[#141414]",
                )}
              >
                {item.label}
                <span className="text-[12px] tabular-nums text-[#141414]/40">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <div className="min-w-0">
        <p
          aria-live="polite"
          className="text-[20px] font-semibold tracking-[-0.02em]"
        >
          {heading}
          <span className="ml-2 text-[14px] font-normal text-[#141414]/45">
            {shown.length} {shown.length === 1 ? "program" : "programs"}
          </span>
        </p>

        {shown.length ? (
          <ul
            role="list"
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {cells.map((cell) =>
              "promo" in cell ? (
                <li key="studio1" className="min-w-0">
                  <Studio1Card />
                </li>
              ) : (
                <li key={cell.id} className="min-w-0">
                  <ProgramCard program={cell} />
                </li>
              ),
            )}
          </ul>
        ) : (
          <div className="mt-5 rounded-[18px] border-[1.5px] border-dashed border-[#141414]/30 px-6 py-12 text-center text-[15px] text-[#141414]/60">
            Nothing matches that.{" "}
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
              className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
            >
              Show every program
            </button>
          </div>
        )}

        {shown.length && pages > 1 ? (
          <nav
            aria-label="Pages"
            className="mt-10 flex items-center gap-2 text-[14px]"
          >
            <button
              type="button"
              onClick={() => goTo(current - 1)}
              disabled={current === 0}
              aria-label="Previous page"
              className="flex size-9 items-center justify-center rounded-full text-[#141414]/70 transition-colors hover:text-[#141414] disabled:opacity-30"
            >
              <ArrowLeft className="size-4" />
            </button>
            {Array.from({ length: pages }, (_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => goTo(index)}
                aria-label={`Page ${index + 1}`}
                aria-current={index === current ? "page" : undefined}
                className={cn(
                  "flex size-9 items-center justify-center rounded-full tabular-nums transition-colors",
                  index === current
                    ? "border-[1.5px] border-[#141414] font-medium"
                    : "text-[#141414]/60 hover:text-[#141414]",
                )}
              >
                {index + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => goTo(current + 1)}
              disabled={current === pages - 1}
              aria-label="Next page"
              className="flex size-9 items-center justify-center rounded-full text-[#141414]/70 transition-colors hover:text-[#141414] disabled:opacity-30"
            >
              <ArrowRight className="size-4" />
            </button>
          </nav>
        ) : null}
      </div>
    </div>
  );
}
