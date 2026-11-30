import { stageLabel } from "@/lib/internal/inbound/wording";
import type { StageCount } from "@/lib/internal/inbound/stats-math";

/**
 * Each saved stage with how many leads are in it now and how many got that
 * far, with a thin bar for "got that far" against everyone still in play.
 * The table takes the height its parent gives it, spreading the rows out.
 */
export function StatsStages({ stages }: { stages: StageCount[] }) {
  const most = Math.max(1, ...stages.map((row) => row.reached ?? 0));
  return (
    <table className="h-full w-full text-left text-[13px]">
      <thead className="text-[12px] text-[var(--i-muted)]">
        <tr className="h-8">
          <th scope="col" className="pr-3 font-normal">
            Stage
          </th>
          <th scope="col" className="w-[5.5rem] px-3 text-right font-normal">
            In it now
          </th>
          <th scope="col" className="w-[40%] pl-3 font-normal">
            <span className="block text-right">Reached it</span>
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-[var(--i-line)] border-t border-[var(--i-line)]">
        {stages.map((row) => (
          <tr key={row.stage}>
            <th scope="row" className="py-2 pr-3 font-normal">
              {stageLabel(row.stage)}
            </th>
            <td className="px-3 py-2 text-right tabular-nums">{row.inStage}</td>
            <td className="py-2 pl-3">
              {row.reached === null ? (
                <span className="block text-right text-[var(--i-faint)]">
                  Not counted
                </span>
              ) : (
                <span className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="block h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--i-track)]"
                  >
                    <span
                      className="block h-full rounded-full bg-[var(--i-faint)]"
                      style={{
                        width: row.reached
                          ? `max(4px, ${(row.reached / most) * 100}%)`
                          : 0,
                      }}
                    />
                  </span>
                  <span className="w-6 shrink-0 text-right tabular-nums">
                    {row.reached}
                  </span>
                </span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
