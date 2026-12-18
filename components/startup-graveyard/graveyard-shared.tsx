"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CAUSE_LABELS, STATUS_LABELS, type GraveyardCause, type GraveyardStatus } from "@/lib/ai-startup-graveyard";
import { GRAVEYARD_TABS, logoUrl, type GraveyardTab } from "@/lib/startup-graveyard";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

export const CARD =
  "rounded-[6px] bg-[#fbf9f5] shadow-[0_20px_44px_-34px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.06]";
export const LABEL = "text-[11px] font-medium uppercase tracking-[0.14em] text-[#141414]/50";

/** All startups · AI era · Shut down by Google, on every graveyard page. */
export function GraveyardTabs({ active, counts }: { active: GraveyardTab; counts?: Partial<Record<GraveyardTab, number>> }) {
  return (
    // Sits in the charcoal hero band, so it's drawn light on dark.
    <nav aria-label="Graveyards" className="flex w-fit flex-wrap gap-1.5 rounded-full bg-white/[0.08] p-1 ring-1 ring-inset ring-white/10">
      {GRAVEYARD_TABS.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={on ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
              on ? "bg-[#f4efe7] text-[#141414]" : "text-[#f4efe7]/70 hover:bg-white/10 hover:text-[#f4efe7]",
            )}
          >
            {tab.label}
            {counts?.[tab.key] ? <span className="tabular-nums opacity-55">{counts[tab.key]}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

const STAMP: Record<GraveyardStatus, string> = {
  "shut-down": "text-[#141414] ring-[#141414]/70",
  "acqui-hired": "text-[#c2410c] ring-[#c2410c]/70",
  absorbed: "text-[#c2410c] ring-[#c2410c]/70",
  pivoted: "text-[#2f6f4f] ring-[#2f6f4f]/70",
};

export function StatusStamp({ status, className }: { status: GraveyardStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block -rotate-3 rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] ring-[1.5px] ring-inset",
        STAMP[status],
        className,
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function SmallLogo({ domain, name, size = 18 }: { domain: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(!domain);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-inset ring-[#141414]/[0.08]"
      style={{ width: size + 12, height: size + 12 }}
    >
      {failed || !domain ? (
        <span className="text-[12px] font-semibold text-[#141414]/55">{name.charAt(0)}</span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a remote favicon, sized by us
        <img
          ref={img}
          src={logoUrl(domain)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
          className="object-contain grayscale"
          style={{ width: size, height: size }}
        />
      )}
    </span>
  );
}

/** Bars for each cause; a click filters the list. */
export function CausesChart({
  causes,
  active,
  onPick,
}: {
  causes: { tag: GraveyardCause; count: number }[];
  active: GraveyardCause | null;
  onPick: (tag: GraveyardCause | null) => void;
}) {
  const max = Math.max(1, ...causes.map((cause) => cause.count));
  return (
    <ul role="list" className="grid gap-2.5 md:grid-cols-2 md:gap-x-10">
      {causes.map((cause) => {
        const on = active === cause.tag;
        return (
          <li key={cause.tag}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onPick(on ? null : cause.tag)}
              className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 text-left"
            >
              <span className={cn("text-[14px] font-medium", on && "underline decoration-[#f97316] decoration-2 underline-offset-4")}>
                {CAUSE_LABELS[cause.tag]}
              </span>
              <span className="text-[13px] tabular-nums text-[#141414]/55">{cause.count}</span>
              <span className="col-span-2 block h-2.5 overflow-hidden rounded-full bg-[#141414]/[0.07]">
                <span
                  className="block h-full rounded-full group-hover:opacity-80"
                  style={{
                    width: `${(cause.count / max) * 100}%`,
                    background: cause.tag === "killed-by-model-provider" ? PRINT : "#141414",
                  }}
                />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Shared URL-state helper: replace the query string without a navigation. */
export function writeQuery(params: URLSearchParams) {
  const query = params.toString();
  window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
}

/** Copies a line of text, with a short confirmation. */
export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1800);
        });
      }}
      className="inline-flex h-10 items-center rounded-full bg-[#141414] px-4 text-[13px] font-medium text-[#f4efe7] hover:opacity-90"
    >
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
