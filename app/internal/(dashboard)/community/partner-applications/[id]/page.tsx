import type { Metadata } from "next";
import {
  Answers,
  RecordView,
  loadRecord,
} from "@/components/internal/section-views";
import {
  ExternalLink,
  Field,
  Fields,
  LongText,
  relativeDate,
  text,
} from "@/components/internal/ui";
import { hackathonName } from "@/lib/hackathon-forms";
import { partnerKindLabel } from "@/lib/hackathon-partner-application";

export const metadata: Metadata = { title: "Hackathon partner application" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function HackathonPartnerApplicationPage({
  params,
  searchParams,
}: Props) {
  const data = await loadRecord("partners", params, searchParams);
  const { record } = data;
  return (
    <RecordView
      sectionKey="partners"
      data={data}
      meta={[
        <span key="org" className="font-medium text-[var(--i-ink-2)]">
          {text(record.org_name)}
        </span>,
        partnerKindLabel(record.kind),
        <span key="applied" suppressHydrationWarning>
          Applied {relativeDate(record.created_at)}
        </span>,
      ]}
    >
      <Answers title="What they'd like to do together">
        <LongText value={record.message} />
      </Answers>
      <Answers title="The organisation">
        <Fields>
          <Field label="Name">{text(record.org_name)}</Field>
          <Field label="Kind of partner">{partnerKindLabel(record.kind)}</Field>
          <Field label="Event">{hackathonName(record.hackathon_slug)}</Field>
          <Field label="Audience or reach">{text(record.audience)}</Field>
          <Field label="Link" wide>
            <ExternalLink href={record.org_url} />
          </Field>
        </Fields>
      </Answers>
      <Answers title="Contact">
        <Fields>
          <Field label="Email">{text(record.email)}</Field>
          <Field label="Role">{text(record.contact_role)}</Field>
          <Field label="Phone">{text(record.phone)}</Field>
        </Fields>
      </Answers>
    </RecordView>
  );
}
