"use client";

import Image from "next/image";
import { ArrowUpRight, CalendarBlank, MapPin } from "@phosphor-icons/react";
import { Container } from "@/components/home/ui";
import { InkPill } from "@/components/hackathons/hackathon-ui";
import { useLineup } from "@/components/hackathons/use-lineup";
import {
  Accent,
  CELL,
  IndexBar,
  MUTED,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import type { LineupEvent } from "@/data/hackathon-lineup";
import { GRAIN, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

/** The next hackathon, large: its cover, the facts, and the way in. */
function NextEvent({
  event,
  countdown,
}: {
  event: LineupEvent;
  countdown: string | null;
}) {
  const facts = [
    { label: "When", value: event.dates },
    { label: "Where", value: event.place },
    { label: "Who", value: event.teams },
  ];
  return (
    <article
      className={cn(
        "grid gap-2 p-2 xl:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)]",
        CELL,
      )}
    >
      <div className="relative aspect-[16/10] overflow-hidden rounded-[3px] bg-black md:aspect-[2/1] xl:aspect-auto xl:min-h-[430px]">
        <Image
          src={event.cover.src}
          alt={event.cover.alt}
          fill
          sizes="(min-width: 1280px) 720px, 100vw"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col px-3 pb-4 pt-5 sm:px-6 sm:pb-6 xl:px-8 xl:pb-7 xl:pt-7">
        <p
          className="flex min-h-[20px] items-center gap-2.5 text-[14px] font-medium"
          style={{ color: "#c2500a" }}
        >
          <span aria-hidden className="size-2" style={{ background: PRINT }} />
          {countdown ?? "Next up"}
        </p>
        <h3 className="mt-4 text-[32px] font-medium leading-[1.05] tracking-[-0.05em] sm:text-[42px]">
          {event.name}
        </h3>
        <p
          className={cn(
            "mt-4 max-w-[46ch] text-pretty text-[16px] leading-[1.6]",
            MUTED,
          )}
        >
          {event.summary}
        </p>
        <dl className="mt-7 text-[15px] xl:mt-auto xl:pt-7">
          {facts.map((fact) => (
            <div
              key={fact.label}
              className="grid grid-cols-[88px_minmax(0,1fr)] border-t border-[#141414]/10 py-3"
            >
              <dt className={MUTED}>{fact.label}</dt>
              <dd className="font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-5">
          <InkPill href={event.href} external>
            {event.action}
          </InkPill>
        </div>
      </div>
    </article>
  );
}

/** The ones after it: cover and facts side by side. */
function LaterEvent({ event }: { event: LineupEvent }) {
  return (
    <a
      href={event.href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group grid h-full content-start gap-2 p-2 md:max-lg:grid-cols-2 md:max-lg:content-stretch xl:grid-cols-2 xl:content-stretch",
        CELL,
      )}
    >
      <span className="relative block aspect-[16/10] overflow-hidden rounded-[3px] bg-black md:max-lg:aspect-auto md:max-lg:min-h-[250px] xl:aspect-auto xl:min-h-[250px]">
        <Image
          src={event.cover.src}
          alt={event.cover.alt}
          fill
          sizes="(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-700 ease-out-quint group-hover:scale-[1.03] motion-reduce:transform-none"
        />
      </span>
      <span className="flex flex-col px-3 pb-3 pt-4 sm:px-5 sm:pb-4">
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] font-medium text-[#141414]/60">
          <span className="inline-flex items-center gap-1.5">
            <CalendarBlank weight="bold" className="size-3.5 shrink-0" />
            {event.dates}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin weight="bold" className="size-3.5 shrink-0" />
            {event.place}
          </span>
        </span>
        <h3 className="mt-3 text-[25px] font-medium leading-tight tracking-[-0.04em]">
          {event.name}
        </h3>
        <span
          className={cn("mt-2 text-pretty text-[15px] leading-[1.55]", MUTED)}
        >
          {event.summary}
        </span>
        <span className="mt-auto block pt-6">
          <span className="flex items-center justify-between gap-3 border-t border-[#141414]/10 pt-4 text-[14.5px] font-medium">
            {event.action}
            <ArrowUpRight
              weight="bold"
              className="size-4 shrink-0 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]"
            />
          </span>
        </span>
      </span>
    </a>
  );
}

/** The open place in the row, for a company with a product to build on. */
function YourHackathon() {
  return (
    <a
      href="#partners"
      className="group relative isolate flex h-full min-h-[220px] flex-col justify-between gap-8 overflow-hidden rounded-[6px] p-6 text-[#141414] transition-transform duration-500 ease-out hover:-translate-y-1 motion-reduce:transform-none sm:p-7"
      style={{ background: PRINT }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
        style={{ backgroundImage: GRAIN }}
      />
      {/* Pixels stepping up to the corner */}
      <span
        aria-hidden
        className="absolute right-0 top-0 grid grid-cols-4 [--px:18px] sm:[--px:22px]"
      >
        {[1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1].map((on, index) => (
          <span
            key={index}
            className="size-[var(--px)]"
            style={on ? { background: "#141414" } : undefined}
          />
        ))}
      </span>
      <span className="block text-[13px] font-medium">Yours</span>
      <span className="block">
        <span className="block text-[25px] font-medium leading-tight tracking-[-0.04em]">
          Your hackathon?
        </span>
        <span className="mt-2 block max-w-[34ch] text-pretty text-[15px] leading-[1.55]">
          Have a product developers should build with? We&apos;ll design one
          around it.
        </span>
        <span className="mt-6 flex items-center justify-between gap-3 border-t border-[#141414]/25 pt-4 text-[14.5px] font-medium">
          See how we host one
          <ArrowUpRight
            weight="bold"
            className="size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </span>
      </span>
    </a>
  );
}

/** What's coming up: the next hackathon large, the ones after it below. */
export function UpcomingSection({ index }: { index: number }) {
  const { upcoming, countdownTo } = useLineup();
  const [next, ...later] = upcoming;
  return (
    <PaperSection id="hackathons" tone="paper" className="scroll-mt-24">
      <Container>
        <IndexBar index={index} name="Coming up" aside="Free to join" />
        <SectionHead
          title={
            <>
              What’s <Accent>coming up</Accent>
            </>
          }
          description="Pick one and save your place. The next ones will be announced here."
        />
        <div className="mt-10 grid gap-2">
          {next ? (
            <NextEvent event={next} countdown={countdownTo(next)} />
          ) : null}
          <ul
            role="list"
            className="grid gap-2 lg:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)]"
          >
            {later.map((event) => (
              <li key={event.slug} className="min-w-0">
                <LaterEvent event={event} />
              </li>
            ))}
            <li className="min-w-0">
              <YourHackathon />
            </li>
          </ul>
        </div>
      </Container>
    </PaperSection>
  );
}
