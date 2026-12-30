import type { ComponentType, ReactNode } from "react";
import { PRINT } from "@/lib/paper";

/**
 * The pricing page's own pictures: one small flat drawing per thing we audit
 * or scope. Ink line on white with a single orange part, on a 32px grid.
 * Every spot they sit on is white, so the white fills and the white edge
 * around an orange part never show as patches.
 */
export type PricingArt = ComponentType<{ className?: string }>;

type ArtProps = { className?: string };

const WHITE = "#fff";

function Frame({ className, children }: ArtProps & { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

/** A four-point sparkle around (cx, cy), reaching r each way. */
function sparkle(cx: number, cy: number, r: number) {
  const p = r * 0.12;
  const q = r * 0.35;
  const n = (value: number) => Math.round(value * 100) / 100;
  const curve = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    x: number,
    y: number,
  ) =>
    `C${n(cx + ax)} ${n(cy + ay)} ${n(cx + bx)} ${n(cy + by)} ${n(cx + x)} ${n(cy + y)}`;
  return [
    `M${n(cx)} ${n(cy - r)}`,
    curve(p, -q, q, -p, r, 0),
    curve(q, p, p, q, 0, r),
    curve(-p, q, -q, p, -r, 0),
    curve(-q, -p, -p, -q, 0, -r),
    "Z",
  ].join("");
}

/** The developer path: a road from the start to a pin on the first request. */
export function PathArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path d="M10.25 26H23.5a3 3 0 0 0 0-6H13a3 3 0 0 1 0-6h10" />
      <circle cx="7.25" cy="26" r="2.75" fill={WHITE} />
      <path
        d="M23 14.75c-3-3.1-5-5.6-5-8a5 5 0 0 1 10 0c0 2.4-2 4.9-5 8Z"
        fill={PRINT}
        stroke={WHITE}
        strokeWidth={2.5}
        paintOrder="stroke"
      />
      <circle cx="23" cy="6.9" r="1.8" fill={WHITE} stroke="none" />
    </Frame>
  );
}

/** Docs and quickstart: a page with a command prompt on it. */
export function DocsArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path
        d="M9.5 3.5h9.25l6.75 6.75V26a2.5 2.5 0 0 1-2.5 2.5H9.5A2.5 2.5 0 0 1 7 26V6a2.5 2.5 0 0 1 2.5-2.5Z"
        fill={WHITE}
      />
      <path d="M18.75 3.5v4.25a2.5 2.5 0 0 0 2.5 2.5h4.25" />
      <path d="M11 9.5h4.25" />
      <path d="M11 14.25h10.5" opacity={0.3} />
      <path d="M11 18.9l2.8 2.35L11 23.6" stroke={PRINT} strokeWidth={2} />
      <path d="M16.5 23.6h4.5" />
    </Frame>
  );
}

/** The README: the Markdown mark, with its arrow in orange. */
export function ReadmeArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <rect x="2.5" y="7.25" width="27" height="17.5" rx="3" fill={WHITE} />
      <g transform="translate(1.99 7.66) scale(0.1303)" stroke="none">
        <path
          d="M30 98V30h20l20 25 20-25h20v68H90V59L70 84 50 59v39z"
          fill="currentColor"
        />
        <path d="M155 98l-30-33h20V30h20v35h20z" fill={PRINT} />
      </g>
    </Frame>
  );
}

/** The AI-readiness check: an answer in a chat bubble, with a sparkle. */
export function AnswerArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path
        d="M8 7.5h12.5a4 4 0 0 1 4 4V19a4 4 0 0 1-4 4H13l-5 4.25V23a4 4 0 0 1-4-4v-7.5a4 4 0 0 1 4-4Z"
        fill={WHITE}
      />
      <path d="M9 13h7" />
      <path d="M9 17.5h5" opacity={0.3} />
      <path
        d={sparkle(24.25, 8, 5.75)}
        fill={PRINT}
        stroke={WHITE}
        strokeWidth={2.5}
        paintOrder="stroke"
      />
      <path d={sparkle(28.5, 18.25, 2.25)} fill={PRINT} stroke="none" />
    </Frame>
  );
}

/** One product: a box with an orange ribbon. */
export function ProductArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path
        d="M6 12.5h20V25a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 6 25Z"
        fill={WHITE}
      />
      <rect x="4" y="6" width="24" height="6.5" rx="1.75" fill={WHITE} />
      <path
        d="M13.25 6.9h5.5v4.7h-5.5ZM13.25 13.4h5.5v5.1L16 16.75l-2.75 1.75Z"
        fill={PRINT}
        stroke="none"
      />
    </Frame>
  );
}

/** One developer path: from the start to the orange end, in one line. */
export function FlowArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path d="M8.75 23H13a3 3 0 0 0 3-3v-8a3 3 0 0 1 3-3h3.5" />
      <circle cx="6" cy="23" r="2.75" fill={WHITE} />
      <circle cx="26" cy="9" r="3.5" fill={PRINT} stroke="none" />
    </Frame>
  );
}

/** One SDK or language: code brackets with an orange slash. */
export function CodeArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path d="M11.5 9.5 5 16l6.5 6.5M20.5 9.5 27 16l-6.5 6.5" />
      <path d="m18.5 6.5-5 19" stroke={PRINT} strokeWidth={2} />
    </Frame>
  );
}

/** Technical content: a pen nib. */
export function NibArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <g transform="translate(-1.25 1.25) rotate(45 16 16)">
        <path
          d="M12 3.5h8l2.75 8.5c0 6.2-4.2 9.3-6.75 16.5-2.55-7.2-6.75-10.3-6.75-16.5Z"
          fill={WHITE}
        />
        <path d="M16 28.5V17.75" />
        <circle cx="16" cy="14.25" r="2.25" fill={PRINT} stroke="none" />
      </g>
    </Frame>
  );
}

/** DevRel and growth campaigns: a megaphone. */
export function MegaphoneArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <g transform="rotate(-12 16 16)">
        <path d="M12 20.75 13.3 26h3.3l-1-3.6" fill={WHITE} />
        <path
          d="M5.25 12h4.5L22 5.75v20.5L9.75 20h-4.5a1.5 1.5 0 0 1-1.5-1.5v-5a1.5 1.5 0 0 1 1.5-1.5Z"
          fill={WHITE}
        />
        <path d="M9.75 12v8" />
        <path d="M26 11.75a6 6 0 0 1 0 8.5" stroke={PRINT} strokeWidth={2} />
      </g>
    </Frame>
  );
}

/** GitHub and open-source growth: a star. */
export function StarArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <path
        d="M16 4.5l3 7.62 8.18.5-6.33 5.21 2.06 7.93L16 21.35l-6.91 4.41 2.06-7.93-6.33-5.21 8.18-.5Z"
        fill={PRINT}
      />
    </Frame>
  );
}

/** Product launches: a rocket on its way up. */
export function RocketArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <g transform="translate(1.25 -1.25) rotate(45 16 16)">
        <path
          d="M12.5 23c-.9 3.4 1.6 6 3.5 6.75 1.9-.75 4.4-3.35 3.5-6.75"
          fill={PRINT}
          stroke="none"
        />
        <path
          d="M10.75 15.5 6.5 20v3.5h4.25M21.25 15.5 25.5 20v3.5h-4.25"
          fill={WHITE}
        />
        <path
          d="M16 2.75c4.2 3.95 5.25 9.15 5.25 13.75V23h-10.5v-6.5c0-4.6 1.05-9.8 5.25-13.75Z"
          fill={WHITE}
        />
        <circle cx="16" cy="12.25" r="2.4" fill={PRINT} stroke="none" />
      </g>
    </Frame>
  );
}

/** Developer video: a frame with an orange play button. */
export function VideoArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <rect x="3.5" y="7" width="25" height="18" rx="3.5" fill={WHITE} />
      <path
        d="m13.75 12.25 6.5 3.75-6.5 3.75Z"
        fill={PRINT}
        stroke={PRINT}
        strokeWidth={1.5}
      />
    </Frame>
  );
}

/** AEO: a search with a sparkle in it. */
export function SearchArt({ className }: ArtProps) {
  return (
    <Frame className={className}>
      <circle cx="14" cy="14" r="9.5" fill={WHITE} />
      <path d="m21 21 6.75 6.75" strokeWidth={2.25} />
      <path d={sparkle(14, 14, 5)} fill={PRINT} stroke="none" />
    </Frame>
  );
}
