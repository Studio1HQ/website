import { GRAIN } from "@/lib/paper";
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
  shift = 0,
  grain = false,
  className,
}: {
  /** The band's colour. */
  colour: string;
  /** "up" rises from the band's top edge; "down" hangs from its bottom edge. */
  direction: "up" | "down";
  /** Starts the skyline this many columns in, so edges on one page differ. */
  shift?: number;
  /** Paper grain on the bars, for a paper-coloured edge. */
  grain?: boolean;
  className?: string;
}) {
  const up = direction === "up";
  const depths = DEPTHS.map(
    (_, column) => DEPTHS[(column + shift) % DEPTHS.length],
  );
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
      {depths.map((depth, column) => (
        <span
          key={column}
          className={cn(
            "relative block",
            grain && "isolate overflow-hidden",
            up
              ? "rounded-t-[clamp(6px,0.8vw,12px)]"
              : "rounded-b-[clamp(6px,0.8vw,12px)]",
          )}
          style={{
            background: colour,
            height: `calc(${depth} * clamp(10px, 1.6vw, 24px))`,
          }}
        >
          {grain ? (
            <span
              className="absolute inset-0 -z-10 opacity-30 mix-blend-multiply"
              style={{ backgroundImage: GRAIN }}
            />
          ) : null}
        </span>
      ))}
    </div>
  );
}
