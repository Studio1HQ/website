import {
  ArrowUpRight,
  Browser,
  Certificate,
  EnvelopeSimple,
  ListChecks,
  Ranking,
  Star,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { DiscordIcon } from "@/components/community/discord-icon";
import { cn } from "@/lib/utils";
import {
  ALSO_AT_HACKATHONS,
  JOINED_HACKATHONS,
  LINKS,
  MAIL,
  OURS,
  SCORES,
  STEPS,
} from "@/components/prospectus/content";
import { COLLEGES } from "@/components/prospectus/logos";
import type { PhotoName } from "@/components/prospectus/photos";
import {
  Ask,
  BODY,
  CARD,
  Card,
  CardTitle,
  GAP,
  Hi,
  Numbers,
  Page,
  PaperPage,
  Pill,
  Shot,
  Sky,
  Taped,
  TextLink,
} from "@/components/prospectus/ui";

/* The first half of the brochure: who Studio1 is and what it has run. */

/**
 * The prints on the cover, hanging from its corners around the name. The first
 * places are for phones and A4, the lg: ones for wide screens.
 */
const SCATTER: { name: PhotoName; tilt: number; place: string }[] = [
  {
    name: "akig",
    tilt: -4,
    place: "left-[4%] top-[4%] w-[46%] lg:left-[4%] lg:top-[8%] lg:w-[21%]",
  },
  {
    name: "hall",
    tilt: 3.5,
    place:
      "right-[4%] top-[5.5%] w-[46%] lg:right-[3.5%] lg:top-[9%] lg:w-[24%]",
  },
  {
    name: "sync",
    tilt: 3,
    place:
      "bottom-[14%] left-[3%] w-[43%] lg:bottom-[13%] lg:left-[2.5%] lg:w-[17%]",
  },
  {
    name: "spire",
    tilt: -3.5,
    place:
      "bottom-[13%] right-[3%] w-[43%] lg:bottom-[12%] lg:right-[2.5%] lg:w-[17.5%]",
  },
  {
    name: "focus",
    tilt: 5,
    place:
      "right-[9%] top-[21%] w-[18%] max-sm:hidden lg:bottom-[8%] lg:left-[18.5%] lg:right-auto lg:top-auto lg:w-[11.5%]",
  },
  {
    name: "think",
    tilt: 4,
    place:
      "bottom-[17%] left-[39%] w-[21%] lg:bottom-[8%] lg:left-auto lg:right-[19.5%] lg:w-[10.5%]",
  },
];

export function Cover() {
  return (
    <section
      aria-label="Cover"
      className="pros-sheet relative isolate flex min-h-[calc(100svh/var(--s1-zoom,1)-60px)] flex-col items-center justify-center overflow-hidden bg-[#dc4c0b] py-[300px] text-center text-[#fff8ee] lg:min-h-[max(600px,calc(100svh/var(--s1-zoom,1)-60px))] lg:py-10"
    >
      <Sky first />
      {SCATTER.map(({ name, tilt, place }) => (
        <Taped
          key={name}
          first
          name={name}
          tilt={tilt}
          className={cn("absolute", place)}
        />
      ))}
      <div className="relative px-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/prospectus/studio1-cream.svg"
          alt="Studio1"
          width={669}
          height={160}
          className="mx-auto h-auto w-[230px] md:w-[400px] lg:w-[min(480px,33vw)]"
        />
        <h1 className="mt-6 text-[25px] font-medium leading-[1.1] tracking-[-0.045em] md:mt-8 md:text-[40px] lg:text-[46px]">
          Hackathon brochure 2027
        </h1>
        <p className="mt-2.5 text-[15px] font-medium leading-[1.4] md:text-[17px] lg:mt-3 lg:text-[19px]">
          For sponsors, hosts and campuses
        </p>
      </div>
    </section>
  );
}

const ABOUT: { title: string; text: string }[] = [
  {
    title: "What is Studio1?",
    text: "A developer marketing and DevRel agency. We help devtool and AI teams with docs, tutorials, launches and open-source growth.",
  },
  {
    title: "What do we run?",
    text: "Hackathons, for our own community and for the companies we work with. Online, in person, or one after the other.",
  },
  {
    title: "Who takes part?",
    text: "Builders from our Discord, campus clubs and developer groups. 24+ communities have been partners of our hackathons.",
  },
  {
    title: "Why work with us?",
    text: "At a hackathon, developers stop reading about a product and start using it. We plan it, fill it and run it, and tell you what they said.",
  },
];

export function About() {
  return (
    <Page
      id="about"
      n={1}
      name="About us"
      title="About Studio1"
      lead={
        <>
          We help devtool and AI teams get{" "}
          <Hi>developers building with their product</Hi>. Hackathons are one of
          the ways we do it.
        </>
      }
    >
      <Numbers
        items={[
          ["35+", "devtool teams so far"],
          ["47+", "developer events"],
          ["9+", "cities in Asia and Europe"],
          ["1,200+", "people on our Discord"],
        ]}
      />
      <div
        className={cn(
          "grid flex-1 md:grid-rows-[1fr_auto] lg:grid-cols-12 lg:grid-rows-none",
          GAP,
        )}
      >
        <Shot
          name="stage"
          keep="0% 12%"
          className="aspect-[16/10] md:order-last md:aspect-[2/1] lg:order-none lg:col-span-5 lg:aspect-auto"
        />
        <ul className={cn("grid md:grid-cols-2 lg:col-span-7", GAP)}>
          {ABOUT.map(({ title, text }) => (
            <li key={title} className="grid">
              <Card title={title}>
                <p className={BODY}>{text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </div>
    </Page>
  );
}

export function PastHackathons() {
  return (
    <Page
      id="past"
      n={2}
      name="Past hackathons"
      title="Past hackathons"
      lead={
        <>
          We run our own, and we <Hi>sponsor, mentor and speak</Hi> at others.
        </>
      }
    >
      <article
        className={cn(
          CARD,
          "grid flex-1 p-2 md:grid-rows-[1fr_auto] lg:grid-cols-12 lg:grid-rows-none lg:p-2.5",
        )}
      >
        <Shot
          name="everyone"
          keep="50% 42%"
          className="aspect-[16/10] !rounded-[8px] md:aspect-auto md:min-h-[240px] lg:col-span-7 lg:min-h-[440px]"
        />
        <div className="px-3 pb-3 pt-5 md:grid md:grid-cols-[1fr_auto] md:items-center md:gap-x-7 md:px-3.5 md:pb-2.5 md:pt-4 lg:col-span-5 lg:flex lg:flex-col lg:items-start lg:justify-center lg:px-8 lg:py-8">
          <div>
            <p className="inline-flex rounded-full bg-[#f97316] px-3 py-1 text-[13px] font-medium leading-[1.3] text-[#141414] lg:px-3.5 lg:text-[14.5px]">
              Run by us
            </p>
            <h3 className="mt-3 text-[30px] font-medium leading-[1.05] tracking-[-0.045em] md:text-[30px] lg:mt-5 lg:text-[46px]">
              {OURS.name}
            </h3>
            <p className="mt-2 text-[15px] font-medium leading-[1.4] text-[#fdba74] md:text-[14px] lg:mt-3 lg:text-[18px]">
              {OURS.dates}
            </p>
            <p className={cn(BODY, "mt-2 lg:mt-3")}>{OURS.text}</p>
          </div>
          <dl className="mt-5 grid grid-cols-3 gap-x-3 rounded-[10px] bg-white/[0.09] px-4 py-4 md:mt-0 md:grid-cols-1 md:gap-y-3.5 md:px-5 lg:mt-8 lg:w-full lg:grid-cols-3 lg:gap-x-4 lg:rounded-[14px] lg:px-6 lg:py-6">
            {OURS.numbers.map(([value, label]) => (
              <div key={label} className="flex flex-col">
                <dt className="order-2 mt-1.5 text-[12.5px] font-medium leading-[1.25] text-[#fdba74] lg:mt-2 lg:text-[15px]">
                  {label}
                </dt>
                <dd className="text-[27px] font-medium leading-[0.95] tracking-[-0.05em] lg:text-[40px]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
      <ul className={cn("grid grid-cols-2 md:grid-cols-4", GAP)}>
        {JOINED_HACKATHONS.map((hackathon) => (
          <li
            key={hackathon.name}
            className={cn(CARD, "flex flex-col p-2 lg:p-2.5")}
          >
            <Shot
              name={hackathon.photo}
              keep={hackathon.keep}
              className="aspect-[4/3] !rounded-[8px]"
            />
            <div className="px-2 pb-2 pt-3 md:px-1.5 md:pb-1.5 lg:px-3.5 lg:pb-3.5 lg:pt-5">
              <h3 className="text-[17px] font-medium leading-[1.15] tracking-[-0.03em] md:text-[15.5px] lg:text-[24px]">
                {hackathon.name}
              </h3>
              <p className="mt-1 text-pretty text-[13.5px] font-medium leading-[1.3] text-[#fdba74] md:text-[12.5px] lg:mt-2 lg:text-[16px]">
                {hackathon.role}
              </p>
              <p className="mt-0.5 text-[13px] leading-[1.3] text-white/65 md:text-[12px] lg:mt-1 lg:text-[15px]">
                {hackathon.when}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p
        className={cn(
          CARD,
          "text-pretty px-5 py-4 text-[15px] leading-[1.5] md:text-[13.5px] lg:px-8 lg:py-6 lg:text-[17px]",
        )}
      >
        <span className="font-medium text-[#fdba74]">Also at</span>{" "}
        <span className="text-white/85">
          {ALSO_AT_HACKATHONS.map((name, index) => (
            <span key={name}>
              <span className="whitespace-nowrap">{name}</span>
              {index < ALSO_AT_HACKATHONS.length - 1 ? ", " : ". "}
            </span>
          ))}
        </span>
        <TextLink href={LINKS.hackathons} className="whitespace-nowrap">
          See them all
        </TextLink>
      </p>
    </Page>
  );
}

export function HowWeRun() {
  return (
    <Page
      n={3}
      name="How we run one"
      title="How we run one"
      lead={
        <>
          <Hi>Seven steps</Hi>, from the first call to the report.
        </>
      }
    >
      <div
        className={cn(
          "grid flex-1 md:grid-cols-[1fr_224px] lg:grid-cols-12",
          GAP,
        )}
      >
        <div className={cn(CARD, "p-5 md:py-4 lg:col-span-8 lg:px-9 lg:py-6")}>
          <ol className="flex h-full flex-col justify-between">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="grid grid-cols-[40px_1fr] items-start gap-x-3 border-t border-white/15 py-3.5 first:border-t-0 lg:grid-cols-[76px_1fr] lg:py-[22px]"
              >
                <span className="text-[17px] font-medium tabular-nums leading-[1.25] tracking-[-0.03em] text-[#fdba74] md:text-[16px] lg:text-[24px] lg:leading-[1.2]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-[17px] font-medium leading-[1.25] tracking-[-0.025em] md:text-[16px] lg:text-[24px] lg:leading-[1.2]">
                    {step.title}
                  </h3>
                  <p className={cn(BODY, "mt-1 text-white/75 lg:mt-2")}>
                    {step.text}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className={cn("flex flex-col lg:col-span-4", GAP)}>
          <Shot
            name="mac"
            keep="50% 30%"
            className="aspect-[5/4] md:aspect-auto md:min-h-[230px] md:flex-1"
          />
          <Card title="How projects are scored">
            <ul className="mt-4 space-y-3 lg:mt-6 lg:space-y-5">
              {SCORES.map((s, i) => (
                <li key={s.name}>
                  <p className="flex justify-between gap-3 text-[15px] leading-[1.3] md:text-[13px] lg:text-[17px]">
                    {s.name}{" "}
                    <span className="font-medium tabular-nums">{s.share}%</span>
                  </p>
                  <span
                    aria-hidden
                    className="mt-1.5 block h-[7px] overflow-hidden rounded-full bg-white/15 lg:h-2"
                  >
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        i ? "bg-[#fff8ee]" : "bg-[#f97316]",
                      )}
                      style={{ width: `${(s.share / 30) * 100}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            <p
              className={cn(
                BODY,
                "mt-5 text-white/75 md:text-[13px] lg:mt-7 lg:text-[16px]",
              )}
            >
              From our last rule book. We set the weights with you. Past judges
              came from Accenture, EY GDS, CreoWis, BechoHub and sync. labs (YC
              W24).
            </p>
          </Card>
        </div>
      </div>
    </Page>
  );
}

/**
 * In the order a hackathon needs them. The two that are products show their
 * own logo: One Forms its wordmark, Discord its mark in Discord's own colours.
 */
const TOOLS: {
  icon?: Icon;
  brand?: "one-forms" | "discord";
  name: string;
  when: "Before" | "During" | "After";
  text: string;
  href?: string;
  link?: string;
}[] = [
  {
    icon: Browser,
    name: "Event site",
    when: "Before",
    text: "Rules, dates, judges, partners and results in one place.",
    href: LINKS.buildathon,
    link: "See one",
  },
  {
    brand: "one-forms",
    name: "Forms",
    when: "Before",
    text: "One Forms is our own form builder. Judges apply through it.",
    href: LINKS.forms,
    link: "Try it",
  },
  {
    icon: ListChecks,
    name: "Problem statements",
    when: "Before",
    text: "Real local problems and an open track. One click copies them for a coding agent.",
    href: LINKS.problems,
    link: "Read a set",
  },
  {
    icon: EnvelopeSimple,
    name: "Email",
    when: "During",
    text: "Confirmations, reminders and results, sent from our own dashboard.",
  },
  {
    brand: "discord",
    name: "Discord",
    when: "During",
    text: "One place to ask for help, before and during the build.",
  },
  {
    icon: Ranking,
    name: "Leaderboard",
    when: "After",
    text: "Scores for the top teams, and a page for each winner to share.",
    href: LINKS.leaderboard,
    link: "See one",
  },
  {
    icon: Certificate,
    name: "Certificates",
    when: "After",
    text: "Each has a QR code that opens a page confirming we issued it.",
    href: LINKS.certificates,
    link: "Look one up",
  },
  {
    icon: Star,
    name: "Hall of fame",
    when: "After",
    text: "What builders posted about their projects on X and LinkedIn.",
    href: LINKS.hallOfFame,
    link: "See one",
  },
];

/** The square an icon sits in. */
const TILE =
  "flex size-11 items-center justify-center rounded-[10px] lg:size-[60px] lg:rounded-[14px]";

export function Tools() {
  return (
    <Page
      n={4}
      name="What we run it on"
      title="What we run it on"
      lead={
        <>
          Everything a hackathon needs, already set up and{" "}
          <Hi>ready for yours</Hi>.
        </>
      }
    >
      {/* Two to a row on a phone, so eight cards are four short rows */}
      <ul className={cn("grid flex-1 grid-cols-2 lg:grid-cols-4", GAP)}>
        {TOOLS.map(({ icon: Mark, brand, name, when, text, href, link }) => (
          <li
            key={name}
            className={cn(
              CARD,
              "flex flex-col p-3.5 sm:p-5 md:p-[18px] lg:p-7",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              {brand === "one-forms" ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src="/assets/prospectus/logos/one-forms.svg"
                  alt="One Forms"
                  width={346}
                  height={124}
                  loading="lazy"
                  decoding="async"
                  className="h-11 w-auto max-w-full object-contain object-left lg:h-[60px]"
                />
              ) : brand === "discord" ? (
                <span className={cn(TILE, "bg-[#5865F2]")}>
                  <DiscordIcon className="size-7 text-white lg:size-[38px]" />
                </span>
              ) : Mark ? (
                <span className={cn(TILE, "bg-white/[0.09]")}>
                  <Mark className="size-6 text-[#fdba74] lg:size-8" />
                </span>
              ) : null}
              <span className="rounded-full bg-white/[0.09] px-2.5 py-1.5 text-[12px] font-medium leading-none text-white/75 max-sm:hidden lg:px-3 lg:text-[13.5px]">
                {when}
              </span>
            </div>
            <CardTitle className="mt-3.5 max-sm:text-[17px] sm:mt-4 lg:mt-8">
              {name}
            </CardTitle>
            <p
              className={cn(
                BODY,
                "mt-1.5 max-sm:text-[13.5px] max-sm:leading-[1.42] lg:mt-2.5",
              )}
            >
              {text}
            </p>
            {href ? (
              <p className="mt-auto pt-3 text-[14px] sm:text-[15px] md:text-[14px] lg:pt-6 lg:text-[16px]">
                <TextLink href={href}>{link}</TextLink>
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </Page>
  );
}

const NEXT: {
  photo: PhotoName;
  name: string;
  facts: string;
  text: string;
  href: string;
  link: string;
}[] = [
  {
    photo: "nyh",
    name: "New Year’s Hack 2027",
    facts: "16 to 31 January 2027. Online, solo, free.",
    text: "Builders finish an old project or start a new one. Two sponsor tracks and an optional bonus.",
    href: LINKS.newYearsHack,
    link: "Open the site",
  },
  {
    photo: "bh",
    name: "Builder House ’27",
    facts: "Dates coming soon. Online, then Kolkata. Teams of 2 to 4.",
    text: "48 hours of building online, then a 12-hour final in person. The waitlist is open.",
    href: LINKS.builderHouse,
    link: "Open the site",
  },
  {
    photo: "yours",
    name: "Yours",
    facts: "Your product, your dates, online or in your city.",
    text: "Tell us what you want developers to build. We write the challenge around it, find the builders and run the event.",
    href: MAIL.host,
    link: "Host one with us",
  },
];

export function ComingUp() {
  return (
    <Page
      id="next"
      n={5}
      name="Coming up"
      title="What’s next"
      lead={
        <>
          Two hackathons of our own, and <Hi>room for yours</Hi>.
        </>
      }
    >
      <ul className={cn("grid flex-1 lg:grid-cols-3", GAP)}>
        {NEXT.map((event) => (
          <li
            key={event.name}
            className={cn(
              CARD,
              "flex flex-col p-2 md:grid md:grid-cols-[1fr_1.12fr] lg:flex lg:p-2.5",
            )}
          >
            <Shot
              name={event.photo}
              className="aspect-[8/5] !rounded-[8px] md:aspect-auto lg:aspect-[8/5]"
            />
            <div className="flex flex-1 flex-col items-start px-3 pb-3 pt-5 md:px-5 md:py-4 lg:px-5 lg:pb-5 lg:pt-7">
              <h3 className="text-[27px] font-medium leading-[1.05] tracking-[-0.045em] md:text-[28px] lg:text-[34px]">
                {event.name}
              </h3>
              <p className="mt-2.5 text-[15px] font-medium leading-[1.4] text-[#fdba74] md:text-[14px] lg:mt-3.5 lg:text-[17px]">
                {event.facts}
              </p>
              <p className={cn(BODY, "mb-6 mt-2 md:mb-4 lg:mb-8")}>
                {event.text}
              </p>
              <Pill href={event.href} className="mt-auto">
                {event.link} <ArrowUpRight weight="bold" className="size-4" />
              </Pill>
            </div>
          </li>
        ))}
      </ul>
      <Card
        line
        className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between lg:py-6"
      >
        <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.02em] md:text-[16px] lg:text-[21px]">
          Want your product in the next one?
        </p>
        <Pill href={MAIL.next} className="self-start md:self-auto">
          Ask what’s still open
        </Pill>
      </Card>
    </Page>
  );
}

const MET: { photo: PhotoName; label: string; tilt: number; tape?: boolean }[] =
  [
    { photo: "akig", label: "AKI Hacks", tilt: -1 },
    { photo: "blr", label: "Bengaluru Cloud and AI", tilt: 1.2 },
    { photo: "athens", label: "CityJS Athens", tilt: -1.2, tape: false },
    { photo: "alicante", label: "React Alicante", tilt: 1.2, tape: false },
    { photo: "talk", label: "Hackspire", tilt: -1.2 },
  ];

const CITIES: [name: string, file: string][] = [
  ["Kolkata", "kolkata"],
  ["Bengaluru", "bengaluru"],
  ["Delhi NCR", "delhi-ncr"],
  ["Taipei", "taipei"],
  ["Singapore", "singapore"],
  ["Istanbul", "istanbul"],
  ["Athens", "athens"],
  ["Alicante", "alicante"],
  ["Sri Lanka", "sri-lanka"],
];

export function Community() {
  return (
    <Page
      id="community"
      n={6}
      name="Our community"
      title="Where developers show up and build"
      lead={
        <>
          We meet in person all year. We hosted some of these events. At others
          we <Hi>spoke, mentored or sponsored</Hi>.
        </>
      }
    >
      <ul className="grid flex-1 grid-cols-2 gap-4 pt-2 md:grid-cols-3 md:grid-rows-3 md:gap-5 lg:grid-cols-4 lg:grid-rows-[auto_auto] lg:gap-7">
        {MET.map(({ photo, label, tilt, tape }, index) => (
          <li
            key={photo}
            className={cn(
              "flex min-w-0",
              index === 0 && "col-span-2 md:row-span-2",
            )}
          >
            <Taped
              name={photo}
              label={label}
              tilt={tilt}
              tape={tape}
              className={index ? "aspect-[4/3] w-full" : "w-full"}
            />
          </li>
        ))}
        {/* A number, not an invitation: the brochure has no "join" buttons */}
        <li
          className={cn(
            CARD,
            "flex flex-col justify-center p-5 max-md:col-span-2 lg:col-span-4 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:px-8 lg:py-6",
          )}
        >
          <p className="flex flex-col lg:flex-row lg:items-baseline lg:gap-4">
            <span className="text-[42px] font-medium leading-[0.95] tracking-[-0.055em] lg:text-[52px]">
              1,200+
            </span>
            <span className="mt-2 text-[14px] font-medium leading-[1.25] text-[#fdba74] md:text-[13.5px] lg:mt-0 lg:text-[19px]">
              people on our Discord
            </span>
          </p>
          <p
            className={cn(
              BODY,
              "mt-3 max-w-[480px] text-white/75 md:max-lg:hidden lg:mt-0 lg:text-right",
            )}
          >
            Where builders ask for help, before and during every build.
          </p>
        </li>
      </ul>
      <ul className="mt-2 grid grid-cols-3 gap-y-5 rounded-[14px] bg-[#fbf9f5] px-3 py-5 text-[#141414] md:grid-cols-9 md:px-2 md:py-4 lg:mt-3 lg:rounded-[18px] lg:px-5 lg:py-7">
        {CITIES.map(([city, file]) => (
          <li key={city} className="flex flex-col items-center px-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/assets/community/cities/${file}.svg`}
              alt=""
              width={300}
              height={176}
              loading="lazy"
              decoding="async"
              className="h-auto w-full max-w-[104px]"
            />
            <span className="mt-1.5 whitespace-nowrap text-[13px] font-medium leading-none tracking-[-0.02em] md:text-[12px] lg:mt-3 lg:text-[16px]">
              {city}
            </span>
          </li>
        ))}
      </ul>
    </Page>
  );
}

/** Our sessions on campus. On paper each shows where to find it, in words. */
const SESSIONS: {
  college: keyof typeof COLLEGES;
  when: string;
  what: string;
  href: string;
  link: string;
  paper: string;
}[] = [
  {
    college: "RCC Institute of Information Technology",
    when: "2 December 2026",
    what: "Voice Agents 101. 350+ people registered.",
    href: `${LINKS.events}#d-5895fcca-93eb-4095-9128-372b73b10724`,
    link: "See the session",
    paper: "studio1hq.com/events",
  },
  {
    college: "Jadavpur University",
    when: "27 November 2026",
    what: "A Studio1 session on campus.",
    href: `${LINKS.events}#d-7f7cbd28-64c0-43f2-bbcc-ece89d0751ad`,
    link: "See the session",
    paper: "studio1hq.com/events",
  },
  {
    college: "University of Calcutta",
    when: "15 January 2027",
    what: "Coming next.",
    href: LINKS.luma,
    link: "Our Luma calendar",
    paper: "luma.com/studio1",
  },
];

export function Campus() {
  return (
    <PaperPage
      id="campus"
      n={7}
      name="On campus"
      title="Studio1 Across the Campus"
      lead="College clubs and communities apply, and we bring speakers, mentors, swag and introductions to devtool sponsors."
    >
      <div className={cn("grid md:flex-1 md:grid-cols-[1fr_1.32fr]", GAP)}>
        <Shot
          name="speaker"
          keep="50% 20%"
          className="aspect-[4/5] md:aspect-auto md:min-h-[280px] lg:min-h-[560px]"
        />
        <div className={cn("grid grid-cols-2 md:grid-rows-[1.25fr_1fr]", GAP)}>
          <Shot
            name="hall"
            keep="50% 55%"
            className="col-span-2 aspect-[17/10] md:aspect-auto"
          />
          <Shot
            name="audience"
            keep="50% 45%"
            className="aspect-[4/3] md:aspect-auto"
          />
          <Shot
            name="swag"
            keep="50% 30%"
            className="aspect-[4/3] md:aspect-auto"
          />
        </div>
      </div>
      <ul className={cn("grid md:grid-cols-3", GAP)}>
        {SESSIONS.map((session) => {
          const logo = COLLEGES[session.college];
          return (
            <li
              key={session.college}
              className="flex flex-col rounded-[14px] bg-white p-5 ring-1 ring-inset ring-[#141414]/10 md:p-4 lg:rounded-[18px] lg:p-7"
            >
              <span className="flex h-14 items-center lg:h-20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logo.src}
                  alt=""
                  width={logo.w}
                  height={logo.h}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-auto max-w-full object-contain object-left"
                />
              </span>
              <p className="mt-4 text-[14px] font-medium leading-[1.3] text-[#c2410c] md:mt-3 md:text-[13px] lg:mt-6 lg:text-[16px]">
                {session.when}
              </p>
              <h3 className="mt-1 text-balance text-[20px] font-medium leading-[1.15] tracking-[-0.035em] md:text-[17px] lg:mt-1.5 lg:text-[26px]">
                {session.college}
              </h3>
              <p className="mt-1.5 text-[15px] leading-[1.45] text-[#141414]/75 md:text-[13.5px] lg:mt-2.5 lg:text-[17px]">
                {session.what}
              </p>
              <p className="mt-auto flex pt-4 md:pt-3 lg:pt-7">
                <Pill href={session.href} look="ink" paper={session.paper}>
                  {session.link}{" "}
                  <ArrowUpRight weight="bold" className="size-4" />
                </Pill>
              </p>
            </li>
          );
        })}
      </ul>
      <Ask
        href={LINKS.campus}
        action={
          <>
            Bring us to your campus{" "}
            <ArrowUpRight weight="bold" className="size-4" />
          </>
        }
      >
        Want one at your college?
      </Ask>
    </PaperPage>
  );
}
