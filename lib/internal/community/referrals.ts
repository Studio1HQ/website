/**
 * Referral links for community partners: the campaigns we make them for and
 * the pure helpers behind the Community > Referral links page (codes,
 * links, and turning Google Analytics and Sheets answers into counts).
 * No server-only imports, so the tests and the browser can use it.
 */

export type ReferralCampaign = {
  key: string;
  label: string;
  /** The site a link points at, with the trailing slash. */
  site: string;
  host: string;
  /** The day the site began carrying referral codes (Analytics reads from here). */
  since: string;
  /** The sign-ups tab of the form's responses sheet: partner codes only, never the response rows. */
  sheet: { id: string; range: string };
};

export const REFERRAL_CAMPAIGNS: readonly ReferralCampaign[] = [
  {
    key: "buildathon-2026",
    label: "Buildathon 2026",
    site: "https://www.buildathon.studio1hq.com/",
    host: "www.buildathon.studio1hq.com",
    since: "2026-12-10",
    sheet: {
      id: "1JUaRQI4qk_MxygoOcweOMCIjcV53o5YkvL-sOpb2xoo",
      range: "Partners!A:B",
    },
  },
];

export const REFERRAL_MIGRATION_HINT =
  "Run supabase/migrations/20261211120000_community_referral_links.sql in Supabase to start making referral links.";

export type ReferralLink = {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
  campaign: string;
  partner_name: string;
  code: string;
  contact: string;
  notes: string;
  archived_at: string | null;
};

const CODE = /^[a-z0-9-]{2,40}$/;

/** A code the Buildathon site accepts: trimmed, lowercase, 2-40 of a-z, 0-9 and hyphens; otherwise null. */
export function cleanCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toLowerCase();
  return CODE.test(code) ? code : null;
}

/** A code from a partner's name: "React Kolkata" gives "react-kolkata". "" when too short to use. */
export function suggestCode(partnerName: string): string {
  const code = partnerName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return code.length >= 2 ? code : "";
}

export function campaignOf(key: string) {
  return REFERRAL_CAMPAIGNS.find((campaign) => campaign.key === key) ?? null;
}

/** The link a partner shares. */
export function referralLink(
  campaign: Pick<ReferralCampaign, "site">,
  code: string,
) {
  return `${campaign.site}?ref=${code}`;
}

export type Signups = {
  /** Sign-ups per partner code. */
  counts: Map<string, number>;
  /** Sign-ups that came with no code. */
  noCode: number;
  /** Every registration. */
  total: number;
};

const whole = (value: string | undefined) => {
  const number = Number((value ?? "").replace(/,/g, "").trim());
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : 0;
};

/**
 * The Partners tab's cells (A: partner code, B: sign-ups) as counts. The
 * header row and the "(no partner sign-ups yet)" row are skipped; the "No
 * partner code" and "Total registrations" rows are read apart.
 */
export function signupsFromSheet(values: string[][]): Signups {
  const counts = new Map<string, number>();
  let noCode = 0;
  let total = 0;
  values.forEach((row, index) => {
    const name = String(row[0] ?? "").trim().toLowerCase();
    if (!name) return;
    if (index === 0 && name === "partner") return;
    if (name === "(no partner sign-ups yet)") return;
    if (name === "no partner code") noCode = whole(row[1]);
    else if (name === "total registrations") total = whole(row[1]);
    else counts.set(name, (counts.get(name) ?? 0) + whole(row[1]));
  });
  return { counts, noCode, total };
}

type GaRows = {
  rows?: {
    dimensionValues?: { value?: string }[];
    metricValues?: { value?: string }[];
  }[];
};

/** A Google Analytics report by session source as numbers per code, for the metric at `metric` (default the first). */
export function countsFromGa(
  report: GaRows | undefined,
  metric = 0,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of report?.rows ?? []) {
    const source = (row.dimensionValues?.[0]?.value ?? "").trim().toLowerCase();
    if (!source) continue;
    const number = Number(row.metricValues?.[metric]?.value ?? 0) || 0;
    counts.set(source, (counts.get(source) ?? 0) + number);
  }
  return counts;
}
