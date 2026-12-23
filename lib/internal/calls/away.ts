import { listDays } from "@/lib/internal/team/attendance";

/** Who's off each day: whole days and half days, for the calls they'd be on. */
export type AwayByDay = Record<string, { email: string; half: boolean }[]>;

/**
 * Leave from attendance between two days, by day, so a call can say who
 * won't be there. Only that someone is away (and whether for half the
 * day), never the kind of leave. Empty when attendance can't be read.
 */
export async function awayByDay(from: string, to: string): Promise<AwayByDay> {
  const result = await listDays({ from, to });
  if (!result.ok) return {};
  const out: AwayByDay = {};
  for (const row of result.days) {
    if (row.kind !== "leave" && row.kind !== "half_day") continue;
    (out[row.day] ??= []).push({ email: row.email.toLowerCase(), half: row.kind === "half_day" });
  }
  return out;
}
