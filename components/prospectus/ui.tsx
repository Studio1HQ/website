import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EMAIL, LINKS, written } from "@/components/prospectus/content";
import { PHOTOS, type PhotoName } from "@/components/prospectus/photos";

/*
 * Building blocks of the brochure. Every section is one page: a full-width
 * band on screen, and exactly one A4 sheet in print
 * (app/event-brochure/event-brochure.css). A4 is 794px wide, so print uses the
 * md: styles.
 *
 * Each page has the same orange art behind it. On top lie black cards, or one
 * big sheet between two torn corners.
 */

/** The left and right edge of everything: the site's own on screen, 44px on A4. */
export const EDGES =
  "mx-auto w-full max-w-[1300px] px-4 sm:px-6 md:px-11 lg:px-8";

/** A black card on the art. */
export const CARD = "rounded-[14px] bg-[#100e0d] text-white lg:rounded-[18px]";

/** Text inside a card. */
export const BODY =
  "text-pretty text-[15px] leading-[1.5] text-white/85 md:text-[14px] lg:text-[17px]";

/** The space between cards. */
export const GAP = "gap-2.5 lg:gap-4";

/**
 * An evening sky over the nine cities we've had events in, drawn over with
 * small characters. The sky is a CC0 photo
 * (wordpress.org/photos/photo/93469e7bb8), the cities are our own drawing
 * (public/assets/community/skyline.svg). It is a JPEG, so the PDF holds it
 * once and as it is.
 */
export function Sky({ first = false }: { first?: boolean }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/prospectus/art/sky.jpg"
        alt=""
        width={2000}
        height={2500}
        loading={first ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-0 -z-10 size-full object-cover object-bottom"
      />
      {/* Deeper at the top, so white words stay easy to read */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-[300px] bg-[linear-gradient(to_bottom,rgba(173,48,6,0.9),rgba(173,48,6,0))] lg:h-[460px]"
      />
    </>
  );
}

/** Print only: every sheet carries our address, in case it is forwarded alone. */
function PrintedFooter() {
  return (
    <div className="absolute inset-x-11 bottom-[5px] hidden justify-between text-[11.5px] font-medium text-white print:flex">
      <a href={LINKS.prospectus}>studio1hq.com/event-brochure</a>
      <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
    </div>
  );
}

type PageProps = {
  /** For the links in the bar. */
  id?: string;
  n: number;
  name: string;
  title: ReactNode;
  lead?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** The small line on top of a page. */
function Running({
  n,
  name,
  ink = false,
}: {
  n: number;
  name: string;
  ink?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-6 text-[13px] font-medium lg:text-[14px]">
      <span className={cn(ink && "invisible")}>Studio1 hackathon brochure</span>
      <span className="flex gap-2">
        <span
          className={cn(
            "tabular-nums",
            ink ? "text-[#c2410c]" : "text-[#ffd3a3]",
          )}
        >
          {String(n).padStart(2, "0")}
        </span>
        {name}
      </span>
    </div>
  );
}

const TITLE =
  "text-balance text-[38px] font-medium leading-[1.02] tracking-[-0.05em] md:text-[46px] lg:text-[68px]";
const LEAD =
  "mt-3 max-w-[660px] text-pretty text-[16px] font-medium leading-[1.45] tracking-[-0.015em] lg:mt-5 lg:max-w-[820px] lg:text-[21px]";

/** A page of black cards. */
export function Page({
  id,
  n,
  name,
  title,
  lead,
  className,
  children,
}: PageProps) {
  return (
    <section
      id={id}
      aria-label={name}
      className="pros-sheet relative isolate flex scroll-mt-[60px] flex-col overflow-hidden bg-[#dc4c0b] text-white"
    >
      <Sky />
      <div
        className={cn(
          EDGES,
          "flex flex-1 flex-col pb-[132px] pt-6 md:pt-9 lg:pb-[clamp(150px,13.5vw,240px)] lg:pt-11 print:pb-[112px]",
        )}
      >
        <Running n={n} name={name} />
        <h2 className={cn(TITLE, "mt-8 md:mt-6 lg:mt-12")}>{title}</h2>
        {lead ? <p className={LEAD}>{lead}</p> : null}
        <div
          className={cn(
            "mt-6 flex flex-1 flex-col md:mt-5 lg:mt-10",
            GAP,
            className,
          )}
        >
          {children}
        </div>
      </div>
      <PrintedFooter />
    </section>
  );
}

/** Corners torn off a printed commit log. */
function Torn() {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/prospectus/art/torn-top.webp"
        alt=""
        width={1520}
        height={460}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute left-0 top-0 w-[290px] md:w-[440px] lg:w-[620px]"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/prospectus/art/torn-bottom.webp"
        alt=""
        width={1520}
        height={500}
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute bottom-0 right-0 w-[290px] md:w-[440px] lg:w-[620px]"
      />
    </>
  );
}

/** A page with one big sheet of paper on it. Its words start on the same line as on the other pages. */
export function PaperPage({
  id,
  n,
  name,
  title,
  lead,
  className,
  children,
}: PageProps) {
  return (
    <section
      id={id}
      aria-label={name}
      className="pros-sheet relative isolate flex scroll-mt-[60px] flex-col overflow-hidden bg-[#dc4c0b] text-[#141414]"
    >
      <Sky />
      <div
        className={cn(
          EDGES,
          "flex flex-1 flex-col pb-14 pt-14 md:pt-9 lg:pb-24 lg:pt-16 print:pb-9",
        )}
      >
        <div className="-mx-1.5 flex flex-1 flex-col rounded-[16px] bg-[#fbf9f5] px-5 pb-28 pt-5 sm:-mx-3 md:-mx-6 md:px-6 md:pb-24 lg:-mx-5 lg:rounded-[22px] lg:px-5 lg:pb-36 lg:pt-7 min-[1400px]:-mx-12 min-[1400px]:px-12">
          <Running ink n={n} name={name} />
          <h2 className={cn(TITLE, "mt-16 md:mt-[84px] lg:mt-28")}>{title}</h2>
          {lead ? (
            <p className={cn(LEAD, "text-[#141414]/75")}>{lead}</p>
          ) : null}
          <div
            className={cn(
              "mt-7 flex flex-1 flex-col md:mt-6 lg:mt-11",
              GAP,
              className,
            )}
          >
            {children}
          </div>
        </div>
      </div>
      <Torn />
      <PrintedFooter />
    </section>
  );
}

/** Words that stand out: light orange, on black and on the art. */
export function Hi({ children }: { children: ReactNode }) {
  return <strong className="font-medium text-[#ffd3a3]">{children}</strong>;
}

export function CardTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={cn(
        "text-balance text-[20px] font-medium leading-[1.15] tracking-[-0.035em] text-[#fdba74] md:text-[19px] lg:text-[26px]",
        className,
      )}
    >
      {children}
    </h3>
  );
}

/** A card with a title and a few lines. */
export function Card({
  title,
  line = false,
  className,
  children,
}: {
  title?: ReactNode;
  /** An orange outline, for the one card that asks for something. */
  line?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        CARD,
        "p-5 lg:p-8",
        line && "ring-[1.5px] ring-inset ring-[#fdba74]",
        className,
      )}
    >
      {title ? <CardTitle className="mb-2 lg:mb-3">{title}</CardTitle> : null}
      {children}
    </div>
  );
}

/** Numbers in one card, with a line between them. */
export function Numbers({
  items,
}: {
  items: [value: string, label: string][];
}) {
  return (
    <dl
      className={cn(
        CARD,
        "grid grid-cols-2 px-2 py-1.5 md:grid-cols-4 md:py-5 lg:px-4 lg:py-9",
      )}
    >
      {items.map(([value, label]) => (
        <div
          key={label}
          className="flex flex-col items-center px-2 py-5 text-center even:border-l even:border-white/20 md:py-0 md:[&:not(:first-child)]:border-l md:[&:not(:first-child)]:border-white/20 max-md:[&:nth-child(n+3)]:border-t max-md:[&:nth-child(n+3)]:border-t-white/20"
        >
          <dt className="order-2 mt-2 text-[14px] font-medium leading-[1.25] text-[#fdba74] md:text-[13.5px] lg:mt-3 lg:text-[17px]">
            {label}
          </dt>
          <dd className="text-[42px] font-medium leading-[0.95] tracking-[-0.055em] lg:text-[64px]">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A photo in the shape of a card. Give the box its height with `className`. */
export function Shot({
  name,
  keep,
  className,
}: {
  name: PhotoName;
  /** What stays in view when the box is another shape than the photo. */
  keep?: string;
  className?: string;
}) {
  const { w, h, alt } = PHOTOS[name];
  return (
    <figure
      className={cn(
        "relative min-w-0 overflow-hidden rounded-[14px] bg-[#100e0d] lg:rounded-[18px]",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/assets/prospectus/${name}.jpg`}
        alt={alt}
        width={w}
        height={h}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 size-full object-cover"
        style={keep ? { objectPosition: keep } : undefined}
      />
    </figure>
  );
}

/**
 * A print stuck down with tape, a little off level, that straightens under the
 * pointer. Plain JPEG files: Chrome copies those into the PDF as they are.
 */
export function Taped({
  name,
  tilt,
  tape = true,
  label,
  first = false,
  className,
  style,
}: {
  name: PhotoName;
  /** In degrees. */
  tilt: number;
  tape?: boolean;
  label?: string;
  first?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const { w, h, alt } = PHOTOS[name];
  return (
    <figure
      className={cn(
        "relative flex min-w-0 rotate-[var(--tilt)] flex-col rounded-[8px] bg-[#fffaf1] p-[5px] shadow-[5px_5px_0_#fb923c] transition-transform duration-500 ease-out-quint motion-safe:hover:rotate-0 lg:rounded-[10px] lg:p-[7px] lg:shadow-[8px_8px_0_#fb923c]",
        className,
      )}
      style={{ "--tilt": `${tilt}deg`, ...style } as CSSProperties}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/assets/prospectus/${name}.jpg`}
        alt={alt}
        width={w}
        height={h}
        loading={first ? "eager" : "lazy"}
        decoding="async"
        className="min-h-0 w-full flex-1 rounded-[4px] object-cover"
      />
      {tape ? (
        <span
          aria-hidden
          className="absolute -top-2.5 left-1/2 h-5 w-[72px] -translate-x-1/2 rotate-[-3deg] bg-[#fdba74]/90 lg:-top-3.5 lg:h-7 lg:w-[104px]"
        />
      ) : null}
      {label ? (
        <figcaption className="absolute bottom-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-[#fffaf1] px-2 py-1 text-[12px] font-medium leading-none text-[#141414] lg:bottom-5 lg:px-3 lg:py-1.5 lg:text-[14px]">
          {label}
        </figcaption>
      ) : null}
    </figure>
  );
}

/** An underlined link. Outside links open in a new tab. */
export function TextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const away = href.startsWith("http");
  return (
    <a
      href={href}
      {...(away ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "font-medium underline decoration-[#f97316] decoration-[1.5px] underline-offset-[5px] transition-[text-decoration-thickness] hover:decoration-[3px]",
        className,
      )}
    >
      {children}
    </a>
  );
}

const PILL = {
  cream: "bg-[#fff8ee] text-[#141414] hover:bg-[#f97316] print:text-[#fdba74]",
  ink: "bg-[#141414] text-white hover:bg-[#f97316] hover:text-[#141414] print:text-[#c2410c]",
  orange: "bg-[#f97316] text-[#141414] hover:bg-white print:text-[#fdba74]",
  outline:
    "text-white ring-1 ring-inset ring-white/35 hover:bg-white hover:text-[#141414] print:text-[#fdba74]",
};

/**
 * A button on screen. A PDF has no buttons, so on paper it is the address
 * itself in plain words (still a link), or nothing with `paper={false}`.
 */
export function Pill({
  href,
  look = "cream",
  children,
  className,
  download,
  paper,
}: {
  href: string;
  look?: keyof typeof PILL;
  children: ReactNode;
  className?: string;
  /** Saves the file under this name. */
  download?: string;
  /** What is written on paper instead of the address, or false for nothing. */
  paper?: string | false;
}) {
  const away = href.startsWith("http");
  return (
    <a
      href={href}
      download={download}
      {...(away ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f97316] md:min-h-10 md:text-[14px] lg:min-h-12 lg:px-6 lg:text-[16px]",
        PILL[look],
        paper === false
          ? "print:hidden"
          : "print:min-h-0 print:rounded-none print:!bg-transparent print:!p-0 print:!text-[13px] print:ring-0",
        className,
      )}
    >
      <span className="contents print:hidden">{children}</span>
      {paper === false ? null : (
        <span className="hidden print:inline">{paper ?? written(href)}</span>
      )}
    </a>
  );
}

/** A black row at the foot of a page: one question and where to answer it. */
export function Ask({
  children,
  href,
  action,
}: {
  children: ReactNode;
  href: string;
  action: ReactNode;
}) {
  return (
    <div
      className={cn(
        CARD,
        "flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between md:px-5 md:py-4 lg:px-8 lg:py-6",
      )}
    >
      <p className="text-[17px] font-medium leading-[1.35] tracking-[-0.02em] md:text-[16px] lg:text-[21px]">
        {children}
      </p>
      <Pill href={href} className="self-start md:self-auto">
        {action}
      </Pill>
    </div>
  );
}
