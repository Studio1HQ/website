"use client";

import { useEffect, useRef, useState } from "react";
import { logoUrl } from "@/lib/startup-credits";
import { PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

/**
 * A company's favicon in a white tile; its first letter when the icon won't
 * load. With `fill` the icon fills its square edge to edge, with no tile.
 */
export function ProgramLogo({
  company,
  domain,
  size = 26,
  fill = false,
  className,
}: {
  company: string;
  domain: string;
  size?: number;
  fill?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  // A logo can fail before hydration, when onError isn't attached yet.
  useEffect(() => {
    const el = img.current;
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  }, []);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-[8px]",
        fill
          ? failed && "bg-[#f4efe7]"
          : "bg-white ring-1 ring-inset ring-[#141414]/[0.08]",
        className,
      )}
      style={
        fill
          ? { width: size, height: size }
          : { width: size + 18, height: size + 18 }
      }
    >
      {failed ? (
        <span
          className="font-semibold"
          style={{ color: PRINT, fontSize: size * 0.62 }}
        >
          {company.charAt(0)}
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- a remote favicon, sized by us
        <img
          ref={img}
          src={logoUrl(domain)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className={fill ? "size-full object-cover" : "object-contain"}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
