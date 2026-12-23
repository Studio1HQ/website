import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { notFound } from "next/navigation";
import { Card, Notice, PageHeader } from "@/components/internal/ui";
import { MigrationNotice } from "@/components/internal/community/ui";
import { CampaignEditor } from "@/components/internal/mail/campaign-editor";
import { CampaignResults } from "@/components/internal/mail/campaign-results";
import { isUuid } from "@/lib/internal/community/clean";
import { isMissingTable } from "@/lib/internal/community/data";
import { senderName } from "@/lib/internal/email-templates";
import { requireMail } from "@/lib/internal/mail/access";
import {
  campaignResults,
  loadCampaign,
  loadTags,
} from "@/lib/internal/mail/data";
import { MAIL_MIGRATION_HINT, statusLabel } from "@/lib/internal/mail/schema";

export const metadata: Metadata = { title: "Campaign" };

export default async function CampaignPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, staff] = await Promise.all([params, requireMail()]);
  if (!isUuid(id)) notFound();
  const loaded = await loadCampaign(id);
  const back = <Link href="/mail">Campaigns</Link>;
  if (!loaded.ok) {
    return (
      <>
        <PageHeader eyebrow={back} title="Campaign" />
        <MigrationNotice
          message={
            isMissingTable(loaded.message)
              ? MAIL_MIGRATION_HINT
              : loaded.message
          }
        />
      </>
    );
  }
  const campaign = loaded.campaign;
  if (!campaign) notFound();
  const canSend = staff.mail === "send";
  const sender = senderName(staff.email);
  const label = statusLabel(campaign.status, campaign.scheduled_for);

  if (campaign.status === "draft" && canSend) {
    const tags = await loadTags();
    return (
      <>
        <PageHeader
          eyebrow={back}
          title={campaign.name}
          description="Draft. Nothing is sent until you press Send."
        />
        <CampaignEditor
          campaign={campaign}
          tags={tags.ok ? tags.rows : []}
          sender={sender}
        />
      </>
    );
  }

  const results = await campaignResults(campaign);
  return (
    <>
      <PageHeader
        eyebrow={back}
        title={campaign.name}
        description={`${label} · sent to people tagged ${campaign.tags.join(", ") || "nothing yet"}${campaign.exclude_tags.length ? `, leaving out ${campaign.exclude_tags.join(", ")}` : ""}.`}
      />
      {results.ok ? (
        <CampaignResults
          campaign={campaign}
          totals={results.totals}
          rows={results.rows}
          canSend={canSend}
          sender={sender}
        />
      ) : (
        <Card className="p-4">
          <Notice tone="warning">
            Couldn&apos;t load the results. Reload in a minute.
          </Notice>
        </Card>
      )}
    </>
  );
}
