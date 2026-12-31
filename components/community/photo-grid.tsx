import Image from "next/image";
import { cn } from "@/lib/utils";

type Photo = {
  src: string;
  alt: string;
  label: string;
  /** Two columns wide. */
  wide?: boolean;
  /** What stays in view when the photo is cropped. */
  keep?: string;
};

const PHOTOS: Photo[] = [
  {
    src: "/assets/community/campus/rcciit-group.webp",
    alt: "A hall full of students after a Studio1 Across the Campus session, beside the Studio1 Community banner",
    label: "Studio1 Across the Campus",
    wide: true,
  },
  {
    src: "/assets/events/aki-hacks/01.webp",
    alt: "A team and its mentors around a laptop at AKI Hacks",
    label: "AKI Hacks",
    keep: "50% 35%",
  },
  {
    src: "/assets/events/synchronicity-s2/01.webp",
    alt: "Four builders behind one laptop at Synchronicity S2",
    label: "Synchronicity S2",
    keep: "50% 45%",
  },
  {
    src: "/assets/events/hackspire-2/02.webp",
    alt: "Mentors listening to a team explain its project at Hackspire",
    label: "Hackspire",
    keep: "50% 55%",
  },
  {
    src: "/assets/community/campus/speaker-slide.webp",
    alt: "A Studio1 talk about how AI models work, in a full hall at RCCIIT",
    label: "RCCIIT, Kolkata",
    keep: "12% 50%",
  },
  {
    src: "/assets/community/buildathon-2026/team-wide.webp",
    alt: "Teams building on their laptops at the Buildathon 2026 final",
    label: "Buildathon 2026",
    wide: true,
    keep: "50% 22%",
  },
];

/**
 * Six event photos under the counts. Same container, columns and gaps as the
 * four count cards in hero.tsx, so every edge lines up with them.
 */
export function PhotoGrid({ className }: { className?: string }) {
  return (
    <ul
      className={cn(
        "mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-2.5 px-4 sm:gap-3 sm:px-6 md:grid-cols-4",
        className,
      )}
    >
      {PHOTOS.map(({ src, alt, label, wide, keep }) => (
        <li
          key={src}
          className={cn(
            "relative overflow-hidden rounded-2xl bg-white/[0.06]",
            wide
              ? "col-span-2 aspect-[2/1] sm:aspect-[8/3]"
              : "aspect-[4/3] md:aspect-auto",
          )}
        >
          <Image
            src={src}
            alt={alt}
            fill
            loading="lazy"
            sizes={
              wide
                ? "(min-width: 768px) 50vw, 100vw"
                : "(min-width: 768px) 25vw, 50vw"
            }
            className="object-cover"
            style={keep ? { objectPosition: keep } : undefined}
          />
          <span className="absolute bottom-2 left-2 rounded-full bg-[#121312]/75 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur-sm sm:bottom-3 sm:left-3 sm:px-3 sm:py-1.5 sm:text-[13px]">
            {label}
          </span>
        </li>
      ))}
    </ul>
  );
}
