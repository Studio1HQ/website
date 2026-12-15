import { cn } from "@/lib/utils";

/** How many rows each column climbs, left to right. */
const HEIGHTS = [1, 3, 2, 3, 1, 2, 1, 4, 3, 2, 3, 4, 3, 2, 1];
const ROWS = Math.max(...HEIGHTS);

/**
 * A checkered edge for a band: rounded bricks of the band's colour climb out
 * of its top (or hang from its bottom) in a checkerboard, taller in some columns than others, so the
 * band breaks up into the page above it.
 */
export function CheckerEdge({
  colour,
  direction = "up",
  className,
}: {
  /** The band's colour. */
  colour: string;
  /** "up" climbs out of the band's top; "down" hangs from its bottom. */
  direction?: "up" | "down";
  className?: string;
}) {
  const cells: { row: number; column: number }[] = [];
  HEIGHTS.forEach((height, column) => {
    for (let row = 0; row < height; row++) {
      // A checkerboard: every other brick, offset row by row.
      if ((row + column) % 2 === 0) cells.push({ row, column });
    }
  });
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none grid w-full", className)}
      style={{
        gridTemplateColumns: `repeat(${HEIGHTS.length}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${ROWS}, clamp(14px, 2.6vw, 42px))`,
      }}
    >
      {cells.map(({ row, column }) => (
        <span
          key={`${row}-${column}`}
          className="rounded-[clamp(5px,0.7vw,10px)]"
          style={{
            background: colour,
            gridColumn: column + 1,
            gridRow: direction === "up" ? ROWS - row : row + 1,
          }}
        />
      ))}
    </div>
  );
}
