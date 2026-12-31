"use client";

import {
  Compass,
  ListChecks,
  PencilSimpleLine,
  RocketLaunch,
  SealCheck,
  type Icon,
} from "@phosphor-icons/react";
import { Container } from "@/components/home/ui";
import { HackathonFloor } from "@/components/hackathons/hackathon-floor";
import { HackathonsHero } from "@/components/hackathons/hackathons-hero";
import { HostSection } from "@/components/hackathons/host-section";
import { HostedSection } from "@/components/hackathons/hosted-section";
import { PixelPhoto } from "@/components/hackathons/pixel-photo";
import { TrackRecord } from "@/components/hackathons/track-record";
import { UpcomingSection } from "@/components/hackathons/upcoming-section";
import type { HackathonFaq, PastPartnership } from "@/data/hackathons";
import type { IndiaMap } from "@/lib/india-map";
import {
  Accent,
  CELL,
  IndexBar,
  MUTED,
  PaperCta,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import { HackathonFaqList, pad } from "@/components/hackathons/hackathon-ui";
import { INK, PAPER_SCOPE, PRINT } from "@/lib/paper";
import { cn } from "@/lib/utils";

type HackathonsPageProps = {
  /** Hackathons Studio1 partnered on before, with their map. */
  track: { partnerships: PastPartnership[]; map: IndiaMap };
  faqs: HackathonFaq[];
};

/* ------------------------------------------------------------------ */
/* Formats: which kind of hackathon fits                               */
/* ------------------------------------------------------------------ */

const FORMATS = [
  {
    name: "Online",
    photo: "/assets/community/buildathon-2026/late.webp",
    alt: "A builder working on a laptop",
    keep: "50% 26%",
    fit: "Reach builders anywhere, at the lowest cost.",
    detail:
      "Anyone can join. It needs steady messages and quick answers to keep people building through the week.",
  },
  {
    name: "In person",
    photo: "/assets/community/buildathon-2026/in-person.webp",
    alt: "Everyone at the Buildathon final, together in front of the screen",
    keep: "50% 50%",
    fit: "Best where you already have users.",
    detail:
      "A day or a weekend in one city or campus. You meet the builders, and it needs a venue, food and a lead on site.",
  },
  {
    name: "Sponsored track",
    photo: "/assets/events/hackspire-2/02.webp",
    alt: "Mentors listening to a team at Hackspire",
    keep: "50% 55%",
    fit: "The quickest way to start.",
    detail:
      "A community or campus hackathon brings the crowd. You bring a track, a prize, mentors and a starter kit.",
  },
  {
    name: "Pull request contest",
    photo: "/assets/events/synchronicity-s2/01.webp",
    alt: "Four builders behind a laptop covered in open-source stickers",
    keep: "50% 62%",
    fit: "For open-source products.",
    detail:
      "Contributors earn rewards for merged pull requests. It pairs well with a launch week.",
  },
];

function Formats({ index }: { index: number }) {
  return (
    <PaperSection id="formats" tone="paper">
      <Container>
        <IndexBar index={index} name="Formats" aside="Pick by goal" />
        <SectionHead
          title={
            <>
              Four ways <Accent>to run one</Accent>
            </>
          }
          description="We start from what you want at the end: projects, contributors, feedback or new users. The format follows."
        />
        <ul
          role="list"
          className="mt-10 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
        >
          {FORMATS.map((format) => (
            <li key={format.name} className={cn("flex flex-col p-2", CELL)}>
              <PixelPhoto
                src={format.photo}
                alt={format.alt}
                keep={format.keep}
                sizes="(min-width: 1024px) 310px, (min-width: 640px) 50vw, 100vw"
                className="aspect-[16/10]"
              />
              <div className="px-4 pb-5 pt-6">
                <h3 className="text-[20px] font-medium leading-tight tracking-[-0.03em]">
                  {format.name}
                </h3>
                <p className="mt-3 text-[15px] font-medium leading-snug">
                  {format.fit}
                </p>
                <p className={cn("mt-2 text-[14.5px] leading-[1.55]", MUTED)}>
                  {format.detail}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* How it works, for participants                                      */
/* ------------------------------------------------------------------ */

const PARTICIPANT_STEPS: { icon: Icon; title: string; description: string }[] =
  [
    {
      icon: Compass,
      title: "Pick a hackathon",
      description:
        "Choose a live or upcoming event, and the track that fits what you want to build.",
    },
    {
      icon: PencilSimpleLine,
      title: "Register",
      description:
        "Fill in the form on the event page: who you are, your team, and the track you're aiming for.",
    },
    {
      icon: ListChecks,
      title: "Finish the pre-hack tasks",
      description:
        "Join the Discord, run the partner quickstart, read the rules. Tick each one off on the event page.",
    },
    {
      icon: RocketLaunch,
      title: "Build and submit",
      description:
        "Build during the event window, then submit your repo, demo video, and write-up before the deadline.",
    },
  ];

function ParticipantSteps({ index }: { index: number }) {
  return (
    <PaperSection id="how-it-works" tone="paper" className="!pt-0">
      <Container>
        <IndexBar index={index} name="How to join" aside="For builders" />
        <SectionHead
          title={
            <>
              From sign-up to <Accent>ready to build</Accent>
            </>
          }
          description="Every Studio1 hackathon runs the same way, so you always know what comes next."
        />
        <div className="mt-10 grid gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className={cn("p-2", CELL)}>
            <PixelPhoto
              src="/assets/community/buildathon-2026/focus.webp"
              alt="A builder in a Buildathon lanyard, deep in the code"
              sizes="(min-width: 1024px) 420px, 100vw"
              keep="50% 14%"
              className="aspect-[4/3] sm:aspect-[16/9] lg:aspect-auto lg:h-full"
            />
          </div>
          <ol className="grid gap-2 sm:grid-cols-2">
            {PARTICIPANT_STEPS.map((step, index) => {
              const StepIcon = step.icon;
              return (
                <li
                  key={step.title}
                  className={cn("flex flex-col gap-10 p-6", CELL)}
                >
                  <span className="flex items-start justify-between">
                    <span
                      className="flex size-11 items-center justify-center text-[#f4efe7]"
                      style={{ background: INK }}
                    >
                      <StepIcon className="size-5" />
                    </span>
                    <span
                      className="text-[13px] font-medium tabular-nums"
                      style={{ color: PRINT }}
                    >
                      {pad(index + 1)}
                    </span>
                  </span>
                  <span className="block">
                    <span className="block text-[20px] font-medium leading-tight tracking-[-0.03em]">
                      {step.title}
                    </span>
                    <span
                      className={cn(
                        "mt-2 block text-[14.5px] leading-[1.55]",
                        MUTED,
                      )}
                    >
                      {step.description}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div
          className="mt-2 flex items-center gap-3 rounded-[6px] px-6 py-5 text-[15px] font-medium text-white"
          style={{ background: PRINT }}
        >
          <SealCheck weight="fill" className="size-5 shrink-0" />
          All tasks ticked off? You&apos;re ready to go.
        </div>
      </Container>
    </PaperSection>
  );
}

/* ------------------------------------------------------------------ */
/* The page                                                            */
/* ------------------------------------------------------------------ */

export function HackathonsPage(props: HackathonsPageProps) {
  // The track record only shows once there are confirmed partnerships, and
  // the sections after it are numbered to match.
  const showTrack = props.track.partnerships.length > 0;
  const afterTrack = showTrack ? 6 : 5;

  return (
    <div className="overflow-x-clip" style={PAPER_SCOPE}>
      <HackathonsHero />
      <HackathonFloor />
      <UpcomingSection index={1} />
      <HostedSection index={2} />
      <HostSection index={3} />
      <Formats index={4} />
      {showTrack ? (
        <TrackRecord
          index={5}
          partnerships={props.track.partnerships}
          map={props.track.map}
        />
      ) : null}
      <ParticipantSteps index={afterTrack} />
      <PaperSection id="faq" tone="paper">
        <Container>
          <IndexBar index={afterTrack + 1} name="FAQ" />
          <SectionHead
            title={
              <>
                Questions, <Accent>answered</Accent>
              </>
            }
            description="For teams thinking about hosting one, then for participants."
          />
          <HackathonFaqList items={props.faqs} />
        </Container>
      </PaperSection>
      <PaperCta
        index={afterTrack + 2}
        title="Want to Host the Next One?"
        description="Tell us about your product and who should build with it. We'll design the hackathon around it."
      />
    </div>
  );
}
