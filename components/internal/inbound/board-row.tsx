"use client";

import type { MouseEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * A table row that opens the lead wherever it's clicked. The company cell
 * keeps a real link, for the keyboard, a new tab and screen readers; a click
 * elsewhere on the row goes there too (with Cmd or Ctrl, in a new tab), but
 * not while someone is selecting text.
 */
export function BoardRow({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const open = (event: MouseEvent<HTMLTableRowElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input, label")) return;
    if (window.getSelection()?.toString()) return;
    if (event.metaKey || event.ctrlKey) window.open(href, "_blank");
    else router.push(href);
  };
  return (
    <tr
      onClick={open}
      className={cn(
        "cursor-pointer align-middle transition-colors hover:bg-[var(--i-hover)]",
        className,
      )}
    >
      {children}
    </tr>
  );
}
