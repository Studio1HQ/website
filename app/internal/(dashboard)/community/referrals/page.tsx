import type { Metadata } from "next";
import { ShareNetwork } from "@/components/internal/icons";
import { requireCommunity } from "@/lib/internal/session";
import {
  loadReferralLinks,
  referralSignups,
  referralVisits,
} from "@/lib/internal/community/referrals-data";
import {
  REFERRAL_CAMPAIGNS,
  referralLink,
} from "@/lib/internal/community/referrals";
import { istDay } from "@/lib/internal/community/report";
import { formatDay } from "@/lib/internal/community/schema";
import { one } from "@/lib/internal/community/stats";
import { Card, EmptyState, PageHeader } from "@/components/internal/ui";
import { MigrationNotice } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import {
  NewReferralButton,
  ReferralTable,
  type ReferralRow,
} from "@/components/internal/community/referral-links";

export const metadata: Metadata = { title: "Referral links" };

/** A code's own entry only, so a code like "constructor" never reads an inherited property. */
const own = <T,>(record: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined;

export default async function ReferralLinksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireCommunity(), searchParams]);
  const canEdit = staff.community === "manager";
  const campaign = REFERRAL_CAMPAIGNS[0];
  const archived = one(params.show) === "archived";

  const header = (
    <PageHeader
      eyebrow="Community"
      title="Referral links"
      description="Give each community partner its own link to the Buildathon site. Visits come from Google Analytics; sign-ups from the registration form's Referral code."
      actions={canEdit ? <NewReferralButton campaign={campaign.key} /> : null}
    />
  );

  const [links, visits, signups] = await Promise.all([
    loadReferralLinks(campaign.key),
    referralVisits(campaign),
    referralSignups(campaign),
  ]);
  if (!links.ok) {
    return (
      <>
        {header}
        <MigrationNotice message={links.message} />
      </>
    );
  }

  const shown = links.rows.filter(
    (link) => Boolean(link.archived_at) === archived,
  );
  const rows: ReferralRow[] = shown.map((link) => ({
    id: link.id,
    partner_name: link.partner_name,
    contact: link.contact,
    notes: link.notes,
    code: link.code,
    url: referralLink(campaign, link.code),
    archived: Boolean(link.archived_at),
    added: formatDay(istDay(link.created_at)),
    by: (link.created_by ?? "").split("@")[0],
    visits: visits.ok ? (own(visits.byCode, link.code)?.visits ?? 0) : null,
    clicks: visits.ok ? (own(visits.byCode, link.code)?.clicks ?? 0) : null,
    signups: signups.ok ? (own(signups.byCode, link.code) ?? 0) : null,
  }));

  const notes = [
    !visits.ok ? visits.message : null,
    !signups.ok ? signups.message : null,
  ].filter((note): note is string => note !== null);

  return (
    <>
      {header}
      <div className="mb-3 flex items-center gap-2">
        <FilterDropdown
          label="Show"
          always
          items={[
            {
              key: "active",
              label: "Active",
              href: "/community/referrals",
              on: !archived,
            },
            {
              key: "archived",
              label: "Archived",
              href: "/community/referrals?show=archived",
              on: archived,
            },
          ]}
        />
      </div>
      {notes.map((note) => (
        <p
          key={note}
          className="mb-2 text-[12px] leading-snug text-[var(--i-muted)]"
        >
          {note}
        </p>
      ))}
      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={<ShareNetwork size={20} />}
            title={archived ? "No archived links" : "No referral links yet"}
            action={
              !archived && canEdit ? (
                <NewReferralButton campaign={campaign.key} />
              ) : undefined
            }
          >
            {archived
              ? "Links you archive show up here, and can be restored."
              : "A referral link is a partner's own address for the Buildathon site. Everyone who comes through it, and signs up, is counted for that partner."}
          </EmptyState>
        ) : (
          <ReferralTable
            rows={rows}
            campaign={campaign.key}
            canEdit={canEdit}
          />
        )}
      </Card>
      {signups.ok ? (
        <p className="mt-3 text-[12.5px] text-[var(--i-muted)]">
          Without a code: {signups.noCode.toLocaleString("en-IN")} · Total
          registrations: {signups.total.toLocaleString("en-IN")}
        </p>
      ) : null}
    </>
  );
}
