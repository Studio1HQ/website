"use client";

import { useRouter } from "next/navigation";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import type { SourceFilter } from "@/lib/internal/inbound/board";
import { cn } from "@/lib/utils";

const SOURCES = [
  { value: "", label: "Every source" },
  { value: "call", label: "Call" },
  { value: "mail", label: "Mail" },
] as const satisfies readonly { value: SourceFilter; label: string }[];

/**
 * The board's Source dropdown and Show lost switch, styled like the other
 * dashboard toolbars (Clients' Status filter). Both live in the address,
 * next to the Board or Table view.
 */
export function BoardFilters({
  source,
  showLost,
  view = "board",
  counts,
}: {
  source: SourceFilter;
  showLost: boolean;
  view?: "board" | "table";
  /** Leads per source as the board would show them, and how many are lost. */
  counts: { all: number; call: number; mail: number; lost: number };
}) {
  const router = useRouter();
  const href = (next: { source: string; lost: boolean }) => {
    const query = new URLSearchParams();
    if (next.source) query.set("source", next.source);
    if (next.lost) query.set("lost", "1");
    if (view === "table") query.set("view", "table");
    return `/inbound${query.size ? `?${query}` : ""}`;
  };
  return (
    <>
      <FilterDropdown
        label="Source"
        items={SOURCES.map((option) => ({
          key: option.value || "all",
          label: option.label,
          href: href({ source: option.value, lost: showLost }),
          on: option.value === source,
          note: String(option.value ? counts[option.value] : counts.all),
        }))}
      />
      <button
        type="button"
        role="switch"
        aria-checked={showLost}
        onClick={() => router.replace(href({ source, lost: !showLost }))}
        className={cn(
          "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--i-ring)]",
          showLost
            ? "border-[var(--i-line-strong)] bg-[var(--i-panel)] text-[var(--i-ink)] shadow-[var(--i-shadow-sm)]"
            : "border-[var(--i-line)] text-[var(--i-ink-2)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "relative h-3.5 w-6 shrink-0 rounded-full transition-colors",
            showLost ? "bg-[var(--i-accent)]" : "bg-[var(--i-line-strong)]",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-2.5 rounded-full bg-white shadow-[var(--i-shadow-sm)] transition-[left]",
              showLost ? "left-3" : "left-0.5",
            )}
          />
        </span>
        Show lost
        {counts.lost ? (
          <span className="tabular-nums text-[var(--i-faint)]">
            {counts.lost}
          </span>
        ) : null}
      </button>
    </>
  );
}
