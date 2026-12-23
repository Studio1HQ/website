import type { Metadata } from "next";
import Link from "@/components/internal/link";
import { Users } from "@/components/internal/icons";
import {
  Card,
  EmptyState,
  PageHeader,
  buttonClass,
  inputClass,
} from "@/components/internal/ui";
import { MigrationNotice } from "@/components/internal/community/ui";
import { FilterDropdown } from "@/components/internal/influencers/filter-dropdown";
import { ContactsActions } from "@/components/internal/mail/contacts-actions";
import { ContactsTable } from "@/components/internal/mail/contacts-table";
import { isMissingTable } from "@/lib/internal/community/data";
import { requireMail } from "@/lib/internal/mail/access";
import {
  CONTACTS_PAGE,
  loadContacts,
  loadTags,
} from "@/lib/internal/mail/data";
import { MAIL_MIGRATION_HINT } from "@/lib/internal/mail/schema";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contacts" };

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const list = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value ? [value] : [];

function href(q: string, tags: string[], page = 1) {
  const query = new URLSearchParams();
  if (q) query.set("q", q);
  for (const tag of tags) query.append("tag", tag);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text ? `/mail/contacts?${text}` : "/mail/contacts";
}

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [staff, params] = await Promise.all([requireMail(), searchParams]);
  const canEdit = staff.mail === "send";
  const q = (list(params.q)[0] ?? "").trim().slice(0, 80);
  const chosen = list(params.tag).slice(0, 30);
  const page = Math.max(1, Math.floor(Number(list(params.page)[0])) || 1);

  const [found, tags] = await Promise.all([
    loadContacts({ q, tags: chosen, page }),
    loadTags(),
  ]);
  if (!found.ok) {
    return (
      <>
        <PageHeader title="Contacts" />
        <MigrationNotice
          message={
            isMissingTable(found.message) ? MAIL_MIGRATION_HINT : found.message
          }
        />
      </>
    );
  }

  const tagOptions = tags.ok ? tags.rows : [];
  const filtered = Boolean(q) || chosen.length > 0;
  const pages = Math.max(1, Math.ceil(found.total / CONTACTS_PAGE));
  const rows = found.rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    tags: row.tags,
    added: day.format(new Date(row.created_at)),
  }));

  return (
    <>
      <PageHeader
        title="Contacts"
        description={`${found.total.toLocaleString("en-IN")} ${found.total === 1 ? "person" : "people"}${filtered ? " match" : " in Mail"}. Everyone is stored once, with tags saying where they came from.`}
        actions={canEdit ? <ContactsActions tags={tagOptions} /> : null}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form
          action="/mail/contacts"
          method="get"
          role="search"
          className="min-w-0 flex-1 basis-full sm:max-w-xs sm:basis-auto"
        >
          {chosen.map((tag) => (
            <input key={tag} type="hidden" name="tag" value={tag} />
          ))}
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search name or email"
            aria-label="Search name or email"
            className={cn(inputClass("sm"), "h-9 rounded-full px-4")}
          />
        </form>
        {tagOptions.length ? (
          <FilterDropdown
            label="Tags"
            items={[
              {
                key: "",
                label: "Any tag",
                href: href(q, []),
                on: chosen.length === 0,
              },
              ...tagOptions.map((option) => ({
                key: option.tag,
                label: option.tag,
                note: option.contacts.toLocaleString("en-IN"),
                href: href(
                  q,
                  chosen.includes(option.tag)
                    ? chosen.filter((tag) => tag !== option.tag)
                    : [...chosen, option.tag],
                ),
                on: chosen.includes(option.tag),
              })),
            ]}
          />
        ) : null}
        {filtered ? (
          <Link
            href="/mail/contacts"
            className="text-[12.5px] text-[var(--i-muted)] underline underline-offset-2 hover:text-[var(--i-ink)]"
          >
            Clear filters
          </Link>
        ) : null}
        {chosen.length > 1 ? (
          <span className="text-[12px] text-[var(--i-muted)]">
            {chosen.length} tags: people with any of them
          </span>
        ) : null}
      </div>
      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users size={20} />}
            title={filtered ? "Nobody matches" : "Nobody in Mail yet"}
          >
            {filtered
              ? "Try a different search or fewer tags."
              : canEdit
                ? "Import a CSV, or add people from the dashboard's lists. Everyone is stored once, however many lists they are on."
                : "People appear here once a community manager imports them."}
          </EmptyState>
        ) : (
          <ContactsTable
            key={`${q}|${chosen.join(",")}|${page}`}
            rows={rows}
            canEdit={canEdit}
            allTags={tagOptions}
          />
        )}
        {pages > 1 ? (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--i-line)] px-5 py-2.5 text-[12.5px] text-[var(--i-muted)]">
            <span>
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 ? (
                <Link
                  href={href(q, chosen, page - 1)}
                  className={buttonClass("secondary", "sm")}
                >
                  Previous
                </Link>
              ) : null}
              {page < pages ? (
                <Link
                  href={href(q, chosen, page + 1)}
                  className={buttonClass("secondary", "sm")}
                >
                  Next
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>
    </>
  );
}
