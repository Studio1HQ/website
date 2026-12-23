import Link from "@/components/internal/link";
import { Card } from "@/components/internal/ui";
import {
  FitTag,
  LeadLogo,
  contactOf,
  sourceAndAge,
} from "@/components/internal/inbound/board-card";
import { BoardRow } from "@/components/internal/inbound/board-row";
import { BoardStatus } from "@/components/internal/inbound/board-status";
import { BOARD_COLUMNS, type LeadCard } from "@/lib/internal/inbound/schema";
import { fitToShow } from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

const stageOf = (card: LeadCard) =>
  BOARD_COLUMNS.find((column) => column.key === card.column)?.label ??
  card.column;

const dash = <span className="text-[var(--i-faint)]">—</span>;

/**
 * The board's leads as rows, in board order (by stage, then newest first).
 * Every row opens the lead. Phones and tablets get one compact block per
 * lead instead of a table, the way the other dashboard lists do.
 */
export function BoardTable({
  cards,
  now,
  className,
}: {
  /** Already in board order. */
  cards: readonly LeadCard[];
  now: Date;
  className?: string;
}) {
  return (
    <Card className={cn("flex min-h-0 flex-col overflow-hidden", className)}>
      <ul className="divide-y divide-[var(--i-line)] lg:hidden">
        {cards.map((card) => {
          const quiet = [
            stageOf(card),
            sourceAndAge(card, now),
            contactOf(card),
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={card.org.id}>
              <Link
                href={`/inbound/${card.org.id}`}
                className="group block space-y-1.5 px-4 py-3 transition-colors active:bg-[var(--i-hover)]"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <LeadLogo lead={card.org} size={24} />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">
                    {card.org.name}
                  </span>
                  <FitTag card={card} />
                </span>
                <span className="block truncate text-[12.5px] text-[var(--i-muted)]">
                  {quiet}
                </span>
                <BoardStatus card={card} className="inline-flex max-w-full" />
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="internal-scroll hidden min-h-0 overflow-y-auto lg:block">
        <table className="w-full table-fixed border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-[1] bg-[var(--i-panel)]">
            <tr className="text-[12px] text-[var(--i-muted)] shadow-[inset_0_-1px_0_var(--i-line)] [&>th]:px-3 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
              <th scope="col" className="w-[28%]">
                Company
              </th>
              <th scope="col" className="w-[12%]">
                Stage
              </th>
              <th scope="col" className="w-[16%]">
                Came in
              </th>
              <th scope="col" className="w-[30%]">
                Status
              </th>
              <th scope="col" className="w-[14%]">
                Fit
              </th>
            </tr>
          </thead>
          <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-3 [&>tr>td]:py-2 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
            {cards.map((card) => {
              const contact = contactOf(card);
              return (
                <BoardRow key={card.org.id} href={`/inbound/${card.org.id}`}>
                  <td>
                    <Link
                      href={`/inbound/${card.org.id}`}
                      className="group flex min-w-0 items-center gap-2.5"
                    >
                      <LeadLogo lead={card.org} size={24} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium leading-tight group-hover:text-[var(--i-accent-text)]">
                          {card.org.name}
                        </span>
                        <span
                          className={cn(
                            "block truncate text-[12px] leading-tight",
                            contact
                              ? "text-[var(--i-muted)]"
                              : "text-[var(--i-faint)]",
                          )}
                        >
                          {contact || "No contact yet"}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="truncate">{stageOf(card)}</td>
                  <td className="truncate text-[var(--i-muted)]">
                    {sourceAndAge(card, now) || dash}
                  </td>
                  <td>
                    <BoardStatus card={card} inline />
                  </td>
                  <td>
                    {fitToShow(card.fit, card.org.why_fit) ? (
                      <FitTag card={card} />
                    ) : (
                      dash
                    )}
                  </td>
                </BoardRow>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
