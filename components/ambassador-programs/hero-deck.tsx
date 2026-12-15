"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Coins, GlobeHemisphereWest } from "@phosphor-icons/react/dist/ssr";
import { ProgramLogo } from "@/components/ambassador-programs/program-logo";
import {
  AMBASSADOR_TYPES,
  type AmbassadorProgram,
} from "@/lib/ambassador-programs";
import { GRAIN, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const EASE = [0.22, 1, 0.36, 1] as const;
/** How the three visible cards sit: front, middle, back. */
const SLOTS = [
  { y: 0, scale: 1, rotate: -2, opacity: 1, z: 30 },
  { y: -26, scale: 0.95, rotate: 3, opacity: 1, z: 20 },
  { y: -50, scale: 0.9, rotate: -5, opacity: 1, z: 10 },
];

function DeckCard({
  program,
  front,
}: {
  program: AmbassadorProgram;
  front: boolean;
}) {
  return (
    <div className="relative h-full overflow-hidden rounded-[12px] bg-[#fbf9f5] p-6 shadow-[0_40px_80px_-40px_rgba(20,20,20,0.55)] ring-1 ring-inset ring-[#141414]/[0.08]">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-20 mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      <div className="relative flex h-full flex-col">
        <div className="flex items-center justify-between text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#141414]/45">
          <span>{AMBASSADOR_TYPES[program.type].noun} program</span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn(
                "size-1.5 rounded-full",
                program.waitlist ? "bg-indigo-500" : "bg-emerald-500",
              )}
            />
            {program.waitlist ? "Waitlist" : "Open now"}
          </span>
        </div>
        <div className="mt-6 flex items-center gap-3">
          <ProgramLogo
            company={program.company}
            domain={program.domain}
            size={28}
          />
          <div className="min-w-0">
            <p className="truncate text-[20px] font-medium tracking-[-0.035em]">
              {program.company}
            </p>
            <p className="truncate text-[12.5px] text-[#141414]/55">
              {program.program}
            </p>
          </div>
        </div>
        <p className="mt-5 line-clamp-3 text-[15.5px] leading-[1.5] tracking-[-0.01em]">
          {program.perks}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-dashed border-[#141414]/15 pt-4">
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-medium text-[#141414]/60 ring-1 ring-inset ring-[#141414]/10">
            <GlobeHemisphereWest className="size-3" /> {program.region}
          </span>
          {program.paid ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1e6] px-2 py-0.5 text-[11.5px] font-medium text-[#b4500f] ring-1 ring-inset ring-[#f97316]/25">
              <Coins weight="fill" className="size-3" /> Pays cash
            </span>
          ) : null}
          {front ? (
            <span
              className="ml-auto text-[12px] font-medium"
              style={{ color: PRINT }}
            >
              Apply below ↓
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * The hero's picture: a deck of program cards that deals itself, the front
 * card going to the back every few seconds. Still for reduced motion, and
 * paused while pointed at.
 */
export function HeroDeck({
  programs,
}: {
  programs: readonly AmbassadorProgram[];
}) {
  const reduce = useReducedMotion();
  const [start, setStart] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (reduce || paused || programs.length < 2) return;
    const timer = setInterval(
      () => setStart((value) => (value + 1) % programs.length),
      2800,
    );
    return () => clearInterval(timer);
  }, [reduce, paused, programs.length]);

  const visible = SLOTS.map(
    (_, slot) => programs[(start + slot) % programs.length],
  ).filter(Boolean);
  return (
    <div
      className="relative mx-auto h-[300px] w-full max-w-[400px] lg:mr-0"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-hidden
    >
      <AnimatePresence initial={false}>
        {visible.map((program, slot) => {
          const place = SLOTS[slot];
          return (
            <motion.div
              key={program.id}
              className="absolute inset-x-0 bottom-0 h-[260px]"
              style={{ zIndex: place.z }}
              initial={{ y: -70, scale: 0.86, rotate: 6, opacity: 0 }}
              animate={{
                y: place.y,
                scale: place.scale,
                rotate: place.rotate,
                opacity: place.opacity,
              }}
              exit={{
                y: 60,
                x: 40,
                rotate: 10,
                opacity: 0,
                transition: {
                  duration: 0.5,
                  ease: EASE,
                  opacity: { duration: 0.18 },
                },
              }}
              transition={{ duration: 0.8, ease: EASE }}
            >
              <DeckCard program={program} front={slot === 0} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
