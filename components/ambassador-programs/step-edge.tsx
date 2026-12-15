import { cn } from "@/lib/utils";

/**
 * How many steps each column reaches, left to right. Uneven on purpose, so
 * the edge reads as a stepped skyline.
 */
const DEPTHS = [
  1, 2, 1, 2, 3, 2, 3, 4, 3, 2, 1, 2, 3, 2, 1, 2, 3, 4, 3, 2, 1, 2,
];

/**
 * A stepped edge for a solid band: columns of the band's colour reach out of
 * it as bars with rounded ends. Only the bars are drawn, so whatever sits
 * behind (the paper and its grain) shows through untouched.
 */
export function StepEdge({
  colour,
  direction,
  className,
}: {
  /** The band's colour. */
  colour: string;
  /** "up" rises from the band's top edge; "down" hangs from its bottom edge. */
  direction: "up" | "down";
  className?: string;
}) {
  const up = direction === "up";
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none grid w-full",
        up ? "items-end" : "items-start",
        className,
      )}
      style={{
        gridTemplateColumns: `repeat(${DEPTHS.length}, minmax(0, 1fr))`,
      }}
    >
      {DEPTHS.map((depth, column) => (
        <span
          key={column}
          className={cn(
            "block",
            up
              ? "rounded-t-[clamp(6px,0.8vw,12px)]"
              : "rounded-b-[clamp(6px,0.8vw,12px)]",
          )}
          style={{
            background: colour,
            height: `calc(${depth} * clamp(10px, 1.6vw, 24px))`,
          }}
        />
      ))}
    </div>
  );
}
