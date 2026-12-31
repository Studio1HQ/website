import type { ReactNode } from "react";
import {
  ArrowUpRight,
  ChatCircleText,
  Code,
  FlagBanner,
  Gift,
  MagnifyingGlass,
  Megaphone,
  SealCheck,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { CLIENT_WORK } from "@/data/hackathon-lineup";
import { cn } from "@/lib/utils";
import {
  EMAIL,
  LINKS,
  MAIL,
  TIERS,
  TIER_ROWS,
  written,
  type Cell,
} from "@/components/prospectus/content";
import {
  COMMUNITY_PARTNERS,
  SPONSOR_LOGOS,
  TEAMS,
  type SizedLogo,
} from "@/components/prospectus/logos";
import {
  Ask,
  BODY,
  CARD,
  Card,
  CardTitle,
  EDGES,
  GAP,
  Hi,
  Page,
  PaperPage,
  Pill,
  Sky,
  TextLink,
} from "@/components/prospectus/ui";

/* The second half of the brochure: what a sponsor gets, and who has been one. */

const ICON = "size-8 text-[#fdba74] lg:size-10";

/** No company names here: the briefs say what builders are asked to do. */
const WAYS: { icon: Icon; name: string; text: string; brief: string }[] = [
  {
    icon: SealCheck,
    name: "Make it the rule",
    text: "Every project has to use your product, and we check that before scoring starts. How well they use it can count the most.",
    brief:
      "Build an app that saves something useful, and brings it back later.",
  },
  {
    icon: FlagBanner,
    name: "Own a track",
    text: "One challenge built around what your product does well, with its own brief and its own prize.",
    brief: "Build an AI app that keeps working when its main model goes down.",
  },
  {
    icon: Gift,
    name: "Add a bonus",
    text: "An optional extra that any project can use, with a prize for the best one. It’s a small first step.",
    brief: "Let your app use the web the way a person does.",
  },
];

export function Ways() {
  return (
    <Page
      id="ways"
      n={8}
      name="Ways to sponsor"
      title="Ways to sponsor"
      lead={
        <>
          Three ways to <Hi>get your product used</Hi>, from the whole event to
          a small extra.
        </>
      }
    >
      <ul className={cn("grid flex-1 lg:grid-cols-3", GAP)}>
        {WAYS.map(({ icon: Mark, name, text, brief }) => (
          <li
            key={name}
            className={cn(
              CARD,
              "flex flex-col p-5 md:grid md:grid-cols-[1.25fr_1fr] md:gap-6 lg:flex lg:gap-0 lg:p-8",
            )}
          >
            <div className="lg:pb-8">
              <Mark className={ICON} />
              <CardTitle className="mt-4 !text-[24px] lg:mt-7 lg:!text-[34px]">
                {name}
              </CardTitle>
              <p className={cn(BODY, "mt-2 lg:mt-3.5")}>{text}</p>
            </div>
            <div className="mt-5 flex flex-col justify-center rounded-[10px] bg-white/[0.09] p-4 md:mt-0 lg:mt-auto lg:p-6">
              <p className="text-[13px] font-medium text-[#fdba74] lg:text-[15px]">
                A brief, for example
              </p>
              <p className="mt-1.5 text-pretty text-[16px] font-medium leading-[1.35] tracking-[-0.02em] lg:mt-2 lg:text-[19px]">
                {brief}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className={cn("grid md:grid-cols-2", GAP)}>
        <Card title="What you bring">
          <Points
            items={[
              "A product anyone can sign up for",
              "A prize, credits or both",
              "Someone to fix sign-up problems fast",
              "Judges and mentors, if you like",
            ]}
          />
        </Card>
        <Card title="What we do">
          <Points
            items={[
              "Write the challenge and rules with you",
              "Find builders and keep them building",
              "Check every project uses your product",
              "Send you the feedback and a report",
            ]}
          />
        </Card>
      </div>
    </Page>
  );
}

function Points({ items }: { items: string[] }) {
  return (
    <ul className={cn(BODY, "mt-3 space-y-2 lg:mt-5 lg:space-y-3")}>
      {items.map((item) => (
        <li
          key={item}
          className="grid grid-cols-[18px_1fr] lg:grid-cols-[24px_1fr]"
        >
          <span
            aria-hidden
            className="mt-[0.5em] size-[7px] rounded-full bg-[#f97316] lg:size-2"
          />
          {item}
        </li>
      ))}
    </ul>
  );
}

const REASONS: { icon: Icon; name: string; text: string }[] = [
  {
    icon: Code,
    name: "They build on it",
    text: "Developers make something real with your product, on a deadline, and show it to a judge.",
  },
  {
    icon: ChatCircleText,
    name: "You hear what’s broken",
    text: "At our last hackathon we asked builders where they got stuck. More than half of the answers came back the same day.",
  },
  {
    icon: MagnifyingGlass,
    name: "You see how people work",
    text: "Their code, their demo and how they explain it. That’s a lot to know before a first interview.",
  },
  {
    icon: Megaphone,
    name: "Communities pass it on",
    text: "24+ campus clubs and developer groups were partners of our last hackathon.",
  },
];

export function WhySponsor() {
  return (
    <Page
      id="why"
      n={9}
      name="Why sponsor us"
      title="Why sponsor us?"
      lead={
        <>
          People remember the tools <Hi>they’ve built something with</Hi>.
        </>
      }
    >
      <div
        className={cn(
          CARD,
          "grid gap-x-12 gap-y-5 p-5 md:px-7 md:py-6 lg:grid-cols-[auto_1fr] lg:items-center lg:px-9 lg:py-10",
        )}
      >
        <p className="-ml-[0.05em] text-[96px] font-medium leading-[0.8] tracking-[-0.07em] text-[#fdba74] md:text-[168px] lg:text-[clamp(190px,17vw,260px)]">
          20.4%
        </p>
        <div className="md:flex md:items-end md:justify-between md:gap-8 lg:block">
          <p className="max-w-[460px] text-pretty text-[20px] font-medium leading-[1.25] tracking-[-0.03em] md:text-[21px] lg:max-w-none lg:text-[29px]">
            more likely to adopt a platform in the following year: developers
            who had been to a hackathon it sponsored.
          </p>
          <p
            className={cn(
              BODY,
              "mt-3 shrink-0 text-white/75 md:mt-0 md:text-right md:text-[13px] lg:mt-5 lg:text-left lg:text-[16px]",
            )}
          >
            1,302 developers at 167 hackathons.{" "}
            <TextLink href={LINKS.study} className="text-white">
              Rice Business
            </TextLink>
          </p>
        </div>
      </div>
      <ul className={cn("grid flex-1 md:grid-cols-2 lg:grid-cols-4", GAP)}>
        {REASONS.map(({ icon: Mark, name, text }) => (
          <li key={name} className={cn(CARD, "p-5 md:p-7 lg:p-7")}>
            <Mark className={ICON} />
            <CardTitle className="mt-4 md:!text-[22px] lg:mt-9 lg:!text-[25px]">
              {name}
            </CardTitle>
            <p
              className={cn(
                BODY,
                "mt-2 md:text-[15px] lg:mt-3 lg:text-[16.5px]",
              )}
            >
              {text}
            </p>
          </li>
        ))}
      </ul>
      <Card
        line
        className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between lg:py-6"
      >
        <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.02em] md:text-[16px] lg:text-[21px]">
          Tell us about your product and we’ll suggest a way in.
        </p>
        <Pill href={MAIL.sponsor} className="self-start md:self-auto">
          Email us
        </Pill>
      </Card>
    </Page>
  );
}

/** The file names of the badges, in the order of TIERS. */
const BADGES = ["title", "gold", "silver", "bronze"] as const;

/**
 * A tier's badge: a solid seal with twelve points and a raised tick, in the
 * tier's own colour. A matte 3D render, 256px, so it stays sharp in print.
 */
function Badge({ tier, className }: { tier: number; className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={`/assets/prospectus/icons/badge-${BADGES[tier]}.webp`}
      alt=""
      width={256}
      height={256}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

/** One cell of the table. A tier that doesn't include the row stays empty. */
function Mark({ cell, tier }: { cell: Cell; tier: number }) {
  if (typeof cell === "number")
    return <span className="font-medium">Up to {cell}</span>;
  return cell ? (
    <>
      <Badge tier={tier} className="mx-auto size-5 lg:size-7" />
      <span className="sr-only">Included</span>
    </>
  ) : (
    <span className="sr-only">Not included</span>
  );
}

export function SponsorTiers() {
  return (
    <Page
      id="tiers"
      n={10}
      name="Sponsor tiers"
      title="Our sponsor tiers"
      lead={
        <>
          What each tier includes. <Hi>Every package is agreed in writing</Hi>.
        </>
      }
    >
      <div className={cn(CARD, "p-3 md:px-4 md:py-3 lg:p-8")}>
        <div className="relative isolate">
          {/* The first tier's column, in one piece from its badge to the last row */}
          <span
            aria-hidden
            className="absolute inset-y-0 left-[38%] -z-10 w-[15.5%] rounded-[10px] bg-[#f97316]/[0.13] ring-1 ring-inset ring-[#f97316]/45 md:left-[48%] md:w-[13%] lg:rounded-[14px]"
          />
          <table className="w-full table-fixed border-separate border-spacing-0 text-[13px] md:text-[13.5px] lg:text-[17px]">
            <caption className="sr-only">
              What each sponsor tier includes
            </caption>
            <colgroup>
              <col className="w-[38%] md:w-[48%]" />
              <col />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <td className="align-bottom pb-2.5 text-[13px] font-medium text-white/60 md:pb-2 lg:pb-4 lg:text-[16px]">
                  What’s included
                </td>
                {TIERS.map((tier, i) => (
                  <th
                    key={tier}
                    scope="col"
                    className="pb-2.5 pt-3 text-center align-bottom text-[13px] font-medium leading-[1.2] tracking-[-0.02em] md:pb-2 md:pt-2.5 md:text-[17px] lg:pb-4 lg:pt-6 lg:text-[24px]"
                  >
                    <Badge
                      tier={i}
                      className="mx-auto mb-1.5 size-9 md:mb-1 md:size-10 lg:mb-3 lg:size-16"
                    />
                    {tier}
                  </th>
                ))}
              </tr>
            </thead>
            {TIER_ROWS.map(({ group, rows }, g) => (
              <tbody key={group}>
                <tr>
                  <th
                    scope="rowgroup"
                    className={cn(
                      "pb-2 pt-5 text-left text-[14px] font-medium leading-[1.2] tracking-[-0.03em] text-[#fdba74] md:pb-1 md:pt-2.5 md:text-[16px] lg:pb-3 lg:pt-10 lg:text-[22px]",
                      !g && "md:pt-1.5 lg:pt-6",
                    )}
                  >
                    {group}
                  </th>
                  <td colSpan={TIERS.length} />
                </tr>
                {rows.map((row) => (
                  <tr
                    key={row.name}
                    className="[&>*]:border-t [&>*]:border-white/[0.13]"
                  >
                    <th
                      scope="row"
                      className="py-2.5 pr-2 text-left font-normal leading-[1.3] text-white/90 md:py-[4.5px] lg:py-[14px]"
                    >
                      {row.name}
                    </th>
                    {row.cells.map((cell, i) => (
                      <td
                        key={TIERS[i]}
                        className="px-0.5 text-center text-[12px] md:text-[13px] lg:text-[16.5px]"
                      >
                        <Mark cell={cell} tier={i} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
            <tbody aria-hidden>
              <tr>
                <td className="h-2 lg:h-4" />
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-col gap-4 border-t border-white/20 pt-4 md:mt-2.5 md:flex-row md:items-center md:justify-between md:pt-2.5 lg:mt-7 lg:pt-7">
          <p className="text-[15px] font-medium leading-[1.4] md:text-[14px] lg:text-[19px]">
            Tell us which one fits, or ask for another mix.
          </p>
          <Pill href={MAIL.quote} className="self-start md:self-auto">
            Ask for a quote
          </Pill>
        </div>
      </div>
      <div className={cn("grid flex-1 md:grid-cols-2", GAP)}>
        <Note
          title="In-kind partner"
          action={<TextLink href={MAIL.inKind}>Offer something</TextLink>}
        >
          Credits, licences, food, swag or a venue. Your logo goes on the event
          site and we thank you at the closing.
        </Note>
        <Note
          title="Community partner"
          action={<TextLink href={MAIL.partner}>Bring your community</TextLink>}
        >
          For clubs and developer groups. We feature you on the site and our
          socials, and keep seats for you at the final.
        </Note>
      </div>
    </Page>
  );
}

/** Words on a piece of torn paper, stretched to fit them. */
function Note({
  title,
  action,
  children,
}: {
  title: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative isolate px-7 py-7 text-[#141414] md:px-7 md:py-5 lg:px-11 lg:py-10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/prospectus/art/note.webp"
        alt=""
        width={1240}
        height={460}
        loading="lazy"
        decoding="async"
        className="absolute -left-[1%] -top-[2%] -z-10 h-[105%] w-[102%] max-w-none"
      />
      <h3 className="text-[21px] font-medium leading-[1.15] tracking-[-0.035em] text-[#9a3412] md:text-[19px] lg:text-[27px]">
        {title}
      </h3>
      <p className="mt-1.5 text-pretty text-[15px] leading-[1.45] md:text-[13.5px] lg:mt-2.5 lg:text-[17px]">
        {children} <span className="whitespace-nowrap">{action}</span>
      </p>
    </div>
  );
}

function Logo({ logo, scale = 1 }: { logo: SizedLogo; scale?: number }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={logo.src}
      alt={logo.name}
      width={Math.round(logo.w * scale)}
      height={Math.round(logo.h * scale)}
      loading="lazy"
      decoding="async"
      className="h-auto max-w-full shrink-0"
    />
  );
}

/** Logos on their own, one to a box, every box the same size. */
const BOX =
  "flex items-center justify-center rounded-[10px] bg-white ring-1 ring-inset ring-[#141414]/10 lg:rounded-[14px]";

/** Every company that has sponsored one of our hackathons, in one list. */
const SPONSORS: (keyof typeof SPONSOR_LOGOS)[] = [
  "Geniffy",
  "Taku",
  "Future AGI",
  "Busbar",
  "CybeDefend",
  "Anchor Browser",
];

export function Sponsors() {
  return (
    <PaperPage
      id="sponsors"
      n={11}
      name="Our sponsors"
      title="Our sponsors"
      lead="The companies that have backed our hackathons so far."
    >
      <ul className={cn("grid flex-1 grid-cols-2 lg:grid-cols-3", GAP)}>
        {SPONSORS.map((name) => (
          <li
            key={name}
            className={cn(
              BOX,
              "min-h-[112px] px-4 md:min-h-[150px] lg:min-h-[210px]",
            )}
          >
            <span className="flex max-w-full justify-center md:[zoom:1.15] lg:[zoom:1.45]">
              <Logo logo={SPONSOR_LOGOS[name]} />
            </span>
          </li>
        ))}
      </ul>
      <Ask href={MAIL.sponsor} action="Sponsor a hackathon">
        Want your logo on this page?
      </Ask>
    </PaperPage>
  );
}

export function CommunityPartners() {
  return (
    <PaperPage
      n={12}
      name="Community partners"
      title="24+ community partners"
      lead="Campus clubs and developer groups that bring their members to our hackathons."
    >
      <ul
        className={cn(
          "grid flex-1 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6",
          GAP,
        )}
      >
        {COMMUNITY_PARTNERS.map((logo) => (
          <li
            key={logo.name}
            className={cn(
              BOX,
              "min-h-[112px] px-3 md:min-h-[96px] lg:min-h-[158px]",
            )}
          >
            <span className="flex max-w-full justify-center lg:[zoom:1.25]">
              <Logo logo={logo} />
            </span>
          </li>
        ))}
      </ul>
    </PaperPage>
  );
}

export function Teams() {
  return (
    <PaperPage
      id="teams"
      n={13}
      name="Teams we’ve worked with"
      title="35+ devtool teams have worked with us"
      lead={
        <>
          Docs, tutorials, launches, GitHub growth and events.{" "}
          <TextLink href={LINKS.caseStudies} className="text-[#141414]">
            Read the case studies.
          </TextLink>
        </>
      }
    >
      <ul
        className={cn(
          "grid flex-1 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7",
          GAP,
        )}
      >
        {TEAMS.map((logo) => (
          <li
            key={logo.name}
            className={cn(
              BOX,
              "min-h-[84px] px-4 md:min-h-[58px] lg:min-h-[112px]",
            )}
          >
            <Logo logo={logo} />
          </li>
        ))}
      </ul>
      <ul className={cn("grid md:grid-cols-3", GAP)}>
        {CLIENT_WORK.map((client) => (
          <li key={client.name} className="grid">
            <a
              href={`${LINKS.site}${client.href}`}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(CARD, "group flex flex-col p-5 md:p-4 lg:p-7")}
            >
              <span className="flex items-center justify-between gap-3 text-[15px] font-medium md:text-[14px] lg:text-[18px]">
                {client.name}
                <ArrowUpRight
                  weight="bold"
                  className="size-4 text-[#f97316] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 lg:size-5"
                />
              </span>
              <span className="mt-4 text-[44px] font-medium leading-[0.9] tracking-[-0.055em] text-[#fdba74] md:mt-3 md:text-[34px] lg:mt-7 lg:text-[62px]">
                {client.result}
              </span>
              <span className="mt-2.5 text-pretty text-[14.5px] leading-[1.4] text-white/80 md:text-[12.5px] lg:mt-4 lg:text-[16px]">
                {client.label}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </PaperPage>
  );
}

const DOORS = [
  {
    name: "Sponsor a hackathon",
    text: "Tell us about your product. We’ll suggest a track and send a quote.",
    href: MAIL.sponsor,
  },
  {
    name: "Host one with us",
    text: "For companies, colleges and communities who want their own.",
    href: MAIL.host,
  },
  {
    name: "Book a call",
    text: "Pick a time that suits you.",
    href: LINKS.call,
  },
  {
    name: "Bring us to your campus",
    text: "Apply for speakers, mentors and swag for your event.",
    href: LINKS.campus,
  },
];

const SOCIALS = [
  ["Discord", LINKS.discord],
  ["Luma", LINKS.luma],
  ["LinkedIn", LINKS.linkedin],
  ["X", LINKS.x],
  ["Instagram", LINKS.instagram],
] as const;

export function Contact() {
  return (
    <section
      id="contact"
      aria-label="Contact"
      className="pros-sheet relative isolate flex scroll-mt-[60px] flex-col overflow-hidden bg-[#dc4c0b] text-white"
    >
      <Sky />
      <div
        className={cn(
          EDGES,
          "flex flex-1 flex-col pb-14 pt-6 md:pt-6 lg:pb-24 lg:pt-16 print:pb-9",
        )}
      >
        <div className="relative -mx-1.5 flex flex-1 flex-col overflow-hidden rounded-[16px] bg-[#100e0d] px-5 pt-9 sm:-mx-3 md:-mx-6 md:px-6 md:pt-14 lg:-mx-5 lg:rounded-[22px] lg:px-5 lg:pt-20 min-[1400px]:-mx-12 min-[1400px]:px-12">
          <p className="text-[18px] font-medium text-[#fdba74] md:text-[20px] lg:text-[26px]">
            Thank you for reading
          </p>
          <h2 className="mt-2 text-[52px] font-medium leading-[0.95] tracking-[-0.06em] md:text-[84px] lg:mt-3 lg:text-[128px]">
            Let’s plan one
          </h2>
          <ul className="mt-9 grid border-b border-white/20 md:mt-10 md:grid-cols-2 md:gap-x-8 md:border-b-0 lg:mt-16 lg:gap-x-12">
            {DOORS.map((door) => (
              <li key={door.name} className="border-t border-white/20">
                <a
                  href={door.href}
                  {...(door.href.startsWith("http")
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                  className="group flex h-full items-start justify-between gap-5 py-5 lg:py-8"
                >
                  <span>
                    <span className="block text-[23px] font-medium leading-[1.1] tracking-[-0.04em] transition-colors group-hover:text-[#fdba74] lg:text-[34px]">
                      {door.name}
                    </span>
                    <span
                      className={cn(
                        BODY,
                        "mt-1.5 block text-white/70 lg:mt-2.5",
                      )}
                    >
                      {door.text}
                    </span>
                    <span className="mt-2 hidden text-[13.5px] font-medium text-[#fdba74] print:block">
                      {written(door.href)}
                    </span>
                  </span>
                  <ArrowUpRight
                    weight="bold"
                    className="mt-1 size-5 shrink-0 text-[#f97316] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 lg:mt-1.5 lg:size-7 print:hidden"
                  />
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-col gap-5 md:mt-6 lg:mt-12 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <p className="text-[22px] font-medium leading-[1.2] tracking-[-0.04em] [overflow-wrap:anywhere] md:text-[34px] lg:text-[44px]">
              <a
                href={`mailto:${EMAIL}`}
                className="transition-colors hover:text-[#fdba74]"
              >
                {EMAIL}
              </a>
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[16px] md:text-[15px] lg:pb-2 lg:text-[18px]">
              {SOCIALS.map(([name, href]) => (
                <li key={name}>
                  <TextLink href={href}>{name}</TextLink>
                </li>
              ))}
            </ul>
          </div>
          {/* The two hands from our community banner, with our mark between them */}
          <div
            aria-hidden
            className="-mx-5 mt-12 flex flex-1 items-end justify-between pb-10 md:-mx-6 md:mt-10 md:pb-12 lg:-mx-5 lg:mt-20 lg:pb-16 min-[1400px]:-mx-12"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/prospectus/art/hand-left.png"
              alt=""
              width={1220}
              height={628}
              loading="lazy"
              decoding="async"
              className="h-auto w-[41%]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/prospectus/art/mark.svg"
              alt=""
              width={160}
              height={160}
              loading="lazy"
              decoding="async"
              className="mb-[7%] h-auto w-[9%]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/prospectus/art/hand-right.png"
              alt=""
              width={1220}
              height={644}
              loading="lazy"
              decoding="async"
              className="h-auto w-[41%]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/** The bar's links to the pages people look for. */
const PAGES = [
  ["About", "#about"],
  ["Past hackathons", "#past"],
  ["What’s next", "#next"],
  ["Ways to sponsor", "#ways"],
  ["Tiers", "#tiers"],
  ["Contact", "#contact"],
];

/** The bar that stays on top while reading on screen. */
export function Bar({ pdf }: { pdf: string }) {
  return (
    <header className="pros-screen sticky top-0 z-50 bg-[#100e0d] text-white">
      <div
        className={cn(
          EDGES,
          "flex h-[60px] items-center justify-between gap-4",
        )}
      >
        <a
          href={LINKS.site}
          aria-label="Studio1, home page"
          className="shrink-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/prospectus/studio1-on-dark.svg"
            alt="Studio1"
            width={669}
            height={160}
            className="h-[25px] w-auto"
          />
        </a>
        <nav
          aria-label="Pages"
          className="hidden items-center gap-6 text-[14.5px] font-medium text-white/80 lg:flex xl:gap-8"
        >
          {PAGES.map(([name, href]) => (
            <a
              key={href}
              href={href}
              className="transition-colors hover:text-white"
            >
              {name}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Pill
            href={pdf}
            download="Studio1 hackathon brochure.pdf"
            look="outline"
            className="!min-h-10 !px-4 !text-[14px]"
          >
            <span className="max-[430px]:hidden">Download</span> PDF
          </Pill>
          <Pill
            href={MAIL.sponsor}
            look="orange"
            className="!min-h-10 !px-4 !text-[14px]"
          >
            Talk to us
          </Pill>
        </div>
      </div>
    </header>
  );
}
