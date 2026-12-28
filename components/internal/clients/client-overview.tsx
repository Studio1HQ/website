import type { ReactNode } from "react";
import Link from "@/components/internal/link";
import { Check } from "@/components/internal/icons";
import {
  DELIVERABLE_KINDS,
  formatDay,
  labelOf,
  type Deliverable,
} from "@/lib/internal/clients/schema";
import { istDay } from "@/lib/internal/tasks/report";
import { Card, CardTitle } from "@/components/internal/ui";
import { MoveStatusMenu } from "@/components/internal/clients/move-status-menu";
import { StatusBadge } from "@/components/internal/clients/ui";
import { cn } from "@/lib/utils";

/** Parts of the Clients page and a client's own page. No browser code of their own. */

/** A thin bar and "3 of 30 live". */
export function LiveBar({ done, planned }: { done: number; planned: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden
        className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"
      >
        <span
          className="block h-full rounded-full bg-[var(--i-accent)]"
          style={{
            width: `${planned ? Math.min(100, (done / planned) * 100) : 0}%`,
          }}
        />
      </span>
      <span className="whitespace-nowrap text-[13px] tabular-nums">
        {done} of {planned} live
      </span>
    </span>
  );
}

export type PlanLine = {
  key: string;
  label: string;
  done: number;
  planned: number;
};

/** The month against its plan, one line per kind of piece. */
export function PlanCard({
  title,
  note,
  groups,
  href,
  hrefLabel,
}: {
  /** "0 of 30 live". */
  title: string;
  /** "3 days left in December". */
  note?: string;
  /** One group per project; named only when there's more than one. */
  groups: readonly {
    key: string;
    name?: string;
    lines: readonly PlanLine[];
    empty?: ReactNode;
  }[];
  /** The month's own page, with every piece. */
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-3 pt-4">
        <h2 className="text-[20px] font-medium leading-tight tracking-[-0.02em] tabular-nums">
          {title}
        </h2>
        {note ? (
          <p className="text-[12.5px] text-[var(--i-muted)]">{note}</p>
        ) : null}
      </div>
      <div className="px-5">
        {groups.map((group) => (
          <div key={group.key}>
            {group.name ? (
              <h3 className="border-t border-[var(--i-line)] pt-3 text-[12.5px] text-[var(--i-muted)]">
                {group.name}
              </h3>
            ) : null}
            {group.lines.map((line) => (
              <div
                key={line.key}
                className="flex items-center gap-3 border-t border-[var(--i-line)] py-2 text-[13.5px]"
              >
                <span className="min-w-0 flex-1 truncate">{line.label}</span>
                <span
                  aria-hidden
                  className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1] sm:w-36"
                >
                  <span
                    className="block h-full rounded-full bg-[var(--i-accent)]"
                    style={{
                      width: `${line.planned ? Math.min(100, (line.done / line.planned) * 100) : line.done ? 100 : 0}%`,
                    }}
                  />
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums">
                  {line.planned
                    ? `${line.done.toLocaleString("en-US")} of ${line.planned.toLocaleString("en-US")}`
                    : `${line.done} extra`}
                </span>
              </div>
            ))}
            {group.empty ? (
              <div className="border-t border-[var(--i-line)] py-3 text-[13px] text-[var(--i-muted)]">
                {group.empty}
              </div>
            ) : null}
          </div>
        ))}
      </div>
      {href ? (
        <div className="border-t border-[var(--i-line)] px-5 py-2.5">
          <Link
            href={href}
            className="text-[12.5px] text-[var(--i-ink-2)] underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:text-[var(--i-ink)]"
          >
            {hrefLabel}
          </Link>
        </div>
      ) : null}
    </Card>
  );
}

/** What the client still has to answer, longest first, each with its next move. */
export function WaitingCard({
  name,
  pieces,
  today,
  mayChange,
  action,
}: {
  name: string;
  pieces: readonly { deliverable: Deliverable; since: string }[];
  today: string;
  mayChange: (deliverable: Deliverable) => boolean;
  /** "Write a reminder". */
  action?: ReactNode;
}) {
  return (
    <Card className="h-fit">
      <CardTitle action={pieces.length ? action : undefined}>
        {pieces.length ? `Waiting on ${name}` : `Nothing is waiting on ${name}`}
      </CardTitle>
      {pieces.length ? (
        <ul className="divide-y divide-[var(--i-line)] px-5 pb-1.5 pt-1">
          {pieces.map(({ deliverable, since }) => (
            <li
              key={deliverable.id}
              className="flex items-center justify-between gap-3 py-2"
            >
              <span className="min-w-0">
                <span
                  className="block truncate text-[13.5px]"
                  title={deliverable.title}
                >
                  {deliverable.title}
                </span>
                <span className="block text-[12.5px] text-[var(--i-muted)]">
                  {labelOf(DELIVERABLE_KINDS, deliverable.kind)}, with them
                  since {formatDay(since, today)}
                </span>
              </span>
              <span className="shrink-0">
                <MoveStatusMenu
                  deliverable={deliverable}
                  canChange={mayChange(deliverable)}
                  align="end"
                />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="pb-3" />
      )}
    </Card>
  );
}

/** A line with a tick or an open circle, and what goes with it on the right. */
export function StepRow({
  done,
  label,
  children,
}: {
  done: boolean;
  label: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex min-h-12 items-center gap-3 border-t border-[var(--i-line)] py-2">
      <span
        aria-hidden
        className={cn(
          "flex size-[18px] shrink-0 items-center justify-center rounded-full",
          done
            ? "bg-[var(--i-ink)] text-[var(--i-panel)]"
            : "border-[1.5px] border-[var(--i-accent)]",
        )}
      >
        {done ? <Check size={11} weight="bold" /> : null}
      </span>
      <span
        className={cn("min-w-0 flex-1 text-[13.5px]", !done && "font-medium")}
      >
        {label}
        <span className="sr-only">{done ? " (done)" : " (to do)"}</span>
      </span>
      {children ? (
        <span className="shrink-0 text-right text-[13px] text-[var(--i-muted)]">
          {children}
        </span>
      ) : null}
    </li>
  );
}

/** A list of steps under a headline: a one-off's pieces, or getting ready for a start. */
export function StepsCard({
  title,
  note,
  children,
  footer,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Card className="h-fit">
      <div className="px-5 pb-3 pt-4">
        <h2 className="text-[20px] font-medium leading-tight tracking-[-0.02em]">
          {title}
        </h2>
        {note ? (
          <p className="mt-0.5 text-[12.5px] text-[var(--i-muted)]">{note}</p>
        ) : null}
      </div>
      <ul className="px-5 pb-1.5">{children}</ul>
      {footer ? (
        <div className="border-t border-[var(--i-line)] px-5 py-2.5">
          {footer}
        </div>
      ) : null}
    </Card>
  );
}

/** One piece of a one-off as a step: its title, and the day it went live or its status. */
export function PieceStep({
  piece,
  today,
  canChange,
}: {
  piece: Deliverable;
  today: string;
  canChange: boolean;
}) {
  const live = piece.status === "published";
  return (
    <StepRow
      done={live}
      label={
        piece.published_url && live ? (
          <a
            href={piece.published_url}
            target="_blank"
            rel="noreferrer"
            className="underline decoration-[var(--i-line-strong)] underline-offset-[3px] hover:decoration-[var(--i-ink)]"
          >
            {piece.title}
          </a>
        ) : (
          piece.title
        )
      }
    >
      {live ? (
        formatDay(istDay(piece.published_at), today)
      ) : canChange ? (
        <MoveStatusMenu deliverable={piece} canChange align="end" />
      ) : (
        <StatusBadge status={piece.status} kind={piece.kind} />
      )}
    </StepRow>
  );
}

/** The quiet facts along the bottom: a label over a value, four at most. */
export function FactsStrip({
  facts,
}: {
  facts: readonly { label: string; value: ReactNode }[];
}) {
  return (
    <Card className="mb-4">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-5 py-3.5 lg:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label} className="min-w-0">
            <dt className="text-[12.5px] text-[var(--i-muted)]">
              {fact.label}
            </dt>
            <dd className="mt-0.5 truncate text-[13.5px]">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
