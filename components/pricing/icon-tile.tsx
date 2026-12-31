import type { Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

/** Tile and icon classes per size: list rows, card heads, feature rows. */
const SIZES = {
  sm: ["size-8 rounded-[8px]", "size-[18px]"],
  md: [
    "size-9 rounded-[9px] sm:size-10 sm:rounded-[10px]",
    "size-5 sm:size-[22px]",
  ],
  lg: [
    "size-12 rounded-[12px] sm:size-14 sm:rounded-[14px]",
    "size-6 sm:size-7",
  ],
} as const;

/**
 * The pricing page's one icon style: a soft orange rounded tile with a bold
 * orange icon in it, the look of the tool cards in the event brochure.
 */
export function IconTile({
  icon: TileIcon,
  size = "md",
  className,
}: {
  icon: Icon;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [tile, glyph] = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#f97316]/[0.12] text-[#f97316] ring-1 ring-inset ring-[#f97316]/[0.18]",
        tile,
        className,
      )}
    >
      <TileIcon weight="bold" className={glyph} />
    </span>
  );
}
