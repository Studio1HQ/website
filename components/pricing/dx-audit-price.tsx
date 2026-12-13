import Link from "next/link";
import { ArrowUpRight, Check } from "@phosphor-icons/react/dist/ssr";
import { DX_AUDIT } from "@/lib/pricing";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const BOOK_URL = "https://cal.com/studio1/collab";

/** The DX audit's fixed price, scope and deliverables, as one paper card. */
export function DxAuditPrice({ className, showPageLink = false }: { className?: string; showPageLink?: boolean }) {
  return (
    <div
      className={cn(
        "grid gap-8 rounded-[6px] bg-[#fbf9f5] p-6 shadow-[0_24px_60px_-40px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.07] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:p-9",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">
          {DX_AUDIT.name}
        </p>
        <p className="mt-4 flex items-baseline gap-3">
          <span className="text-[56px] font-medium leading-none tracking-[-0.06em] md:text-[68px]" style={{ color: PRINT }}>
            {DX_AUDIT.price}
          </span>
          <span className="text-[15px] text-[#141414]/60">fixed</span>
        </p>
        <p className="mt-4 text-[15px] leading-[1.6] text-[#141414]/70">{DX_AUDIT.summary}</p>
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-[#141414]/10 pt-5 text-[14px]">
          <div>
            <dt className="text-[#141414]/55">Turnaround</dt>
            <dd className="mt-1 font-medium">{DX_AUDIT.turnaround}</dd>
          </div>
          <div>
            <dt className="text-[#141414]/55">Payment</dt>
            <dd className="mt-1 font-medium">{DX_AUDIT.payment}</dd>
          </div>
        </dl>
        <div className="mt-auto flex flex-wrap items-center gap-4 pt-8">
          <a
            href={BOOK_URL}
            target="_blank"
            rel="noopener"
            className="group inline-flex items-center gap-3 rounded-full bg-[#141414] py-2 pl-5 pr-2 text-[15px] font-medium text-white"
          >
            Book the DX audit
            <span
              className="flex size-8 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
              style={{ background: PRINT }}
            >
              <ArrowUpRight weight="bold" className="size-3.5" />
            </span>
          </a>
          {showPageLink ? (
            <Link
              href={DX_AUDIT.path}
              className="text-[14px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] hover:decoration-[#f97316]"
            >
              How the audit works
            </Link>
          ) : null}
        </div>
      </div>
      <div className="grid min-w-0 gap-7">
        {[
          { title: "What we audit", items: DX_AUDIT.scope },
          { title: "What you get", items: DX_AUDIT.deliverables },
        ].map((group) => (
          <div key={group.title}>
            <h3 className="text-[13px] font-medium uppercase tracking-[0.14em] text-[#141414]/55">{group.title}</h3>
            <ul role="list" className="mt-3 grid gap-2.5">
              {group.items.map((item) => (
                <li key={item} className="flex gap-3 text-[15px] leading-[1.55]">
                  <Check weight="bold" className="mt-1 size-4 shrink-0" style={{ color: PRINT }} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="border-t border-[#141414]/10 pt-4 text-[14px] leading-[1.6] text-[#141414]/60">
          Not included: {DX_AUDIT.excluded}
        </p>
      </div>
    </div>
  );
}
