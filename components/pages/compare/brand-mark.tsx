"use client";

import Image from "next/image";
import Logo from "@/components/ui/svgs/logo";
import { PrintBlock } from "@/components/paper/paper-hero";
import { cn } from "@/lib/utils";

/** Anchor id for an agency or competitor ("Draft.dev" -> "draft-dev"). */
export function brandId(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/**
 * Square brand tile: Studio1's mark printed on orange; anyone else as their
 * own mark on a white tile when we have it (`logo`), else an ink monogram.
 */
export function BrandMark({
  name,
  ours = false,
  logo,
  size = 40,
  className,
}: {
  name: string;
  ours?: boolean;
  /** The brand's own mark, a square with its margin built in (public/assets/compare). */
  logo?: string;
  size?: number;
  className?: string;
}) {
  if (ours) {
    return (
      <PrintBlock
        className={cn("flex shrink-0 items-center justify-center", className)}
      >
        <span
          className="flex items-center justify-center"
          style={{ width: size, height: size }}
        >
          <Logo className="size-[58%] brightness-0 invert" knockout />
        </span>
      </PrintBlock>
    );
  }
  if (logo) {
    return (
      <span
        aria-hidden
        className={cn(
          "relative flex shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-inset ring-[#141414]/10",
          className,
        )}
        style={{ width: size, height: size }}
      >
        <Image
          src={logo}
          alt=""
          width={size}
          height={size}
          className="size-full object-contain"
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#141414] font-medium tracking-[-0.04em] text-[#f4efe7]",
        className,
      )}
      style={{ width: size, height: size, fontSize: size * 0.46 }}
    >
      {name.charAt(0)}
    </span>
  );
}
