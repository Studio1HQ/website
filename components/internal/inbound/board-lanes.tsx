import { BoardCard } from "@/components/internal/inbound/board-card";
import { inColumn } from "@/lib/internal/inbound/board";
import type { BOARD_COLUMNS, LeadCard } from "@/lib/internal/inbound/schema";
import { cn } from "@/lib/utils";

/**
 * The board: one lane per stage, every lane the same, with its name and
 * count on top. From lg the lanes sit side by side and fill the height they
 * are given; cards scroll inside their lane. Below that they stack, two
 * across on a tablet and one on a phone, and the page scrolls.
 */
export function BoardLanes({
  cards,
  columns,
  now,
  className,
}: {
  /** Already in board order. */
  cards: readonly LeadCard[];
  columns: readonly (typeof BOARD_COLUMNS)[number][];
  now: Date;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "internal-scroll lg:-mx-1 lg:overflow-x-auto lg:px-1 lg:pb-1",
        className,
      )}
    >
      <div
        className={cn(
          "grid gap-2 sm:grid-cols-2 lg:h-full lg:grid-rows-[minmax(0,1fr)]",
          // Lanes keep a readable width; a narrow window scrolls the board sideways.
          columns.length > 5
            ? "lg:grid-cols-[repeat(6,minmax(10.75rem,1fr))]"
            : "lg:grid-cols-[repeat(5,minmax(10.75rem,1fr))]",
        )}
      >
        {columns.map((column) => {
          const inThis = inColumn(cards, column.key);
          return (
            <section
              key={column.key}
              aria-label={`${column.label}: ${inThis.length}`}
              className="flex min-h-0 min-w-0 flex-col rounded-xl bg-[var(--i-sunken)] p-1.5 ring-1 ring-inset ring-[var(--i-line)]"
            >
              <h2 className="flex shrink-0 items-center gap-2 px-1.5 pb-2 pt-1 text-[12.5px] font-medium">
                {column.label}
                <span className="ml-auto font-normal tabular-nums text-[var(--i-faint)]">
                  {inThis.length}
                </span>
              </h2>
              {inThis.length ? (
                <ul className="internal-scroll min-h-0 flex-1 space-y-1.5 lg:-mr-1 lg:overflow-y-auto lg:pr-1">
                  {inThis.map((card) => (
                    <li key={card.org.id}>
                      <BoardCard card={card} now={now} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-1.5 pb-1 text-[12.5px] text-[var(--i-faint)]">
                  Nothing here
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
