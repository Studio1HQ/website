"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { IdCardProps } from "@/components/fabricui/id-card";
import { buttonClass } from "@/components/internal/ui";
import { cn } from "@/lib/utils";

// three.js and the cloth engine load only on this page, in the browser.
const IdCard = dynamic(() => import("@/components/fabricui/id-card").then((module) => module.IdCard), { ssr: false });

type Field = { label: string; value: string };

/**
 * The woven card as it hangs right now, as a PNG on the stage's black: the
 * drawn frame, cut to the card and its strap with some room around them.
 */
function snapshot(canvas: HTMLCanvasElement): Promise<Blob | null> {
  const { width, height } = canvas;
  const flat = document.createElement("canvas");
  flat.width = width;
  flat.height = height;
  const ctx = flat.getContext("2d", { willReadFrequently: true });
  if (!ctx || !width || !height) return Promise.resolve(null);
  // The engine draws a fresh frame on this, and it's copied before the browser clears it.
  canvas.dispatchEvent(new Event("idcard:render"));
  ctx.drawImage(canvas, 0, 0);
  // Where anything was drawn (the scene's own background is see-through).
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (pixels[(y * width + x) * 4 + 3] < 24) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < left || bottom < top) return Promise.resolve(null);
  const pad = Math.round((right - left) * 0.22);
  const x0 = Math.max(0, left - pad);
  const x1 = Math.min(width, right + pad);
  const y1 = Math.min(height, bottom + pad);
  const out = document.createElement("canvas");
  out.width = x1 - x0;
  out.height = y1; // from the top of the stage, so the strap runs off the edge
  const paint = out.getContext("2d");
  if (!paint) return Promise.resolve(null);
  paint.fillStyle = "#0e0e0e";
  paint.fillRect(0, 0, out.width, out.height);
  paint.drawImage(flat, x0, 0, out.width, out.height, 0, 0, out.width, out.height);
  return new Promise((resolve) => out.toBlob(resolve, "image/png"));
}

/**
 * Someone's Studio1 ID: a woven card on a lanyard they can grab and swing
 * (components/fabricui/id-card), with the same details listed beside it for
 * reading. The card is drawn on a dark stage in either theme.
 */
export function IdCardView({
  card,
  fields,
  download = false,
}: {
  card: Pick<IdCardProps, "name" | "role" | "org" | "year" | "member" | "access" | "qr" | "photo" | "printed">;
  fields: Field[];
  /** Save the card as soon as it's hanging still (the Download button on Your profile). */
  download?: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const save = useCallback(async () => {
    const canvas = stage.current?.querySelector("canvas");
    const blob = canvas ? await snapshot(canvas) : null;
    if (!blob) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Studio1 ID - ${(card.name ?? "").replace(/[^\w .-]+/g, "").trim() || "card"}.png`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [card.name]);
  // Asked for from Your profile: once it has dropped in and stopped swinging.
  const asked = useRef(download);
  useEffect(() => {
    if (!ready || !asked.current) return;
    asked.current = false;
    const timer = setTimeout(() => void save(), 2600);
    return () => clearTimeout(timer);
  }, [ready, save]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div ref={stage} className="relative overflow-hidden rounded-2xl border border-[var(--i-line)] bg-[#0e0e0e]">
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
        <button type="button" disabled={!ready} onClick={() => void save()} className={cn(buttonClass("secondary"), "mt-4 w-full")}>
          {ready ? "Download ID card" : "Weaving your card…"}
        </button>
        {failed ? <p className="mt-2 text-[12px] text-[var(--i-muted)]">Couldn&apos;t save it here. Try another browser.</p> : null}
        <p className="mt-3 text-[12px] leading-relaxed text-[var(--i-faint)]">
          Your name and photo are yours to change on Your profile. A founder sets the employee ID, designation and joining date
          on People.
        </p>
      </div>
    </div>
  );
}
