import type { CSSProperties } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

const near = (steps: number) => `calc(var(--step) * ${steps})`;
const far = (steps: number) => `calc(100% - var(--step) * ${steps})`;

/** Three small stairs cut out of every corner. `--step` is the size of one. */
export const PIXEL_CORNERS: CSSProperties = {
  clipPath: `polygon(${[
    [near(3), "0"],
    [far(3), "0"],
    [far(3), near(1)],
    [far(2), near(1)],
    [far(2), near(2)],
    [far(1), near(2)],
    [far(1), near(3)],
    ["100%", near(3)],
    ["100%", far(3)],
    [far(1), far(3)],
    [far(1), far(2)],
    [far(2), far(2)],
    [far(2), far(1)],
    [far(3), far(1)],
    [far(3), "100%"],
    [near(3), "100%"],
    [near(3), far(1)],
    [near(2), far(1)],
    [near(2), far(2)],
    [near(1), far(2)],
    [near(1), far(3)],
    ["0", far(3)],
    ["0", near(3)],
    [near(1), near(3)],
    [near(1), near(2)],
    [near(2), near(2)],
    [near(2), near(1)],
    [near(3), near(1)],
  ]
    .map((point) => point.join(" "))
    .join(", ")})`,
};

/** An event photo with pixel-cut corners. Give the box its shape with `className`. */
export function PixelPhoto({
  src,
  alt,
  sizes,
  keep,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  /** What stays in view when the photo is cropped. */
  keep?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative block overflow-hidden bg-[#141414]/10 [--step:5px] sm:[--step:7px]",
        className,
      )}
      style={PIXEL_CORNERS}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        className="object-cover"
        style={keep ? { objectPosition: keep } : undefined}
      />
    </span>
  );
}
