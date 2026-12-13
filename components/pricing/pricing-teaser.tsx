import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { DX_AUDIT } from "@/lib/pricing";
import { PRINT } from "@/lib/paper";

/** A small card that points to /pricing for the fixed-price DX audit. */
export function PricingTeaser() {
  return (
    <Link
      href="/pricing"
      className="group mx-auto flex max-w-[880px] flex-col gap-5 rounded-[6px] bg-[#fbf9f5] p-6 ring-1 ring-inset ring-[#141414]/[0.07] shadow-[0_22px_44px_-34px_rgba(20,20,20,0.4)] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-white sm:flex-row sm:items-center sm:justify-between sm:p-7"
    >
      <div className="min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-[0.16em]" style={{ color: PRINT }}>
          Fixed price
        </p>
        <p className="mt-2 text-[21px] font-medium leading-snug tracking-[-0.03em]">
          Start with the DX audit: one fixed price, {DX_AUDIT.turnaround}.
        </p>
        <p className="mt-1.5 text-[14.5px] leading-[1.6] text-[#141414]/60">
          One product&apos;s developer path, one SDK&apos;s docs, your README and an AI-readiness check, with a ranked fix plan.
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-3 self-start rounded-full bg-[#141414] py-2 pl-5 pr-2 text-[15px] font-medium text-white sm:self-auto">
        See pricing
        <span
          className="flex size-8 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-45"
          style={{ background: PRINT }}
        >
          <ArrowUpRight weight="bold" className="size-3.5" />
        </span>
      </span>
    </Link>
  );
}
