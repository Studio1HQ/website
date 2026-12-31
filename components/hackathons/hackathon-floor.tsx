"use client";

import type { CSSProperties } from "react";
import { Container } from "@/components/home/ui";
import { InkPill } from "@/components/hackathons/hackathon-ui";
import { PIXEL_CORNERS, PixelPhoto } from "@/components/hackathons/pixel-photo";
import { Accent } from "@/components/paper/paper-sections";
import { useReveal } from "@/components/paper/use-reveal";
import { GRAIN, INK, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const PHOTOS = "/assets/community/buildathon-2026";
const EVENTS = "/assets/events";

/** Each photo keeps close to its own shape, so faces and slides stay whole. */
const SHAPE = {
  wide: "aspect-[8/5]",
  photo: "aspect-[5/4]",
  tall: "aspect-[4/5]",
};

/**
 * In the order phones show them: `full` takes a row, the others sit in pairs.
 * `at` is where each lies on the wide sheet: left, top, width, tilt in degrees.
 */
const FLOOR: {
  src: string;
  alt: string;
  label: string;
  shape: keyof typeof SHAPE;
  full?: boolean;
  keep?: string;
  at: [string, string, string, number];
}[] = [
  {
    src: `${PHOTOS}/in-person.webp`,
    alt: "Everyone at the Buildathon final, together in front of the screen",
    label: "Buildathon 2026",
    shape: "wide",
    full: true,
    at: ["0%", "5%", "38%", -4],
  },
  {
    src: `${PHOTOS}/thinking.webp`,
    alt: "A builder thinking over the next step at the Buildathon",
    label: "Buildathon 2026",
    shape: "tall",
    keep: "50% 22%",
    at: ["40.7%", "0%", "22%", 3],
  },
  {
    src: `${PHOTOS}/pair.webp`,
    alt: "Two teammates leaning over one laptop at the Buildathon",
    label: "Buildathon 2026",
    shape: "tall",
    keep: "50% 70%",
    at: ["1.5%", "52%", "22%", 4],
  },
  {
    src: `${EVENTS}/aki-hacks/01.webp`,
    alt: "A team and its mentors around a laptop at AKI Hacks",
    label: "AKI Hacks",
    shape: "photo",
    full: true,
    at: ["27.2%", "56%", "34.5%", -3],
  },
  {
    src: `${EVENTS}/hackspire-2/01.webp`,
    alt: "A Studio1 talk on stage at Hackspire",
    label: "Hackspire",
    shape: "photo",
    at: ["66.3%", "3%", "33.2%", 4],
  },
  {
    src: `${EVENTS}/scee-hackathon/01.webp`,
    alt: "A Studio1 speaker giving a talk at SCEE Hackathon",
    label: "SCEE Hackathon",
    shape: "photo",
    at: ["65.5%", "54%", "33.5%", -4],
  },
];

/** Loose pixels between the photos: left, top, size, colour, delay. */
const PIXELS: [string, string, number, string, number][] = [
  ["35.4%", "0.4%", 26, PRINT, 0],
  ["37.7%", "3.7%", 26, "#fdba74", 0.5],
  ["61.6%", "44%", 26, "#fdba74", 0.3],
  ["63.9%", "47.4%", 26, PRINT, 0.8],
  ["61.6%", "50.8%", 26, INK, 1.3],
  ["23.4%", "46.6%", 26, "#fdba74", 1.1],
  ["25.7%", "50%", 26, PRINT, 0.6],
  ["61.8%", "95.9%", 26, PRINT, 0.2],
  ["64.1%", "92.6%", 26, "#fdba74", 0.9],
];

/**
 * Our hackathons in six photos, scattered on a paper sheet like prints on a
 * table. They drop in when scrolled to and straighten under the pointer.
 * Phones get the same photos in two tidy, barely tilted columns.
 */
export function HackathonFloor() {
  const { ref, shown } = useReveal<HTMLUListElement>("-120px");
  return (
    <section
      id="floor"
      className="relative isolate scroll-mt-24 overflow-clip py-14 md:py-20"
      style={{ background: PRINT, color: INK }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.16] mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />

      <Container>
        <div
          className="bg-[#fbf9f5] px-4 pb-12 pt-14 [--step:7px] sm:px-8 md:pb-16 md:pt-20 md:[--step:12px] lg:px-14"
          style={PIXEL_CORNERS}
        >
          <h2 className="mx-auto max-w-[16ch] text-center text-[34px] font-medium leading-[1.08] tracking-[-0.05em] sm:max-w-none sm:text-[46px] lg:text-[56px]">
            A glimpse of the <Accent>hackathon floor</Accent>
          </h2>
          <p className="mx-auto mt-4 max-w-[46ch] text-pretty text-center text-[15.5px] leading-[1.6] text-[#141414]/65 sm:text-[17px]">
            Our own Buildathon, and hackathons where we sponsored, mentored or
            gave a talk.
          </p>

          <div className="relative mt-10 md:mt-14">
            <ul
              ref={ref}
              role="list"
              className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-5 lg:block lg:aspect-[1120/780]"
            >
              {FLOOR.map(
                ({ src, alt, label, shape, full, keep, at }, index) => (
                  <li
                    key={src}
                    className={cn(
                      "transition-[transform,opacity] duration-700 ease-out-quint hover:z-10 lg:absolute lg:left-[var(--x)] lg:top-[var(--y)] lg:w-[var(--w)]",
                      full && "max-lg:col-span-2",
                      shown
                        ? "rotate-[calc(var(--tilt)*0.3)] motion-safe:hover:rotate-0 motion-safe:hover:scale-[1.04] lg:rotate-[var(--tilt)]"
                        : "translate-y-20 rotate-[calc(var(--tilt)*2.5)] opacity-0",
                    )}
                    style={
                      {
                        "--x": at[0],
                        "--y": at[1],
                        "--w": at[2],
                        "--tilt": `${at[3]}deg`,
                      } as CSSProperties
                    }
                  >
                    {/* The wait is only for dropping in, so hovering stays instant */}
                    <span
                      className="relative block transition-[transform,opacity] duration-700 ease-out-quint [filter:drop-shadow(0_18px_22px_rgba(20,20,20,0.16))]"
                      style={
                        shown
                          ? { transitionDelay: `${index * 90}ms` }
                          : { opacity: 0, transform: "translateY(40px)" }
                      }
                    >
                      <PixelPhoto
                        src={src}
                        alt={alt}
                        keep={keep}
                        sizes={
                          full
                            ? "(min-width: 1024px) 460px, 100vw"
                            : "(min-width: 1024px) 400px, 50vw"
                        }
                        className={SHAPE[shape]}
                      />
                      <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#fbf9f5] px-2 py-1 text-[12px] font-medium leading-none text-[#141414] sm:bottom-4 sm:px-2.5 sm:py-1.5 sm:text-[13px]">
                        {label}
                      </span>
                    </span>
                  </li>
                ),
              )}
            </ul>
            {PIXELS.map(([left, top, size, colour, delay]) => (
              <span
                key={left + top}
                aria-hidden
                className="pointer-events-none absolute hidden motion-safe:animate-pulse lg:block"
                style={{
                  left,
                  top,
                  width: size,
                  height: size,
                  background: colour,
                  animationDelay: `${delay}s`,
                  animationDuration: "3.2s",
                }}
              />
            ))}
          </div>

          <div className="mt-12 flex justify-center">
            <InkPill href="#hosted">See what we’ve hosted</InkPill>
          </div>
        </div>
      </Container>
    </section>
  );
}
