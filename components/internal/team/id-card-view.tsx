"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import type { IdCardProps } from "@/components/fabricui/id-card";

// three.js and the cloth engine load only on this page, in the browser.
const IdCard = dynamic(() => import("@/components/fabricui/id-card").then((module) => module.IdCard), { ssr: false });

type Field = { label: string; value: string };

/**
 * Someone's Studio1 ID: a woven card on a lanyard they can grab and swing
 * (components/fabricui/id-card), with the same details listed beside it for
 * reading. The card is drawn on a dark stage in either theme.
 */
export function IdCardView({ card, fields }: { card: Pick<IdCardProps, "name" | "role" | "org" | "year" | "member" | "access">; fields: Field[] }) {
  const [ready, setReady] = useState(false);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="relative overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[#0e0e0e]">
        <IdCard {...card} zoom={false} onReady={() => setReady(true)} className="!h-[clamp(26rem,calc(100dvh/var(--s1-zoom,1)-15rem),40rem)]" />
        {ready ? null : (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-[13px] text-white/40">
            Weaving your card…
          </p>
        )}
        <p className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11.5px] text-white/35">
          Take hold of the card and move it
        </p>
      </div>

      <div className="rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] p-5 shadow-[var(--i-shadow-sm)]">
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--i-faint)]">On the card</p>
        <dl className="mt-3 divide-y divide-[var(--i-line)]">
          {fields.map((field) => (
            <div key={field.label} className="flex items-baseline justify-between gap-4 py-2.5 text-[13px]">
              <dt className="shrink-0 text-[var(--i-muted)]">{field.label}</dt>
              <dd className="min-w-0 break-words text-right font-medium">{field.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[12px] leading-relaxed text-[var(--i-faint)]">
          Your name and photo are yours to change on My day. A founder sets the employee ID, designation and joining date
          on People.
        </p>
      </div>
    </div>
  );
}
