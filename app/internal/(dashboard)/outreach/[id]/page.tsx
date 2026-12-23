import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DraftsPanel } from "@/components/internal/gtm/drafts-panel";
import {
  ArrowLeft,
  ArrowSquareOut,
  PencilSimple,
} from "@/components/internal/icons";
import {
  removeOrg,
  saveOrg,
} from "@/app/internal/(dashboard)/outreach/actions";
import { getClientById } from "@/lib/internal/outreach/client-link";
import {
  formatDay,
  formatMoney,
  labelOf,
  todayKey,
} from "@/lib/internal/community/schema";
import { requireOutreach } from "@/lib/internal/outreach/access";
import {
  getOrg,
  loadActivity,
  loadContacts,
  ownerChoices,
} from "@/lib/internal/outreach/data";
import { addressee, isOpen, orgFieldsFor } from "@/lib/internal/outreach/rules";
import {
  ORG_KINDS,
  ORG_SOURCES,
  OUTREACH_MIGRATION_HINT,
} from "@/lib/internal/outreach/schema";
import {
  Card,
  CardTitle,
  ExternalLink,
  Field,
  Fields,
  Notice,
  PageHeader,
  TagChip,
  buttonClass,
  NoteText,
} from "@/components/internal/ui";
import { Owner, Stat } from "@/components/internal/community/ui";
import { ActivityLog } from "@/components/internal/outreach/activity-log";
import { AgentPanel } from "@/components/internal/outreach/agent-panel";
import { ContactList } from "@/components/internal/outreach/contact-list";
import { ConvertButton } from "@/components/internal/outreach/convert-button";
import { WatchedMark } from "@/components/internal/outreach/gtm-marks";
import { MoveToInboundButton } from "@/components/internal/inbound/move-to-inbound-button";
import {
  canMoveToInbound,
  eventFitsCompany,
  isProspect,
} from "@/lib/internal/inbound/rules";
import { getAgentSettings } from "@/lib/internal/inbound/data";
import { loadProspectPanel } from "@/lib/internal/gtm/prospects";
import { whyNowByCompany } from "@/lib/internal/gtm/signals";
import { watchProblem } from "@/lib/internal/gtm/watch";
import { canSeeInbound, canSeeMoney } from "@/lib/internal/session";
import { FieldDialog } from "@/components/internal/outreach/field-dialog";
import {
  OrgLogo,
  PriorityPill,
} from "@/components/internal/outreach/org-marks";
import { StageSelect } from "@/components/internal/outreach/stage-select";
import { cn } from "@/lib/utils";

const PATH = "/outreach";

/**
 * One screen from xl (1280 wide and up, so a 1440×900 window): the header
 * and the four numbers on top, and the columns take the rest of the
 * height, each list scrolling inside its card. 7.5rem is the dashboard
 * frame's own margins and padding. Narrower windows stack and the page
 * scrolls.
 */
const ONE_SCREEN = "xl:h-[clamp(34rem,calc(100dvh-7.5rem),60rem)]";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  // The title is data too: check who's asking before reading the record.
  const [, { id }] = await Promise.all([requireOutreach(), params]);
  const org = await getOrg(id);
  return { title: org && org !== "error" ? org.name : "Outreach" };
}

export default async function OutreachOrgPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [staff, { id }] = await Promise.all([requireOutreach(), params]);
  const org = await getOrg(id);
  if (org === "error")
    return <Notice tone="warning">{OUTREACH_MIGRATION_HINT}</Notice>;
  if (!org) notFound();
  const today = todayKey();
  // The agent's GTM work is for client prospects only (isProspect).
  const prospect = isProspect(org);
  // The column is read with "*": undefined means the GTM migration hasn't run.
  const watchReady = org.watch !== undefined;
  const [contacts, activity, owners, client, panel, settings] =
    await Promise.all([
      loadContacts(org.id),
      loadActivity(org.id),
      ownerChoices(),
      org.client_id ? getClientById(org.client_id) : Promise.resolve(null),
      prospect ? loadProspectPanel(org.id, watchReady) : Promise.resolve(null),
      prospect ? getAgentSettings() : Promise.resolve(null),
    ]);
  const open = isOpen(org.stage);
  const people = contacts.ok ? contacts.rows : [];
  // A researched lead: its reason and way in sit at the top of Details.
  const researched = Boolean(
    org.why_fit ||
    org.warm_path ||
    org.conflict ||
    org.funding ||
    org.signal_url ||
    org.priority,
  );
  const isFounder = canSeeMoney(staff);

  let agent = null;
  if (panel && settings) {
    const whyNow = panel.signals.ok
      ? {
          ok: true as const,
          value: whyNowByCompany(panel.signals.value).get(org.id) ?? null,
        }
      : panel.signals;
    const lastCheck = panel.events.ok
      ? (panel.events.value.find((event) => event.kind === "signal_check")
          ?.created_at ?? null)
      : null;
    const blocked = eventFitsCompany("prospect_kit", org)
      ? null
      : "The agent works on a prospect only at Lead, Contacted, Replied or Not now.";
    agent = (
      <AgentPanel
        orgId={org.id}
        fit={panel.fit}
        whyNow={whyNow}
        events={panel.events}
        files={panel.files}
        blocked={blocked}
        watch={{
          ready: watchReady,
          on: org.watch === true,
          problem:
            panel.watched === null
              ? "Couldn't count the watch list just now."
              : watchProblem(org, panel.watched),
          everyDays: settings.watch.every_days,
          dailyOn: settings.watch.enabled,
          lastCheck,
        }}
        isFounder={isFounder}
        className="xl:flex-1"
      />
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-col", ONE_SCREEN)}>
      <PageHeader
        eyebrow={
          <Link
            href={PATH}
            className="inline-flex items-center gap-1 hover:text-[var(--i-ink)]"
          >
            <ArrowLeft size={13} /> Outreach
          </Link>
        }
        title={
          <span className="flex min-w-0 items-center gap-3">
            <OrgLogo org={org} size={32} />
            <span className="min-w-0 truncate">{org.name}</span>
            <WatchedMark
              watched={org.watch}
              className="text-[13px] font-normal"
            />
          </span>
        }
        description={[
          labelOf(ORG_KINDS, org.kind),
          org.about,
          org.interest,
          org.stage === "lost" && org.lost_reason
            ? `Lost: ${org.lost_reason}`
            : org.next_step
              ? `Next: ${org.next_step}`
              : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            <StageSelect id={org.id} value={org.stage} name={org.name} />
            {client ? (
              <Link
                href={`/clients/${client.slug}`}
                className={buttonClass("secondary")}
              >
                <ArrowSquareOut size={14} /> Open the client
              </Link>
            ) : org.stage === "won" &&
              !org.client_id &&
              staff.clients === "manager" ? (
              // Adding a client needs Clients manager access (see convertToClient).
              <ConvertButton id={org.id} name={org.name} />
            ) : null}
            {canSeeInbound(staff) && canMoveToInbound(org) ? (
              // Inbound's own action (moveToInbound): needs both areas.
              <MoveToInboundButton id={org.id} name={org.name} />
            ) : null}
            <FieldDialog
              fields={orgFieldsFor(org.source)}
              noun="organisation"
              record={org}
              owners={owners}
              save={saveOrg.bind(null, org.id)}
              remove={removeOrg.bind(null, org.id)}
              deleteNote="Its contacts and everything logged here go with it."
              deletedHref={PATH}
              trigger={
                <button type="button" className={buttonClass("primary")}>
                  <PencilSimple size={14} /> Edit
                </button>
              }
            />
          </>
        }
      />

      {!contacts.ok || !activity.ok ? (
        <div className="mb-4 shrink-0">
          <Notice tone="warning">
            Some of this page couldn&apos;t be loaded, so contacts or log
            entries may be missing. Reload in a minute.
          </Notice>
        </div>
      ) : null}

      <div className="mb-4 grid shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Follow up"
          value={org.follow_up_on ? formatDay(org.follow_up_on, today) : "—"}
          note={
            !open
              ? "Closed, nothing to chase"
              : org.follow_up_on
                ? org.follow_up_on <= today
                  ? "Due now"
                  : "Set"
                : "No date set: log an entry to set one"
          }
          accent={
            open && Boolean(org.follow_up_on && org.follow_up_on <= today)
          }
        />
        <Stat
          label="Last contact"
          value={
            org.last_contact_on ? formatDay(org.last_contact_on, today) : "—"
          }
          note={`${activity.ok ? activity.rows.length : 0} logged`}
        />
        <Stat
          label="Rough value a month"
          value={
            org.est_value !== null
              ? formatMoney(org.est_value, org.currency)
              : "—"
          }
          note="A guess, for sorting what matters"
        />
        <Stat
          label={open ? "In the pipeline since" : "Closed"}
          value={formatDay(
            open ? todayKey(new Date(org.created_at)) : org.closed_on,
            today,
          )}
          note={labelOf(ORG_SOURCES, org.source)}
        />
      </div>

      {/* From lg: the log on the left. A prospect's Agent column sits beside
          it, and Contacts and Details under the Agent (lg) or beside it (xl). */}
      <div
        className={cn(
          "grid min-h-0 gap-4 xl:flex-1 xl:grid-rows-[minmax(0,1fr)]",
          agent
            ? "lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_21rem_19rem]"
            : "lg:grid-cols-[minmax(0,1fr)_22rem]",
        )}
      >
        <ActivityLog
          orgId={org.id}
          items={activity.ok ? activity.rows : []}
          contacts={people.map((contact) => ({
            id: contact.id,
            name: contact.name,
          }))}
          followUpOn={org.follow_up_on}
          open={open}
          className={cn(
            "min-w-0 max-xl:max-h-[48rem]",
            agent && "lg:row-span-2 xl:row-span-1",
          )}
        />
        {agent ? (
          <div className="flex min-h-0 min-w-0 flex-col gap-4">
            {agent}
            {/* The agent's drafts for this company: nothing at all when
                there are none (or before the GTM migration has run). */}
            <Suspense fallback={null}>
              <DraftsPanel
                orgId={org.id}
                canDecide={isFounder}
                // The person the agent's message greets (addressee, as the
                // prospect kit chose), never one who asked not to be contacted.
                contactEmail={addressee(people)?.email ?? null}
              />
            </Suspense>
          </div>
        ) : null}
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-col gap-4",
            agent && "lg:col-start-2 xl:col-start-3 xl:row-start-1",
          )}
        >
          <ContactList
            orgId={org.id}
            contacts={people}
            className="max-xl:max-h-[28rem] xl:max-h-[45%] xl:shrink-0"
          />
          <Card className="flex min-h-0 flex-col xl:flex-1">
            <CardTitle
              action={
                org.priority ? <PriorityPill priority={org.priority} /> : null
              }
            >
              Details
            </CardTitle>
            <div className="internal-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4 pt-1">
              {org.conflict ? (
                <Notice tone="warning">
                  <span className="font-medium">{org.conflict}.</span> Close to
                  a Studio1 client: check with them before anyone reaches out.
                </Notice>
              ) : null}
              {researched ? (
                <Fields>
                  <Field label="Why they fit" wide>
                    {org.why_fit ? (
                      <>
                        <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {org.why_fit}
                        </span>
                        {org.signal_url ? (
                          <span className="mt-1 block">
                            <ExternalLink
                              href={org.signal_url}
                              className="text-[12.5px]"
                            />
                          </span>
                        ) : null}
                      </>
                    ) : org.signal_url ? (
                      <ExternalLink href={org.signal_url} />
                    ) : null}
                  </Field>
                  <Field label="Warm path" wide>
                    {org.warm_path ? (
                      <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {org.warm_path}
                      </span>
                    ) : null}
                  </Field>
                  <Field label="What they do">{org.about}</Field>
                  <Field label="Funding">{org.funding}</Field>
                </Fields>
              ) : null}
              <Fields>
                <Field label="Owner">
                  {org.owner ? <Owner owner={org.owner} /> : null}
                </Field>
                <Field label="How it started">
                  {labelOf(ORG_SOURCES, org.source)}
                </Field>
                <Field label="Website" wide>
                  {org.website ? <ExternalLink href={org.website} /> : null}
                </Field>
                <Field label="Interested in" wide>
                  {org.interest}
                </Field>
                <Field label="Next step" wide>
                  {org.next_step}
                </Field>
                {org.stage === "lost" ? (
                  <Field label="Why it was lost" wide>
                    {org.lost_reason}
                  </Field>
                ) : null}
                {org.tags.length ? (
                  <Field label="Tags" wide>
                    <span className="flex flex-wrap gap-1">
                      {org.tags.map((tag) => (
                        <TagChip key={tag} tag={tag} />
                      ))}
                    </span>
                  </Field>
                ) : null}
                {org.notes ? (
                  <Field label="Notes" wide>
                    <NoteText value={org.notes} />
                  </Field>
                ) : null}
              </Fields>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
