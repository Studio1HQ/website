import { unstable_cache } from "next/cache";
import { selectRows } from "@/lib/supabase-server";
import { isMissingTable } from "@/lib/internal/community/data";
import {
  REFERRAL_MIGRATION_HINT,
  countsFromGa,
  signupsFromSheet,
  type ReferralCampaign,
  type ReferralLink,
} from "@/lib/internal/community/referrals";
import {
  isAnalyticsConfigured,
  runReports,
} from "@/lib/internal/google-analytics";
import { readSheetRange } from "@/lib/internal/google-sheets";
import { serviceAccount } from "@/lib/internal/google";

/**
 * Reads for Community > Referral links: the links, and the visits, register
 * clicks (Google Analytics) and sign-ups (the form's Partners tab) that came
 * through them. No session checks here; the page and actions do that.
 * Server only. Every count read fails on its own and never throws.
 */

export type LinksLoad =
  | { ok: true; rows: ReferralLink[] }
  | { ok: false; missing: boolean; message: string };

/** Every link of a campaign, newest first. */
export async function loadReferralLinks(campaign: string): Promise<LinksLoad> {
  const result = await selectRows<ReferralLink>(
    "community_referral_links",
    new URLSearchParams({
      select: "*",
      campaign: `eq.${campaign}`,
      order: "created_at.desc",
      limit: "1000",
    }),
  );
  if (result.ok) return { ok: true, rows: result.rows };
  const missing = isMissingTable(result.message);
  if (!missing) console.error(`[referrals] reading links failed: ${result.message}`);
  return {
    ok: false,
    missing,
    message: missing
      ? REFERRAL_MIGRATION_HINT
      : "Couldn't load the referral links.",
  };
}

/** One link by campaign and code (to say who already has a code). */
export async function findReferralByCode(campaign: string, code: string) {
  const result = await selectRows<ReferralLink>(
    "community_referral_links",
    new URLSearchParams({
      select: "id,partner_name,code,archived_at",
      campaign: `eq.${campaign}`,
      code: `eq.${code}`,
      limit: "1",
    }),
  );
  return result.ok ? (result.rows[0] ?? null) : null;
}

export type Visits = { visits: number; users: number; clicks: number };

export type VisitsLoad =
  | { ok: true; byCode: Record<string, Visits> }
  | { ok: false; message: string };

const equals = (fieldName: string, value: string) => ({
  filter: { fieldName, stringFilter: { matchType: "EXACT", value } },
});

const loadVisits = unstable_cache(
  async (host: string, since: string) => {
    const dimensions = [{ name: "sessionSource" }];
    const base = [equals("sessionMedium", "partner"), equals("hostName", host)];
    const dateRanges = [{ startDate: since, endDate: "today" }];
    const [sessions, clicks] = await runReports([
      {
        dateRanges,
        dimensions,
        metrics: [{ name: "sessions" }, { name: "totalUsers" }],
        dimensionFilter: { andGroup: { expressions: base } },
        limit: 1000,
      },
      {
        dateRanges,
        dimensions,
        metrics: [{ name: "eventCount" }],
        dimensionFilter: {
          andGroup: { expressions: [equals("eventName", "register_click"), ...base] },
        },
        limit: 1000,
      },
    ]);
    const visits = countsFromGa(sessions, 0);
    const users = countsFromGa(sessions, 1);
    const registerClicks = countsFromGa(clicks, 0);
    const byCode: Record<string, Visits> = {};
    for (const code of new Set([...visits.keys(), ...registerClicks.keys()])) {
      byCode[code] = {
        visits: visits.get(code) ?? 0,
        users: users.get(code) ?? 0,
        clicks: registerClicks.get(code) ?? 0,
      };
    }
    return byCode;
  },
  ["referral-links-visits"],
  { revalidate: 15 * 60 },
);

/** Visits and register clicks per code from Google Analytics; never throws. */
export async function referralVisits(
  campaign: ReferralCampaign,
): Promise<VisitsLoad> {
  if (!isAnalyticsConfigured())
    return { ok: false, message: "Google Analytics isn't connected, so visits and register clicks show as –." };
  try {
    return { ok: true, byCode: await loadVisits(campaign.host, campaign.since) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[referrals] analytics failed: ${message}`);
    return { ok: false, message: "Visits and register clicks show as – because Google Analytics couldn't be read just now." };
  }
}

export type SignupsLoad =
  | { ok: true; byCode: Record<string, number>; noCode: number; total: number }
  | { ok: false; message: string };

const loadSignups = unstable_cache(
  async (sheetId: string, range: string) => {
    const { counts, noCode, total } = signupsFromSheet(
      await readSheetRange(sheetId, range),
    );
    return { byCode: Object.fromEntries(counts), noCode, total };
  },
  ["referral-links-signups"],
  { revalidate: 5 * 60 },
);

/** Sign-ups per code from the form's Partners tab; never throws. */
export async function referralSignups(
  campaign: ReferralCampaign,
): Promise<SignupsLoad> {
  if (!serviceAccount())
    return { ok: false, message: "The Google service account isn't connected, so sign-ups show as –." };
  try {
    return { ok: true, ...(await loadSignups(campaign.sheet.id, campaign.sheet.range)) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[referrals] sign-ups failed: ${message}`);
    return { ok: false, message: "Sign-ups show as – until the dashboard can read the registration sheet's Partners tab." };
  }
}
