import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { redirect } from "next/navigation";
import { ArrowsClockwise, CalendarBlank, Lightning } from "@/components/internal/icons";
import {
  DEFAULT_CALL_URL,
  SAMPLE_VARS,
  TEMPLATE_GROUPS,
  fillTemplate,
  reasonFor,
  renderEmail,
  senderName,
  templatesFor,
  unfilledParts,
  type FormKey,
} from "@/lib/internal/email-templates";
import { mailAccess } from "@/lib/internal/mail/access";
import { MAIL_STARTERS, type MailStarter } from "@/lib/internal/mail/schema";
import { isMailerConfigured } from "@/lib/mailer";
import { TestSendButton } from "@/components/internal/test-send-button";
import { SECTIONS, sectionAccess, statusLabel } from "@/lib/internal/sections";
import { homeFor, requireMember } from "@/lib/internal/session";
import { cn } from "@/lib/utils";
import { Card, PageHeader, StatusBadge } from "@/components/internal/ui";

export const metadata: Metadata = { title: "Email templates" };

const PIPELINES: FormKey[] = ["jobs", "cohort", "hackathons", "campus", "waitlist", "partners"];

/** Mail's campaign starters, one tab for each group. */
const MAIL_TABS: { key: string; group: MailStarter["group"]; heading: string }[] = [
  { key: "new-years-hack", group: "New Year's Hack", heading: "New Year's Hack 2027" },
  { key: "buildathon", group: "Buildathon", heading: "Buildathon 2026" },
  { key: "events", group: "Any event", heading: "Any hackathon or event" },
];

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Every email the dashboard and the forms send, previewed with sample details. */
export default async function TemplatesPage({ searchParams }: Props) {
  const staff = await requireMember();
  // Only the pipelines this person works on: hiring staff see job and cohort
  // emails, community staff the hackathon ones.
  const pipelines = PIPELINES.filter((key) => sectionAccess(staff, SECTIONS[key]));
  // The hackathon and Any event tabs show Mail's campaign starters, to anyone who can open Mail.
  const mail = mailAccess(staff) !== null;
  if (!pipelines.length && !mail) redirect(homeFor(staff));
  const params = await searchParams;
  const asked = MAIL_TABS.find((tab) => tab.key === params.for);
  const onMail = mail && (asked !== undefined || !pipelines.length);
  const mailTab = asked ?? MAIL_TABS[0];
  const pipeline = pipelines.find((key) => key === params.for) ?? pipelines[0];
  const tabs = [
    ...pipelines.map((key) => ({ key: key as string, label: SECTIONS[key].nav, current: !onMail && key === pipeline })),
    ...(mail
      ? MAIL_TABS.map((tab) => ({ key: tab.key, label: tab.group as string, current: onMail && tab === mailTab }))
      : []),
  ];

  const header = (
    <PageHeader
      eyebrow="Mail"
      title="Email templates"
      description="What each email looks like, filled in with sample details. Send them from the Email button on any entry, and the hackathon and event ones as a campaign from Mail. Everything stays editable before it goes."
    />
  );
  const nav = (
    <nav aria-label="Pipeline" className="mb-5 flex gap-1 overflow-x-auto">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={`/templates?for=${tab.key}`}
          aria-current={tab.current ? "page" : undefined}
          className={cn(
            "inline-flex h-8 shrink-0 items-center rounded-lg px-3 text-[13px] transition-colors",
            tab.current
              ? "bg-[var(--i-panel)] font-medium shadow-[var(--i-shadow)] ring-1 ring-[var(--i-line)]"
              : "text-[var(--i-muted)] hover:bg-[var(--i-hover)] hover:text-[var(--i-ink)]",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );

  if (onMail) {
    const starters = MAIL_STARTERS.filter((starter) => starter.group === mailTab.group);
    const chosen = starters.find((starter) => starter.key === params.t) ?? starters[0];
    const toFill = [...new Set(unfilledParts(`${chosen.subject}\n${chosen.body}`))];
    const { html } = renderEmail({
      body: fillTemplate(chosen.body, { first_name: "Priya", program: "Buildathon 2026", sender: senderName(staff.email) }),
      reason: chosen.reason,
      unsubscribeUrl: "#",
      banner: chosen.banner,
      section: chosen.section,
      assetBase: "",
    });
    return (
      <>
        {header}
        {nav}
        <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card className="p-2 max-lg:flex max-lg:gap-1 max-lg:overflow-x-auto max-lg:p-1.5">
            <p className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)] max-lg:hidden">
              {mailTab.heading}
            </p>
            {starters.map((starter) => {
              const active = starter.key === chosen.key;
              return (
                <Link
                  key={starter.key}
                  href={`/templates?for=${mailTab.key}&t=${starter.key}`}
                  scroll={false}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex items-center rounded-lg px-2.5 py-2 text-[13px] transition-colors max-lg:shrink-0 max-lg:whitespace-nowrap",
                    active ? "bg-[var(--i-ink)] font-medium text-[var(--i-panel)]" : "hover:bg-[var(--i-hover)]",
                  )}
                >
                  <span className="truncate">{starter.label}</span>
                </Link>
              );
            })}
          </Card>

          <Card>
            <div className="space-y-2 border-b border-[var(--i-line)] px-4 py-4 sm:px-5">
              <p className="text-[12px] text-[var(--i-muted)]">Subject</p>
              <p className="text-[15px] font-medium">{chosen.subject}</p>
              <p className="pt-1 text-[12px] text-[var(--i-muted)]">
                Send it from{" "}
                <Link href="/mail" className="underline underline-offset-2 hover:text-[var(--i-ink)]">
                  Mail
                </Link>
                : New campaign, then start from &ldquo;{chosen.label}&rdquo;. {chosen.sameAs.length ? "Nobody gets it twice." : "Nobody gets it twice from one campaign."}
                {toFill.length ? ` Fill in first: ${toFill.map((part) => `[${part}]`).join(", ")}.` : ""}
              </p>
            </div>
            <div className="bg-[var(--i-sunken)] p-2 sm:p-5">
              <iframe
                title={`Preview: ${chosen.label}`}
                srcDoc={html}
                sandbox=""
                className="h-[720px] w-full rounded-xl border border-[var(--i-line)] bg-[#f4efe7] sm:h-[900px]"
              />
            </div>
          </Card>
        </div>
      </>
    );
  }

  const items = templatesFor(pipeline);
  const selected = items.find((item) => item.key === params.t) ?? items[0];
  const vars = {
    ...SAMPLE_VARS[pipeline],
    sender: selected.automatic ? "The Studio1 team" : senderName(staff.email),
  };
  const { html } = renderEmail({
    body: fillTemplate(selected.body || "Hi {first_name},\n\n(Your message.)\n\n{sender}\nStudio1", vars),
    call: selected.call ? { label: "Book a call", url: DEFAULT_CALL_URL } : null,
    reason: reasonFor(pipeline, vars.program),
    unsubscribeUrl: "#",
    banner: { pipeline, template: selected.key },
    program: vars.program,
    assetBase: "",
  });
  const groups = ["Automatic", ...TEMPLATE_GROUPS];

  return (
    <>
      {header}
      {nav}

      <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* Phones: one row of pills that scrolls sideways, so the preview stays near the top. */}
        <Card className="p-2 max-lg:flex max-lg:gap-1 max-lg:overflow-x-auto max-lg:p-1.5">
          {groups.map((group) => {
            const list = items.filter((item) => item.group === group);
            if (!list.length) return null;
            return (
              <div key={group} className="mb-1 last:mb-0 max-lg:contents">
                <p className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)] max-lg:hidden">
                  {group}
                </p>
                {list.map((item) => {
                  const active = item.key === selected.key;
                  return (
                    <Link
                      key={item.key}
                      href={`/templates?for=${pipeline}&t=${item.key}`}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors max-lg:shrink-0 max-lg:whitespace-nowrap",
                        active ? "bg-[var(--i-ink)] font-medium text-[var(--i-panel)]" : "hover:bg-[var(--i-hover)]",
                      )}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.call ? (
                        <CalendarBlank size={14} className={active ? "opacity-80" : "text-[var(--i-faint)]"} aria-label="Has a Book a call button" />
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </Card>

        <Card>
          <div className="space-y-2 border-b border-[var(--i-line)] px-4 py-4 sm:px-5">
            <p className="text-[12px] text-[var(--i-muted)]">Subject</p>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-[15px] font-medium">{fillTemplate(selected.subject || "(You write the subject.)", vars)}</p>
              {sectionAccess(staff, SECTIONS[pipeline]) === "edit" ? (
                <TestSendButton pipeline={pipeline} template={selected.key} to={staff.email} ready={isMailerConfigured()} />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[12px] text-[var(--i-muted)]">
              {selected.automatic ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--i-sunken)] px-2 py-0.5 ring-1 ring-inset ring-[var(--i-line)]">
                  <Lightning size={12} /> Sent automatically when the form is submitted
                </span>
              ) : null}
              {selected.status ? (
                <span className="inline-flex items-center gap-1.5">
                  <ArrowsClockwise size={12} /> Offers to move the entry to <StatusBadge status={selected.status} />
                </span>
              ) : null}
              {selected.call ? (
                <span className="inline-flex items-center gap-1">
                  <CalendarBlank size={12} /> Book a call button ({DEFAULT_CALL_URL.replace("https://", "")})
                </span>
              ) : null}
              {!selected.automatic && !selected.status && !selected.call ? <span>No status change</span> : null}
            </div>
          </div>
          <div className="bg-[var(--i-sunken)] p-2 sm:p-5">
            <iframe
              title={`Preview: ${selected.label}`}
              srcDoc={html}
              sandbox=""
              className="h-[720px] w-full rounded-xl border border-[var(--i-line)] bg-[#f4efe7] sm:h-[900px]"
            />
          </div>
          {selected.status ? (
            <p className="px-5 pb-4 pt-3 text-[12px] text-[var(--i-faint)]">
              Sending it can also set the status to {statusLabel(selected.status)}, if you leave that box ticked.
            </p>
          ) : null}
        </Card>
      </div>
    </>
  );
}
