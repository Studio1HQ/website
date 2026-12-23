import Link from "@/components/internal/link";
import { ApproveTick } from "@/components/internal/inbound/lead-controls";
import {
  Card,
  CardTitle,
  Notice,
  formatDate,
  relativeDate,
} from "@/components/internal/ui";
import type { FileToApprove, GtmLoad } from "@/lib/internal/gtm/drafts";
import { fileSize } from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

const KIND_WORDS: Record<string, string> = {
  deck_pdf: "Deck (PDF)",
  deck_pptx: "Deck (PowerPoint)",
  proposal: "Proposal",
  one_pager: "One-pager",
};

/**
 * The agent's decks, proposals and one-pagers not yet approved to send, on
 * the Approvals page (founders only), with the tick the lead page has (the
 * same action, which checks again that it is a founder). A lead's file
 * opens through Inbound's file link, a prospect's through Outreach's.
 */
export function FilesToApprove({
  load,
  className,
}: {
  load: GtmLoad<FileToApprove[]>;
  className?: string;
}) {
  const files = load.ok ? load.value : [];
  return (
    <Card
      className={cn(
        "flex min-h-0 shrink-0 flex-col overflow-hidden lg:max-h-[40%]",
        className,
      )}
    >
      <CardTitle
        action={
          <span className="text-[12.5px] tabular-nums text-[var(--i-muted)]">
            {files.length}
          </span>
        }
      >
        Files to approve
      </CardTitle>
      {!load.ok ? (
        <div className="px-5 pb-4">
          <Notice tone={load.missing ? "warning" : "error"}>
            {load.message}
          </Notice>
        </div>
      ) : !files.length ? (
        <p className="px-5 pb-4 text-[13px] text-[var(--i-muted)]">
          No deck, proposal or one-pager is waiting to be approved.
        </p>
      ) : (
        <ul className="internal-scroll-fade min-h-0 flex-1 divide-y divide-[var(--i-line)] overflow-y-auto border-t border-[var(--i-line)] max-lg:max-h-[20rem]">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex min-w-0 items-center justify-between gap-3 px-5 py-2.5"
            >
              <div className="min-w-0">
                {/* A plain link: the route signs a short-lived address at the click. */}
                <a
                  href={`/${file.company.area}/files/${file.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={file.name}
                  className="block truncate text-[13.5px] font-medium underline decoration-transparent underline-offset-[3px] hover:decoration-[var(--i-accent)]"
                >
                  {file.name}
                </a>
                <p className="truncate text-[12px] text-[var(--i-muted)]">
                  <Link
                    href={file.company.href}
                    className="text-[var(--i-ink-2)] hover:text-[var(--i-accent-text)]"
                  >
                    {file.company.name}
                  </Link>
                  {" · "}
                  {KIND_WORDS[file.kind] ?? "File"} · {fileSize(file.bytes)} ·{" "}
                  <span title={formatDate(file.created_at)}>
                    {relativeDate(file.created_at)}
                  </span>
                </p>
              </div>
              <ApproveTick fileId={file.id} approved={false} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
