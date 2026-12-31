"use client";

import Link from "@/components/internal/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { openWithoutStuckText as openAction } from "@/app/internal/(dashboard)/blog/actions";
import { guarded } from "@/components/internal/guarded";
import { ArrowLeft, WarningCircle } from "@/components/internal/icons";
import { useToast } from "@/components/internal/toast";
import { Card, buttonClass } from "@/components/internal/ui";
import type { StuckText } from "@/lib/internal/blog/inline-images";

const openWithoutStuckText = guarded(openAction);

/**
 * In place of the editor when a post holds something that would freeze it
 * (lib/internal/blog/inline-images.ts): what it is, and the way out.
 */
export function StuckPost({ id, title, stuck }: { id: string; title: string; stuck: StuckText }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const images = stuck.kind === "images";
  const things = images && stuck.count > 1 ? `${stuck.count} images` : "An image";

  const open = () =>
    start(async () => {
      const result = await openWithoutStuckText(id);
      if (!result.ok) toast("error", result.message);
      else router.refresh();
    });

  return (
    <div className="mx-auto max-w-[620px] pt-4">
      <Link href="/blog/posts" className={buttonClass("ghost", "sm")}>
        <ArrowLeft size={14} /> Posts
      </Link>
      <Card className="mt-4 p-6">
        <WarningCircle size={22} className="text-amber-600 dark:text-amber-400" />
        <h1 className="mt-3 text-[18px] font-medium tracking-[-0.01em] [overflow-wrap:anywhere]">
          {images ? `${things} in “${title}” couldn't be saved just now` : `“${title}” has a piece of text the editor can't show`}
        </h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[var(--i-muted)] [overflow-wrap:anywhere]">
          {images
            ? "It was pasted into the text as a file, and the image storage isn't answering. The post is safe. Try again in a minute."
            : `One piece is ${stuck.length.toLocaleString("en-IN")} characters long without a space. It starts with “${stuck.start}…”. Often it's part of an image file that was pasted as text. Everything else in the post is fine.`}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {images ? (
            <button type="button" disabled={pending} onClick={() => start(() => router.refresh())} className={buttonClass("primary")}>
              {pending ? "Trying…" : "Try again"}
            </button>
          ) : null}
          <button type="button" disabled={pending} onClick={open} className={buttonClass(images ? "secondary" : "primary")}>
            {images ? "Open without it" : pending ? "Opening…" : "Take it out and open the post"}
          </button>
        </div>
        {images ? (
          <p className="mt-3 text-[12px] text-[var(--i-faint)]">Opening without it leaves a note in the text where the image goes.</p>
        ) : null}
      </Card>
    </div>
  );
}
