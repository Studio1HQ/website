import type { ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Selected } from "@/components/paper/paper-sections";
import { INK, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const LABEL =
  "text-[11.5px] font-medium uppercase leading-none tracking-[0.14em] text-[#141414]/50";

/**
 * The list inside a plan's tray. Its rows share the block's height, so two
 * plans side by side never leave a gap under the shorter list.
 */
export const PLAN_LIST =
  "mt-3 grid flex-1 sm:max-md:grid-cols-2 sm:max-md:gap-x-5 md:auto-rows-fr xl:grid-cols-2 xl:gap-x-5";

/** One row of that list, ruled off from the next; the last row has no rule. */
export const PLAN_ROW =
  "flex min-w-0 items-center border-b border-[#141414]/[0.08] last:border-b-0 sm:max-md:[&:nth-last-child(-n+2)]:border-b-0 xl:[&:nth-last-child(-n+2)]:border-b-0";

export const PLAN_ROW_TEXT =
  "text-[14px] font-medium leading-snug tracking-[-0.015em]";

/** A plan's button: ink for the main action, white for the second one. */
export function PlanAction({
  href,
  tone = "ink",
  children,
}: {
  href: string;
  tone?: "ink" | "white";
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className={cn(
        "group inline-flex h-12 items-center gap-3 whitespace-nowrap rounded-full py-1.5 pl-6 pr-1.5 text-[15px] font-medium transition-transform duration-300 hover:-translate-y-0.5 motion-reduce:transform-none",
        tone === "ink"
          ? "bg-[#141414] text-[#f4efe7] shadow-[0_14px_30px_-16px_rgba(20,20,20,0.6)]"
          : "bg-white text-[#141414] ring-1 ring-inset ring-[#141414]/[0.12]",
      )}
    >
      {children}
      <span
        className="flex size-9 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
        style={{ background: PRINT }}
      >
        <ArrowUpRight weight="bold" className="size-4" />
      </span>
    </a>
  );
}

/** A figure with its label, set as one cell at the foot of a plan. */
export type PlanCell = { value: string; label: string };

/**
 * One plan on the pricing page: name, price and action on top, then a paper
 * tray holding what the plan covers and three figures. Two plans side by side
 * share their rows (subgrid), so the trays start and end on the same lines
 * whatever the copy above them runs to.
 */
export function PlanCard({
  id,
  icon: PlanIcon,
  name,
  chip,
  price,
  priceNote,
  summary,
  actions,
  listTitle,
  listNote,
  children,
  cells,
  selected,
  className,
}: {
  id?: string;
  icon: Icon;
  name: string;
  /** Short tag beside the name, e.g. "Fixed scope". */
  chip: string;
  price: ReactNode;
  /** Small words after the price, e.g. "fixed". */
  priceNote: string;
  summary: string;
  actions: ReactNode;
  listTitle: string;
  /** Small words at the end of the title line, e.g. "6 services". */
  listNote?: string;
  /** The list under the title: a PLAN_LIST of PLAN_ROW items. */
  children: ReactNode;
  cells: PlanCell[];
  /** Marks the plan with the design-tool selection frame and this label. */
  selected?: string;
  className?: string;
}) {
  return (
    <article
      id={id}
      className={cn(
        "relative flex min-w-0 scroll-mt-28 flex-col rounded-[6px] bg-[#fbf9f5] p-2 shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] ring-1 ring-inset ring-[#141414]/[0.07]",
        "md:row-span-2 md:grid md:grid-rows-subgrid md:gap-y-0",
        className,
      )}
    >
      {selected ? <Selected label={selected} /> : null}

      <div className="flex min-w-0 flex-col px-5 pb-7 pt-6 sm:px-7 sm:pt-7">
        <div className="flex items-center justify-between gap-4">
          <h3 className="flex min-w-0 items-center gap-3 text-[16px] font-medium leading-tight tracking-[-0.02em]">
            <span
              className="flex size-10 shrink-0 items-center justify-center text-[#f4efe7]"
              style={{ background: INK }}
            >
              <PlanIcon className="size-5" />
            </span>
            <span className="min-w-0">{name}</span>
          </h3>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-3 py-1.5 max-sm:hidden text-[12px] font-medium leading-none text-[#141414]/75 ring-1 ring-inset ring-[#141414]/[0.08]">
            <span
              aria-hidden
              className="size-1.5 rounded-full"
              style={{ background: PRINT }}
            />
            {chip}
          </span>
        </div>

        <p className="mt-9 flex flex-wrap items-end gap-x-3 gap-y-2">
          <span className="text-[64px] font-medium leading-[0.86] tracking-[-0.06em] sm:text-[84px]">
            {price}
          </span>
          <span className="pb-1 text-[15px] text-[#141414]/55">
            {priceNote}
          </span>
        </p>
        <p className="mt-6 max-w-[480px] text-[15.5px] leading-[1.6] text-[#141414]/70">
          {summary}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-4 pt-7">
          {actions}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-2 rounded-[4px] bg-[#f4efe7] p-2 ring-1 ring-inset ring-[#141414]/[0.08]">
        <div className="flex flex-1 flex-col rounded-[4px] bg-white px-5 pb-2.5 pt-5 shadow-[0_1px_0_rgba(20,20,20,0.04)] sm:px-6 sm:pt-6">
          <p className="flex items-baseline justify-between gap-4">
            <span className={LABEL}>{listTitle}</span>
            {listNote ? (
              <span className="text-[12.5px] leading-none text-[#141414]/45">
                {listNote}
              </span>
            ) : null}
          </p>
          {children}
        </div>
        <dl className="grid grid-cols-3 gap-2">
          {cells.map((cell) => (
            <div
              key={cell.value + cell.label}
              className="min-w-0 rounded-[4px] bg-white px-4 py-4 shadow-[0_1px_0_rgba(20,20,20,0.04)] sm:px-5"
            >
              <dd className="whitespace-nowrap text-[20px] font-medium leading-none tracking-[-0.04em] sm:text-[22px]">
                {cell.value}
              </dd>
              <dt className="mt-2 text-[12.5px] leading-snug text-[#141414]/55">
                {cell.label}
              </dt>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}
