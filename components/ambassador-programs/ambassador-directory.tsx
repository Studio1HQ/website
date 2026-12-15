"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  Coins,
  GlobeHemisphereWest,
  MagnifyingGlass,
} from "@phosphor-icons/react/dist/ssr";
import { ProgramLogo } from "@/components/ambassador-programs/program-logo";
import {
  AMBASSADOR_TYPES,
  formatCheckedDate,
  matchesSearch,
  sortedPrograms,
  typeCounts,
  type AmbassadorProgram,
  type AmbassadorType,
} from "@/lib/ambassador-programs";
import { INK, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const CARD =
  "rounded-[8px] bg-[#fbf9f5] shadow-[0_20px_44px_-34px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.06]";
const CHIP =
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset";

function ProgramCard({ program }: { program: AmbassadorProgram }) {
  return (
    <article
      className={cn(
        "group flex h-full min-w-0 flex-col p-5 transition-shadow hover:shadow-[0_28px_56px_-34px_rgba(20,20,20,0.55)]",
        CARD,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <ProgramLogo company={program.company} domain={program.domain} />
        <div className="min-w-0">
          <h3 className="truncate text-[17px] font-medium tracking-[-0.03em]">
            {program.company}
          </h3>
          <p className="truncate text-[12.5px] text-[#141414]/55">
            {program.program}
          </p>
        </div>
      </div>

      <p className="mt-5 text-[15px] leading-[1.5] tracking-[-0.01em]">
        {program.perks}
      </p>
      <p className="mb-5 mt-2 text-[13px] leading-[1.55] text-[#141414]/60">
        {program.whoCanApply}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-dashed border-[#141414]/15 pt-4">
        <span
          className={cn(CHIP, "bg-white text-[#141414]/70 ring-[#141414]/10")}
        >
          {AMBASSADOR_TYPES[program.type].noun}
        </span>
        {program.waitlist ? (
          <span
            className={cn(
              CHIP,
              "bg-[#eef2ff] text-[#3f4bb5] ring-[#6366f1]/20",
            )}
          >
            Waitlist
          </span>
        ) : null}
        {program.closesOn ? (
          <span
            className={cn(
              CHIP,
              "bg-[#fff7ed] text-[#9a3412] ring-[#f97316]/25",
            )}
          >
            Closes {formatCheckedDate(program.closesOn)}
          </span>
        ) : null}
        {program.paid ? (
          <span
            className={cn(
              CHIP,
              "bg-[#fff1e6] text-[#b4500f] ring-[#f97316]/25",
            )}
          >
            <Coins weight="fill" className="size-3" /> Pays cash
          </span>
        ) : null}
        <span
          className={cn(CHIP, "bg-white text-[#141414]/60 ring-[#141414]/10")}
        >
          <GlobeHemisphereWest className="size-3" /> {program.region}
        </span>
        <a
          href={program.url}
          target="_blank"
          rel="noopener"
          aria-label={`Apply for ${program.program} on ${program.domain}`}
          className="group/apply ml-auto inline-flex h-8 items-center gap-1.5 rounded-full py-1 pl-3.5 pr-1 text-[12.5px] font-medium text-[#f4efe7] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316]/60"
          style={{ background: INK }}
        >
          {program.waitlist ? "Join" : "Apply"}
          <span
            className="flex size-6 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover/apply:rotate-45"
            style={{ background: PRINT }}
          >
            <ArrowUpRight weight="bold" className="size-3.5" />
          </span>
        </a>
      </div>
      <p className="mt-3 text-[11.5px] text-[#141414]/40">
        Checked {formatCheckedDate(program.checkedOn)}
      </p>
    </article>
  );
}

type Filter = "all" | AmbassadorType;

const PAGE_SIZE = 9;

/** The programs, filtered by who they're for, cash, and a search box. */
export function AmbassadorDirectory({
  programs,
}: {
  programs: readonly AmbassadorProgram[];
}) {
  const [type, setTypeState] = useState<Filter>("all");
  const [paidOnly, setPaidOnlyState] = useState(false);
  const [query, setQueryState] = useState("");
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  // Any change to the filters starts again from the first page.
  const setType = (value: Filter) => {
    setTypeState(value);
    setPage(0);
  };
  const setPaidOnly = (update: (on: boolean) => boolean) => {
    setPaidOnlyState(update);
    setPage(0);
  };
  const setQuery = (value: string) => {
    setQueryState(value);
    setPage(0);
  };
  const counts = useMemo(() => typeCounts(programs), [programs]);
  const shown = useMemo(
    () =>
      sortedPrograms(programs).filter(
        (program) =>
          (type === "all" || program.type === type) &&
          (!paidOnly || program.paid) &&
          matchesSearch(program, query),
      ),
    [programs, type, paidOnly, query],
  );

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const onPage = shown.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const goTo = (next: number) => {
    setPage(Math.max(0, Math.min(pages - 1, next)));
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const tab = (value: Filter, label: string, count: number) => (
    <button
      key={value}
      type="button"
      aria-pressed={type === value}
      onClick={() => setType(value)}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium ring-1 ring-inset transition-colors",
        type === value
          ? "bg-[#141414] text-[#f4efe7] ring-[#141414]"
          : "bg-white/70 text-[#141414]/75 ring-[#141414]/10 hover:bg-white",
      )}
    >
      {label}
      <span
        className={cn(
          "tabular-nums",
          type === value ? "text-[#f4efe7]/55" : "text-[#141414]/40",
        )}
      >
        {count}
      </span>
    </button>
  );

  return (
    <div ref={top} className="scroll-mt-28">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Who it's for"
          className="flex flex-wrap gap-2"
        >
          {tab("all", "All", programs.length)}
          {counts.map(({ type: value, count }) =>
            tab(value, AMBASSADOR_TYPES[value].label, count),
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={paidOnly}
            onClick={() => setPaidOnly((on) => !on)}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-medium ring-1 ring-inset transition-colors",
              paidOnly
                ? "bg-[#fff1e6] text-[#b4500f] ring-[#f97316]/40"
                : "bg-white/70 text-[#141414]/75 ring-[#141414]/10 hover:bg-white",
            )}
          >
            <Coins weight={paidOnly ? "fill" : "regular"} className="size-4" />{" "}
            Pays cash
          </button>
          <label className="relative">
            <span className="sr-only">Search programs</span>
            <MagnifyingGlass className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#141414]/40" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Cursor, credits, India…"
              className="h-9 w-full rounded-full bg-white/80 pl-10 pr-4 text-[14px] outline-none ring-1 ring-inset ring-[#141414]/10 placeholder:text-[#141414]/35 focus:ring-[#f97316] sm:w-[260px]"
            />
          </label>
        </div>
      </div>

      <p aria-live="polite" className="mt-5 text-[13px] text-[#141414]/55">
        {shown.length > PAGE_SIZE
          ? `${current * PAGE_SIZE + 1}–${current * PAGE_SIZE + onPage.length} of ${shown.length} programs`
          : `${shown.length} ${shown.length === 1 ? "program" : "programs"}`}
      </p>

      {shown.length ? (
        <ul
          role="list"
          className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
        >
          {onPage.map((program) => (
            <li key={program.id} className="min-w-0">
              <ProgramCard program={program} />
            </li>
          ))}
        </ul>
      ) : null}
      {shown.length && pages > 1 ? (
        <nav
          aria-label="Pages"
          className="mt-8 flex items-center justify-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => goTo(current - 1)}
            disabled={current === 0}
            aria-label="Previous page"
            className="flex size-10 items-center justify-center rounded-full bg-white/80 ring-1 ring-inset ring-[#141414]/10 transition-colors hover:bg-white disabled:opacity-35"
          >
            <CaretLeft weight="bold" className="size-4" />
          </button>
          {Array.from({ length: pages }, (_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => goTo(index)}
              aria-label={`Page ${index + 1}`}
              aria-current={index === current ? "page" : undefined}
              className={cn(
                "flex size-10 items-center justify-center rounded-full text-[14px] font-medium tabular-nums ring-1 ring-inset transition-colors",
                index === current
                  ? "bg-[#141414] text-[#f4efe7] ring-[#141414]"
                  : "bg-white/80 text-[#141414]/70 ring-[#141414]/10 hover:bg-white",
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
            className="flex size-10 items-center justify-center rounded-full bg-white/80 ring-1 ring-inset ring-[#141414]/10 transition-colors hover:bg-white disabled:opacity-35"
          >
            <CaretRight weight="bold" className="size-4" />
          </button>
        </nav>
      ) : null}
      {shown.length ? null : (
        <div
          className={cn(
            "mt-3 px-6 py-12 text-center text-[15px] text-[#141414]/60",
            CARD,
          )}
        >
          Nothing matches that.{" "}
          <button
            type="button"
            onClick={() => {
              setType("all");
              setPaidOnly(() => false);
              setQuery("");
            }}
            className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
          >
            Show every program
          </button>
        </div>
      )}
    </div>
  );
}
