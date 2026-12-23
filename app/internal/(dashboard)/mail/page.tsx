import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { EnvelopeSimple } from "@/components/internal/icons";
import { Card, EmptyState, PageHeader } from "@/components/internal/ui";
import { MigrationNotice } from "@/components/internal/community/ui";
import { NewCampaignButton } from "@/components/internal/mail/new-campaign-button";
import { requireMail } from "@/lib/internal/mail/access";
import {
  MONTHLY_EMAILS,
  emailsThisMonth,
  loadCampaigns,
  loadTags,
} from "@/lib/internal/mail/data";
import {
  MAIL_MIGRATION_HINT,
  statusLabel,
  type MailCampaign,
} from "@/lib/internal/mail/schema";
import { isMissingTable } from "@/lib/internal/community/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Campaigns" };

const when = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});
const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Kolkata",
});

function dateOf(campaign: MailCampaign, status: string) {
  if (status === "Scheduled" && campaign.scheduled_for)
    return `${when.format(new Date(campaign.scheduled_for))} IST`;
  const value = campaign.finished_at ?? campaign.started_at;
  return value ? day.format(new Date(value)) : "";
}

export default async function CampaignsPage() {
  const staff = await requireMail();
  const canSend = staff.mail === "send";
  const [campaigns, tags, month] = await Promise.all([
    loadCampaigns(),
    loadTags(),
    emailsThisMonth(),
  ]);
  const tagOptions = tags.ok ? tags.rows : [];

  if (!campaigns.ok) {
    return (
      <>
        <PageHeader title="Campaigns" />
        <MigrationNotice
          message={
            isMissingTable(campaigns.message)
              ? MAIL_MIGRATION_HINT
              : campaigns.message
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Campaigns"
        actions={canSend ? <NewCampaignButton tags={tagOptions} /> : null}
      />
      {month !== null ? (
        <p className="-mt-3 mb-4 text-[13px] text-[var(--i-muted)]">
          Emails sent in the last 30 days: {month.toLocaleString("en-IN")} of{" "}
          {MONTHLY_EMAILS.toLocaleString("en-IN")}
        </p>
      ) : null}
      <Card className="overflow-hidden p-0">
        {campaigns.rows.length === 0 ? (
          <EmptyState
            icon={<EnvelopeSimple size={20} />}
            title="No campaigns yet"
            action={
              canSend ? <NewCampaignButton tags={tagOptions} /> : undefined
            }
          >
            A campaign is one email, written once and sent to everyone with the
            tags you pick. Nobody gets it twice, and people who unsubscribed are
            left out.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--i-line)] text-[12px] text-[var(--i-muted)] [&>th]:whitespace-nowrap [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
                  <th>Name</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Sent by</th>
                </tr>
              </thead>
              <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-4 [&>tr>td]:py-2.5 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
                {campaigns.rows.map((campaign) => {
                  const status = statusLabel(
                    campaign.status,
                    campaign.scheduled_for,
                  );
                  const by =
                    campaign.sent_by ??
                    (campaign.status === "draft" ? campaign.created_by : "") ??
                    "";
                  return (
                    <tr
                      key={campaign.id}
                      className="align-middle transition-colors hover:bg-[var(--i-hover)]"
                    >
                      <td className="max-w-[18rem]">
                        <Link
                          href={`/mail/campaigns/${campaign.id}`}
                          className="block truncate font-medium hover:text-[var(--i-accent-text)]"
                        >
                          {campaign.name}
                        </Link>
                        <span className="block truncate text-[12px] text-[var(--i-muted)]">
                          {campaign.subject}
                        </span>
                      </td>
                      <td className="max-w-[16rem] truncate text-[var(--i-ink-2)]">
                        {campaign.tags.join(", ") || "No tags yet"}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset",
                            status === "Draft"
                              ? "bg-[var(--i-sunken)] text-[var(--i-muted)] ring-[var(--i-line)]"
                              : status === "Sent"
                                ? "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/25"
                                : "bg-amber-50 text-amber-900 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/25",
                          )}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-[var(--i-muted)]">
                        {dateOf(campaign, status)}
                      </td>
                      <td className="whitespace-nowrap text-[var(--i-muted)]">
                        {by.split("@")[0]}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
