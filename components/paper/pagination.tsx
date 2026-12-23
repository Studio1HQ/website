"use client";

import { useId, useState, type RefObject } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/**
 * Pagination for the long directory lists (credits, graveyards, launch).
 *
 * Every row stays in the HTML, so search engines and AI crawlers still read the
 * whole list; a small style rule hides the rows outside the current page.
 */
export function usePagination({
  total,
  size,
  resetKey,
  scrollTo,
  scrollId,
}: {
  total: number;
  size: number;
  /** Changes whenever the filters change (the filtered array works); the list then starts again at page 1. */
  resetKey: unknown;
  /** Scrolled into view when the page changes, so the reader lands on the new rows. */
  scrollTo?: RefObject<HTMLElement | null>;
  /** Or the id of the element to scroll to, usually the list itself. */
  scrollId?: string;
}) {
  const [page, setPage] = useState(0);
  // A page asked for by reveal() that should survive the filter reset it causes.
  const [held, setHeld] = useState<number | null>(null);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setPage(held ?? 0);
    setHeld(null);
  } else if (held !== null) {
    // The click didn't change the filters after all; nothing to hold the page through.
    setHeld(null);
  }
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages - 1);
  const start = current * size;
  const end = Math.min(total, start + size);
  const go = (next: number) => {
    setPage(Math.max(0, Math.min(pages - 1, next)));
    const target = scrollTo?.current ?? (scrollId ? document.getElementById(scrollId) : null);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  /**
   * Shows the page holding row `index`, e.g. for a "see it in the list" link.
   * If the same click also clears the filters, the reset that follows keeps this page.
   * `index` is the row's position in the list as it will be after that click.
   */
  const reveal = (index: number) => {
    const target = Math.max(0, Math.floor(index / size));
    setPage(target);
    setHeld(target);
  };
  return { page: current, pages, start, end, total, go, reveal };
}

/** A stable id for a paged list, safe to use in a CSS selector. */
export function usePagedListId() {
  return `paged-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** Hides the list's rows outside [start, end). Put it next to the <ul id={listId}>. */
export function PageWindow({ listId, start, end }: { listId: string; start: number; end: number }) {
  return (
    <style>{`#${listId} > li:not(:nth-child(n+${start + 1}):nth-child(-n+${end})) { display: none; }`}</style>
  );
}

/** Page numbers to show: the first, the last, and the current page with its neighbours. */
function pageItems(current: number, pages: number): (number | "gap")[] {
  const wanted = new Set([0, pages - 1, current - 1, current, current + 1]);
  const items: (number | "gap")[] = [];
  for (let index = 0; index < pages; index += 1) {
    if (wanted.has(index)) items.push(index);
    else if (items[items.length - 1] !== "gap") items.push("gap");
  }
  return items;
}

export function Pagination({
  page,
  pages,
  start,
  end,
  total,
  noun,
  go,
  className,
}: {
  page: number;
  pages: number;
  start: number;
  end: number;
  total: number;
  /** Plural, e.g. "programs". */
  noun: string;
  go: (next: number) => void;
  className?: string;
}) {
  if (pages <= 1) return null;
  const step = "flex size-9 items-center justify-center rounded-full transition-colors";
  return (
    <div className={cn("mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-between", className)}>
      <p className="text-[13px] font-medium tabular-nums text-[#141414]/55">
        Showing {start + 1}–{end} of {total} {noun}
      </p>
      <nav aria-label="Pages" className="flex items-center gap-1 text-[14px]">
        <button
          type="button"
          onClick={() => go(page - 1)}
          disabled={page === 0}
          aria-label="Previous page"
          className={cn(step, "text-[#141414]/70 hover:text-[#141414] disabled:opacity-30")}
        >
          <ArrowLeft className="size-4" />
        </button>
        {pageItems(page, pages).map((item, index) =>
          item === "gap" ? (
            <span key={`gap-${index}`} aria-hidden className="w-6 text-center text-[#141414]/40">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => go(item)}
              aria-label={`Page ${item + 1}`}
              aria-current={item === page ? "page" : undefined}
              className={cn(
                step,
                "tabular-nums",
                item === page
                  ? "border-[1.5px] border-[#141414] font-medium text-[#141414]"
                  : "text-[#141414]/60 hover:text-[#141414]",
              )}
            >
              {item + 1}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => go(page + 1)}
          disabled={page === pages - 1}
          aria-label="Next page"
          className={cn(step, "text-[#141414]/70 hover:text-[#141414] disabled:opacity-30")}
        >
          <ArrowRight className="size-4" />
        </button>
      </nav>
    </div>
  );
}
