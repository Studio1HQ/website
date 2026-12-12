import type { Metadata } from "next";
import { ApprovalsView } from "@/components/internal/gtm/approvals-view";
import { FilesToApprove } from "@/components/internal/gtm/files-to-approve";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { Notice, PageHeader } from "@/components/internal/ui";
import { listDrafts, listFilesToApprove } from "@/lib/internal/gtm/drafts";
import {
  DRAFT_CHANNELS,
  DRAFT_CHANNEL_LABELS,
  DRAFT_KINDS,
  DRAFT_KIND_LABELS,
  DRAFT_STATUSES,
  DRAFT_STATUS_LABELS,
  draftFiltersHref,
  parseDraftFilters,
  type DraftFilters,
} from "@/lib/internal/gtm/drafts-shared";
import { requireOwner } from "@/lib/internal/session";

export const metadata: Metadata = { title: "Approvals" };

const BASE = "/gtm/approvals";

/**
 * Every message the agent wrote for someone outside, waiting for a founder
 * (or approved, or dropped: the Status filter), newest first, and the
 * files waiting to be approved to send. The founders only: anyone else is
 * sent back before anything is read. One screen from lg: the list and the
 * files on the left, the open draft beside them; below lg a draft opens
 * over the list. Nothing is sent from here.
 */
export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [, params] = await Promise.all([requireOwner(), searchParams]);
  const filters = parseDraftFilters(params);
  const [drafts, files] = await Promise.all([
    listDrafts(filters),
    listFilesToApprove(),
  ]);

  const header = (
    <PageHeader
      title="Approvals"
      description="Messages and files the agent made for people outside. Nothing is sent from here: approve a message, then copy it or open it in your own mail."
    />
  );
  if (!drafts.ok)
    return (
      <>
        {header}
        <Notice tone={drafts.missing ? "warning" : "error"}>
          {drafts.message}
        </Notice>
      </>
    );

  const href = (next: Partial<DraftFilters>) =>
    draftFiltersHref(BASE, { ...filters, ...next });
  return (
    <>
      {header}
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
        <FilterDropdown
          label="Status"
          always
          items={DRAFT_STATUSES.map((status) => ({
            key: status,
            label: DRAFT_STATUS_LABELS[status],
            href: href({ status }),
            on: filters.status === status,
          }))}
        />
        <FilterDropdown
          label="Kind"
          items={[
            {
              key: "all",
              label: "Every kind",
              href: href({ kind: "" }),
              on: !filters.kind,
            },
            ...DRAFT_KINDS.map((kind) => ({
              key: kind,
              label: DRAFT_KIND_LABELS[kind],
              href: href({ kind }),
              on: filters.kind === kind,
            })),
          ]}
        />
        <FilterDropdown
          label="Channel"
          items={[
            {
              key: "all",
              label: "Every channel",
              href: href({ channel: "" }),
              on: !filters.channel,
            },
            ...DRAFT_CHANNELS.map((channel) => ({
              key: channel,
              label: DRAFT_CHANNEL_LABELS[channel],
              href: href({ channel }),
              on: filters.channel === channel,
            })),
          ]}
        />
        <span className="px-1 text-[12.5px] tabular-nums text-[var(--i-muted)]">
          {drafts.value.length === 1
            ? "1 draft"
            : `${drafts.value.length} drafts`}
        </span>
      </div>
      <ApprovalsView
        // A new list (another filter) starts with its own first draft open.
        key={href({})}
        drafts={drafts.value}
        status={filters.status}
        files={<FilesToApprove load={files} />}
      />
    </>
  );
}
