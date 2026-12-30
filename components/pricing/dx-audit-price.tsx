import Link from "next/link";
import { ListMagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import {
  PLAN_LIST,
  PLAN_ROW,
  PLAN_ROW_TEXT,
  PlanAction,
  PlanCard,
} from "@/components/pricing/plan-card";
import { Tick3d } from "@/components/pricing/tick";
import { DX_AUDIT, dxAuditFacts } from "@/lib/pricing";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const BOOK_URL = "https://cal.com/studio1/collab";

/**
 * The DX audit as a plan card: its fixed price, what you get, and the
 * turnaround and payment split. Every word and number is read from
 * lib/pricing.
 */
export function DxAuditPrice({
  className,
  showPageLink = false,
}: {
  className?: string;
  showPageLink?: boolean;
}) {
  // "$2,000" set as a small orange sign and the big figure
  const sign = DX_AUDIT.price.slice(0, 1);
  const figure = DX_AUDIT.price.slice(1);

  return (
    <PlanCard
      id="dx-audit"
      className={className}
      selected="Fixed price"
      icon={ListMagnifyingGlass}
      name={DX_AUDIT.name}
      chip="Fixed scope"
      price={
        <span className="flex items-start">
          <span
            className="mr-1 mt-[0.14em] text-[0.42em] leading-none tracking-normal"
            style={{ color: PRINT }}
          >
            {sign}
          </span>
          {figure}
        </span>
      }
      priceNote="fixed"
      summary={DX_AUDIT.summary}
      actions={
        <>
          <PlanAction href={BOOK_URL}>Book the DX audit</PlanAction>
          {showPageLink ? (
            <Link
              href={DX_AUDIT.path}
              className="text-[15px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              How the audit works
            </Link>
          ) : null}
        </>
      }
      listTitle="What you get"
      listNote={`${DX_AUDIT.deliverables.length} deliverables`}
      cells={dxAuditFacts()}
    >
      <ul role="list" className={PLAN_LIST}>
        {DX_AUDIT.deliverables.map((item) => (
          <li key={item} className={PLAN_ROW}>
            <span className={cn("flex items-center gap-3 py-3", PLAN_ROW_TEXT)}>
              <Tick3d className="size-6 shrink-0" />
              <span className="min-w-0">{item}</span>
            </span>
          </li>
        ))}
      </ul>
    </PlanCard>
  );
}
