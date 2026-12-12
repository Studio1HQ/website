import { oneLineText } from "@/lib/internal/inbound/rules";
import {
  FIT_LEVELS,
  type CompanyFit,
  type FitLevel,
} from "@/lib/internal/inbound/schema";
import { FIT_LABELS } from "@/lib/internal/inbound/wording";

/**
 * How well a company fits what Studio1 sells (agent_fit, written by the
 * worker's fixed rule whenever it looks a company up). Pure: the row
 * mapper, the label and the Outreach list's Fit filter. The reasons come
 * from the worker, which read them off the web, so they are outside text:
 * kept as short plain lines and shown as text only.
 */

/** At most this many reasons, each at most this long (the table allows 1,200 in all). */
const REASONS_MAX = 8;
const REASON_MAX = 300;

export function isFitLevel(value: unknown): value is FitLevel {
  return (FIT_LEVELS as readonly unknown[]).includes(value);
}

/** A row of agent_fit as the pages use it; null when its level isn't one of the four. */
export function toCompanyFit(
  row: Record<string, unknown>,
): (CompanyFit & { org_id: string }) | null {
  if (!isFitLevel(row.level) || typeof row.org_id !== "string") return null;
  const reasons = (Array.isArray(row.reasons) ? row.reasons : [])
    .map((reason) => oneLineText(reason, REASON_MAX))
    .filter(Boolean)
    .slice(0, REASONS_MAX);
  return {
    org_id: row.org_id,
    level: row.level,
    reasons,
    checked_at: typeof row.checked_at === "string" ? row.checked_at : "",
  };
}

/** "Strong fit", "Good fit", "Weak fit", "Fit unclear". */
export function fitLabel(level: FitLevel) {
  return FIT_LABELS[level];
}

/** The Outreach list's Fit filter: a level, "none" for no label yet, or "" for any. */
export type FitFilter = FitLevel | "none" | "";

export const FIT_FILTERS: readonly { value: FitFilter; label: string }[] = [
  { value: "", label: "Any fit" },
  ...FIT_LEVELS.map((level) => ({ value: level, label: FIT_LABELS[level] })),
  { value: "none", label: "No label yet" },
];

export function parseFitFilter(value: string | undefined): FitFilter {
  return FIT_FILTERS.find((item) => item.value === value)?.value ?? "";
}

/** Whether a company with this fit (or none) passes the filter. */
export function matchesFit(
  fit: Pick<CompanyFit, "level"> | null | undefined,
  filter: FitFilter,
) {
  if (!filter) return true;
  if (filter === "none") return !fit;
  return fit?.level === filter;
}
