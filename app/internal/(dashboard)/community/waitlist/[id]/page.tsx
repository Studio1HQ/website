import type { Metadata } from "next";
import {
  Answers,
  RecordView,
  loadRecord,
} from "@/components/internal/section-views";
import { Field, Fields, relativeDate, text } from "@/components/internal/ui";
import { hackathonName } from "@/lib/hackathon-forms";

export const metadata: Metadata = { title: "Hackathon waitlist entry" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const ROLES: Record<string, string> = {
  student: "Student",
  professional: "Professional",
  other: "Other",
};

export default async function HackathonWaitlistEntryPage({
  params,
  searchParams,
}: Props) {
  const data = await loadRecord("waitlist", params, searchParams);
  const { record } = data;
  return (
    <RecordView
      sectionKey="waitlist"
      data={data}
      meta={[
        <span key="event" className="font-medium text-[var(--i-ink-2)]">
          {hackathonName(record.hackathon_slug)}
        </span>,
        ROLES[text(record.role)] ?? text(record.role),
        <span key="joined" suppressHydrationWarning>
          Joined {relativeDate(record.created_at)}
        </span>,
      ]}
    >
      <Answers title="On the waitlist">
        <Fields>
          <Field label="Event">{hackathonName(record.hackathon_slug)}</Field>
          <Field label="Role">{ROLES[text(record.role)] ?? text(record.role)}</Field>
          <Field label="College or company">{text(record.organisation)}</Field>
          <Field label="City">{text(record.city)}</Field>
          <Field label="Joined from">{text(record.source)}</Field>
          <Field label="Referral code">{text(record.ref)}</Field>
        </Fields>
      </Answers>
      <Answers title="Contact">
        <Fields>
          <Field label="Email">{text(record.email)}</Field>
        </Fields>
      </Answers>
    </RecordView>
  );
}
