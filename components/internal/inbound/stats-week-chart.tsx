import { cn } from "@/lib/utils";
import {
  countTicks,
  weekLabel,
  type WeekCount,
} from "@/lib/internal/inbound/stats-math";

/** Call is the quiet neutral; mail is the dashboard's orange, as in the legend. */
export const WEEK_TONES = {
  call: "bg-[var(--i-faint)]",
  mail: "bg-[var(--i-bar)]",
} as const;

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/**
 * New leads per week as stacked columns (call under mail) with the week's
 * total above each. It grows to the height its parent gives it. Weeks are
 * labelled "5 Oct"; on a phone only the first week and the first week of a
 * new month keep the month. Hover or focus a week for the split. No client
 * code: the readout is CSS, like the community charts.
 */
export function StatsWeekChart({
  weeks,
  className,
}: {
  weeks: WeekCount[];
  className?: string;
}) {
  const totals = weeks.map((week) => week.call + week.mail);
  const { top, ticks } = countTicks(Math.max(0, ...totals));
  const labels = weeks.map((week) => weekLabel(week.week));

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      {/* Room above the plot for the top total. */}
      <div className="relative mt-6 min-h-0 flex-1">
        {ticks.map((tick) => (
          <div
            key={tick}
            aria-hidden
            className="absolute inset-x-0 flex h-0 items-center"
            style={{ bottom: `${(tick / top) * 100}%` }}
          >
            <span className="w-8 pr-2.5 text-right text-[11px] tabular-nums text-[var(--i-faint)]">
              {tick}
            </span>
            <span
              className={cn(
                "h-px flex-1",
                tick === 0 ? "bg-[var(--i-line-strong)]" : "bg-[var(--i-line)]",
              )}
            />
          </div>
        ))}
        <div className="absolute inset-y-0 left-8 right-0 flex">
          {weeks.map((week, index) => {
            const total = totals[index];
            const last = index === weeks.length - 1;
            const align =
              index < 2
                ? "left-0"
                : index > weeks.length - 3
                  ? "right-0"
                  : "left-1/2 -translate-x-1/2";
            return (
              <div
                key={week.week}
                role="img"
                tabIndex={0}
                aria-label={`Week of ${labels[index]}${last ? " (this week so far)" : ""}: ${plural(total, "new lead")}, ${week.call} by call, ${week.mail} by mail`}
                className="group relative flex h-full flex-1 flex-col items-center justify-end rounded-md outline-none hover:bg-[var(--i-hover)] focus-visible:bg-[var(--i-hover)]"
              >
                <span
                  aria-hidden
                  className={cn(
                    "mb-1 shrink-0 text-[12px] font-medium tabular-nums",
                    total ? "text-[var(--i-ink-2)]" : "text-[var(--i-faint)]",
                  )}
                >
                  {total}
                </span>
                <span
                  aria-hidden
                  className="flex w-[min(2.25rem,56%)] shrink-0 flex-col gap-[2px] overflow-hidden rounded-t-[5px]"
                  style={{ height: `${(total / top) * 100}%` }}
                >
                  {week.mail ? (
                    <span
                      className={cn("block min-h-[2px]", WEEK_TONES.mail)}
                      style={{ flexGrow: week.mail }}
                    />
                  ) : null}
                  {week.call ? (
                    <span
                      className={cn("block min-h-[2px]", WEEK_TONES.call)}
                      style={{ flexGrow: week.call }}
                    />
                  ) : null}
                </span>
                <span
                  role="tooltip"
                  className={cn(
                    "pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max min-w-[8.5rem] rounded-lg border border-[var(--i-line)] bg-[var(--i-panel)] px-2.5 py-2 text-left text-[12px] leading-snug shadow-[var(--i-shadow-pop)] group-hover:block group-focus-visible:block",
                    align,
                  )}
                >
                  <span className="mb-1 block text-[var(--i-muted)]">
                    Week of {labels[index]}
                    {last ? ", so far" : ""}
                  </span>
                  {(
                    [
                      ["mail", "By mail", week.mail],
                      ["call", "By call", week.call],
                    ] as const
                  ).map(([tone, name, value]) => (
                    <span key={tone} className="flex items-center gap-2">
                      <span
                        aria-hidden
                        className={cn("size-2 rounded-[2px]", WEEK_TONES[tone])}
                      />
                      <strong className="font-medium tabular-nums text-[var(--i-ink)]">
                        {value}
                      </strong>
                      <span className="text-[var(--i-muted)]">{name}</span>
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div aria-hidden className="ml-8 mt-2 flex">
        {weeks.map((week, index) => {
          const [day, month] = labels[index].split(" ");
          const newMonth =
            index === 0 || month !== labels[index - 1].split(" ")[1];
          return (
            <span
              key={week.week}
              className={cn(
                "flex-1 whitespace-nowrap text-center text-[11.5px] tabular-nums",
                index === weeks.length - 1
                  ? "font-medium text-[var(--i-ink-2)]"
                  : "text-[var(--i-muted)]",
              )}
            >
              {day}
              <span className={newMonth ? undefined : "max-sm:hidden"}>
                {" "}
                {month}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
