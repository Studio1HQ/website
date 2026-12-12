import { DraftsPanelList } from "@/components/internal/gtm/drafts-panel-list";
import { Card, CardTitle } from "@/components/internal/ui";
import { listOrgDrafts } from "@/lib/internal/gtm/drafts";
import { panelOrder } from "@/lib/internal/gtm/drafts-shared";
import { canSeeMoney, requireMember } from "@/lib/internal/session";
import { cn } from "@/lib/utils";

/**
 * The messages the agent drafted for one company, on that company's own
 * page (a lead's Inbound page, or a prospect's Outreach page). It reads its
 * own rows, and checks itself that the person may use the company's area.
 * It shows nothing at all when the company has no drafts, when the person
 * may not see them, or before the migration has run, so the page around it
 * stays exactly as it was. Everyone who can see it can read the drafts and
 * copy an approved one; only the founders (`canDecide`, checked again on
 * the server) approve, edit or drop.
 *
 * "Open in mail" goes to the person the messages greet (addresseeEmail:
 * the primary contact, else the earliest, never anyone marked do not
 * contact), read here for this company. The page's own `contactEmail` is
 * not used for that: a page's idea of the contact (the lead page's header
 * shows the first contact whoever they are) must never point a draft at
 * someone else. The prop stays so every page mounts the panel the same way.
 */
export async function DraftsPanel({
  orgId,
  canDecide,
  contactEmail: _pageContact,
  className,
}: {
  orgId: string;
  canDecide: boolean;
  contactEmail: string | null;
  className?: string;
}) {
  const staff = await requireMember();
  const found = await listOrgDrafts(orgId, staff);
  if (!found || found === "error" || !found.drafts.length) return null;
  const mailTo = found.company.contactEmail;
  const drafts = panelOrder(found.drafts);
  const waiting = drafts.filter(
    (draft) => draft.status === "waiting" && !draft.replaced,
  ).length;
  return (
    <Card
      className={cn(
        "flex min-h-0 shrink-0 flex-col overflow-hidden lg:max-h-[16rem]",
        className,
      )}
    >
      <CardTitle
        action={
          waiting ? (
            <span className="text-[12.5px] text-[var(--i-muted)]">
              {waiting} waiting
            </span>
          ) : null
        }
      >
        {waiting ? (
          <span
            aria-hidden
            className="size-2 rounded-full bg-[var(--i-accent)]"
          />
        ) : null}
        Drafts{" "}
        <span className="font-normal tabular-nums text-[var(--i-faint)]">
          {drafts.length}
        </span>
      </CardTitle>
      <div className="internal-scroll-fade min-h-0 flex-1 overflow-y-auto border-t border-[var(--i-line)] max-lg:max-h-[20rem]">
        <DraftsPanelList
          drafts={drafts}
          canDecide={canDecide && canSeeMoney(staff)}
          contactEmail={mailTo}
        />
      </div>
    </Card>
  );
}
