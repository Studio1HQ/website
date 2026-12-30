"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react";
import { Container } from "@/components/home/ui";
import { InkPill } from "@/components/hackathons/hackathon-ui";
import { PixelPhoto } from "@/components/hackathons/pixel-photo";
import { useLineup } from "@/components/hackathons/use-lineup";
import {
  Accent,
  CELL,
  IndexBar,
  MUTED,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import {
  ALSO_AT,
  CLIENT_WORK,
  JOINED,
  type LineupEvent,
} from "@/data/hackathon-lineup";
import { GRAIN, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

const ARROW =
  "size-4 shrink-0 text-[#141414]/40 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#141414]";

/** One finished hackathon: what it was, its numbers, the prizes and the winners. */
function HostedEvent({ event }: { event: LineupEvent }) {
  const { results } = event;
  return (
    <article className="grid gap-2">
      <div
        className={cn(
          "grid gap-8 p-5 sm:p-8",
          results &&
            "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-end lg:gap-14",
          CELL,
        )}
      >
        <div>
          <p className={cn("text-[14px] font-medium", MUTED)}>
            {event.dates} · {event.place}
          </p>
          <h3 className="mt-3 text-[32px] font-medium leading-[1.05] tracking-[-0.05em] sm:text-[42px]">
            {event.name}
          </h3>
          <p
            className={cn(
              "mt-4 max-w-[54ch] text-pretty text-[16px] leading-[1.6]",
              MUTED,
            )}
          >
            {event.summary}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
            {results?.story ? (
              <InkPill href={results.story}>How we ran it</InkPill>
            ) : null}
            <a
              href={event.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[15px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]"
            >
              Visit the site
              <ArrowUpRight weight="bold" className="size-4" />
            </a>
          </div>
        </div>
        {results ? (
          <dl className="grid grid-cols-3 gap-3 border-t border-[#141414]/10 pt-6 sm:gap-6">
            {results.stats.map((stat) => (
              <div key={stat.label} className="flex flex-col">
                <dt
                  className={cn(
                    "order-2 mt-2.5 text-[12.5px] leading-snug sm:text-[14.5px]",
                    MUTED,
                  )}
                >
                  {stat.label}
                </dt>
                <dd className="text-[32px] font-medium leading-none tracking-[-0.055em] sm:text-[56px] lg:text-[60px]">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      {results ? (
        <div className="grid gap-2 lg:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
          <ul
            role="list"
            className={cn("grid grid-cols-3 gap-1.5 p-2 sm:gap-2", CELL)}
          >
            {results.photos.map((photo) => (
              <li key={photo.src}>
                <PixelPhoto
                  {...photo}
                  sizes="(min-width: 1024px) 260px, 33vw"
                  keep="50% 45%"
                  className="aspect-[2/3] sm:aspect-[4/5] lg:aspect-auto lg:h-full lg:min-h-[330px]"
                />
              </li>
            ))}
          </ul>
          <a
            href={results.winnersHref}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("group flex flex-col p-6 sm:p-7", CELL)}
          >
            <span className="flex items-center justify-between gap-3 text-[13px] font-medium text-[#141414]/60">
              {results.final}
              <ArrowUpRight weight="bold" className={ARROW} />
            </span>
            <span className="mt-3 text-[28px] font-medium leading-none tracking-[-0.045em] sm:text-[32px]">
              The <Accent>winners</Accent>
            </span>
            <ol className="mt-6 lg:mt-auto lg:pt-6">
              {results.winners.map((winner) => (
                <li
                  key={winner.place}
                  className="flex items-baseline gap-4 border-t border-[#141414]/10 py-3.5 last:pb-0"
                >
                  <span
                    className="w-8 shrink-0 text-[14px] font-medium tabular-nums"
                    style={{ color: PRINT }}
                  >
                    {winner.place}
                  </span>
                  <span className="min-w-0 flex-1 text-[18px] font-medium tracking-[-0.03em]">
                    {winner.team}
                  </span>
                  <span className={cn("text-right text-[14.5px]", MUTED)}>
                    {winner.project}
                  </span>
                </li>
              ))}
            </ol>
          </a>
        </div>
      ) : null}
    </article>
  );
}

function RowTitle({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-14 md:mt-20">
      <h3 className="text-[24px] font-medium leading-tight tracking-[-0.04em] sm:text-[30px]">
        {title}
      </h3>
      <p
        className={cn(
          "mt-2 max-w-[62ch] text-pretty text-[16px] leading-[1.6]",
          MUTED,
        )}
      >
        {text}
      </p>
    </div>
  );
}

/** A client whose work included a hackathon: the result, large, and what we did. */
function ClientStory({ client }: { client: (typeof CLIENT_WORK)[number] }) {
  return (
    <Link
      href={client.href}
      className={cn(
        "group flex h-full flex-col p-2 sm:max-lg:grid sm:max-lg:grid-cols-2",
        CELL,
      )}
    >
      <span
        className="relative isolate flex min-h-[220px] flex-col justify-between overflow-hidden rounded-[3px] p-5 text-[#141414] sm:p-6 lg:min-h-[250px]"
        style={{ background: PRINT }}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.14] mix-blend-multiply"
          style={{ backgroundImage: GRAIN }}
        />
        <span className="text-[13px] font-medium">The result</span>
        <span className="block">
          <span className="block text-[52px] font-medium leading-[0.92] tracking-[-0.055em] xl:text-[60px]">
            {client.result}
          </span>
          <span className="mt-3 block max-w-[21ch] text-[14.5px] leading-snug">
            {client.label}
          </span>
        </span>
        <span className="absolute right-5 top-5 block size-[76px] rotate-[6deg] overflow-hidden rounded-[8px] bg-[#fbf9f5] shadow-[0_18px_34px_-18px_rgba(80,20,0,0.65)] transition-transform duration-500 ease-out-quint group-hover:rotate-0 group-hover:scale-105 xl:right-6 xl:top-6 xl:size-[88px]">
          <Image
            src={client.logo}
            alt=""
            fill
            sizes="88px"
            className="object-cover"
          />
        </span>
      </span>
      <span className="flex flex-1 flex-col px-3 pb-3 pt-5 sm:px-5 sm:pb-4">
        <span className="text-[22px] font-medium leading-tight tracking-[-0.035em]">
          {client.name}
        </span>
        <span
          className={cn("mt-2 text-pretty text-[15px] leading-[1.55]", MUTED)}
        >
          {client.detail}
        </span>
        <span className="mt-auto block pt-6">
          <span className="flex items-center justify-between gap-3 border-t border-[#141414]/10 pt-4 text-[14.5px] font-medium">
            Read the story
            <ArrowUpRight weight="bold" className={ARROW} />
          </span>
        </span>
      </span>
    </Link>
  );
}

/** Our own hackathons, the ones we joined, and the ones we worked on for clients. */
export function HostedSection({ index }: { index: number }) {
  const { hosted } = useLineup();
  return (
    <PaperSection id="hosted" tone="paper" className="scroll-mt-24 !pt-0">
      <Container>
        <IndexBar index={index} name="Hosted" aside="Results are public" />
        <SectionHead
          title={
            <>
              What we’ve <Accent>hosted</Accent>
            </>
          }
          description="We run our own hackathons, so we know what works before we run yours."
        />
        <div className="mt-10 grid gap-8">
          {hosted.map((event) => (
            <HostedEvent key={event.slug} event={event} />
          ))}
        </div>

        <RowTitle
          title="Hackathons we’ve joined"
          text="Student hackathons and events where we sponsored, mentored or gave a talk."
        />
        {/* Five photos and the rest of the list: three by two, or two by three.
            On phones the first photo and the list each take a full row. */}
        <ul role="list" className="mt-7 grid grid-cols-2 gap-2 lg:grid-cols-3">
          {JOINED.map(({ name, role, when, photo }, index) => (
            <li
              key={name}
              className={cn(
                "flex min-w-0 flex-col p-1.5 sm:p-2",
                CELL,
                index === 0 && "max-sm:col-span-2",
              )}
            >
              <PixelPhoto
                {...photo}
                sizes="(min-width: 1024px) 400px, (min-width: 640px) 50vw, 100vw"
                className="aspect-[5/4]"
              />
              <div className="px-2 pb-3 pt-4 sm:px-4 sm:pb-4 sm:pt-5">
                <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-[17px] font-medium leading-tight tracking-[-0.03em] sm:text-[20px]">
                    {name}
                  </span>
                  <span className={cn("text-[13px] sm:text-[14px]", MUTED)}>
                    {when}
                  </span>
                </p>
                <p
                  className={cn(
                    "mt-1.5 text-[13.5px] leading-snug sm:text-[15px]",
                    MUTED,
                  )}
                >
                  {role}
                </p>
              </div>
            </li>
          ))}
          <li className="min-w-0 max-sm:col-span-2">
            <Link
              href="/events"
              className={cn("group flex h-full flex-col p-6 sm:p-7", CELL)}
            >
              <span className="text-[20px] font-medium leading-tight tracking-[-0.03em]">
                Also at
              </span>
              <ul role="list" className="mt-4 text-[15px]">
                {ALSO_AT.map((name) => (
                  <li key={name} className="border-t border-[#141414]/10 py-3">
                    {name}
                  </li>
                ))}
              </ul>
              <span className="mt-auto flex items-center justify-between gap-3 border-t border-[#141414]/10 pt-4 text-[14.5px] font-medium">
                See every event
                <ArrowUpRight weight="bold" className={ARROW} />
              </span>
            </Link>
          </li>
        </ul>

        <RowTitle
          title="For the teams we work with"
          text="For these teams, a hackathon was one part of the work. This is what all of it led to."
        />
        <ul role="list" className="mt-7 grid gap-2 lg:grid-cols-3">
          {CLIENT_WORK.map((client) => (
            <li key={client.name} className="min-w-0">
              <ClientStory client={client} />
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}
