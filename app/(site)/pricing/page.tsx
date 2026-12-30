import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Footprints,
  HandCoins,
  Key,
  Minus,
  Plus,
  PresentationChart,
  SlidersHorizontal,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { Container } from "@/components/home/ui";
import PricingHero from "@/components/pages/pricing/hero";
import {
  Accent,
  IndexBar,
  PaperCta,
  PaperSection,
  SectionHead,
} from "@/components/paper/paper-sections";
import { DxAuditPrice } from "@/components/pricing/dx-audit-price";
import {
  AnswerArt,
  CodeArt,
  DocsArt,
  FlowArt,
  MegaphoneArt,
  NibArt,
  PathArt,
  ProductArt,
  ReadmeArt,
  RocketArt,
  SearchArt,
  StarArt,
  VideoArt,
  type PricingArt,
} from "@/components/pricing/pricing-art";
import {
  PLAN_LIST,
  PLAN_ROW,
  PLAN_ROW_TEXT,
  PlanAction,
  PlanCard,
} from "@/components/pricing/plan-card";
import {
  DX_AUDIT,
  DX_AUDIT_PRICE_FAQ,
  dxAuditFacts,
  dxAuditOffer,
} from "@/lib/pricing";
import { INK, PAPER_SCOPE, PRINT } from "@/lib/paper";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  pageMetadata,
  serviceJsonLd,
} from "@/lib/seo";
import { cn } from "@/lib/utils";

const PATH = "/pricing";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: `Pricing: DX Audit for ${DX_AUDIT.price}, Fixed`,
    description: `Studio1 pricing: a fixed-scope DX audit for ${DX_AUDIT.price}, delivered in ${DX_AUDIT.turnaround}. Every other service has custom pricing; book a call for a proposal.`,
    path: PATH,
    locale: DEFAULT_LOCALE,
    keywords: [
      "DX audit cost",
      "developer experience audit price",
      "developer marketing agency pricing",
      "Studio1 pricing",
    ],
  });
}

/** Everything else Studio1 does, priced to scope. */
const SCOPED: { label: string; href: string; art: PricingArt }[] = [
  {
    label: "Technical content marketing",
    href: "/technical-content-marketing",
    art: NibArt,
  },
  {
    label: "DevRel and growth campaigns",
    href: "/developer-relations-growth-campaigns",
    art: MegaphoneArt,
  },
  {
    label: "GitHub and open-source growth",
    href: "/github-growth-agency",
    art: StarArt,
  },
  {
    label: "Product launches",
    href: "/product-launch-service",
    art: RocketArt,
  },
  {
    label: "Developer video",
    href: "/developer-video-production",
    art: VideoArt,
  },
  { label: "AEO for developer tools", href: "/aeo-agency", art: SearchArt },
];

/** How a custom price is reached, from the call to the proposal. */
const CUSTOM_STEPS = ["Book a call", "Tell us what you need", "Get a proposal"];

/** One drawing per line of the audit's scope, in the order lib/pricing lists them. */
const SCOPE_ART: PricingArt[] = [PathArt, DocsArt, ReadmeArt, AnswerArt];

/** The fixed scope in three figures, as the pricing answers below word it. */
const FIXED_SCOPE: { value: string; label: string; art: PricingArt }[] = [
  { value: "1", label: "product", art: ProductArt },
  { value: "1", label: "developer path", art: FlowArt },
  { value: "1", label: "SDK or language", art: CodeArt },
];

type Stretch = "wait" | "run" | null;

/** The line into each step and out of it: waiting until access, then running. */
const STRETCHES: [before: Stretch, after: Stretch][] = [
  [null, "wait"],
  ["wait", "run"],
  ["run", "run"],
  ["run", null],
];

const LINE: Record<"wait" | "run", string> = {
  wait: "border-dashed border-[#141414]/25",
  run: "border-[#f97316]",
};

/**
 * The audit from booking to readout. Every line restates lib/pricing or one
 * of the answers below, so the steps cannot say more than the price does.
 * The chip is what the step costs or marks: a payment, the start, the span.
 */
function timeline(): {
  chip: string;
  title: string;
  text: string;
  icon: Icon;
}[] {
  const [, upfront, onDelivery] = dxAuditFacts();
  const share = (fact: { value: string; label: string }) =>
    `${fact.value} ${fact.label}`;
  return [
    {
      chip: share(upfront),
      title: "Book the audit",
      text: `Book the DX audit. The price is ${DX_AUDIT.price}, fixed.`,
      icon: HandCoins,
    },
    {
      chip: "Start",
      title: "Share access",
      text: "The audit starts once we have access to your product, docs and repo.",
      icon: Key,
    },
    {
      chip: DX_AUDIT.turnaround,
      title: "We walk the path",
      text: "We walk your product as a new developer, from the landing page to the first successful request.",
      icon: Footprints,
    },
    {
      chip: share(onDelivery),
      title: "Readout call",
      text: `${DX_AUDIT.deliverables[3]}. You keep the friction log, findings and roadmap.`,
      icon: PresentationChart,
    },
  ];
}

const FAQS = [
  DX_AUDIT_PRICE_FAQ,
  {
    question: "Why does only the DX audit have a public price?",
    answer:
      "The DX audit has a fixed scope: one product, one developer path, one SDK. Content, DevRel, launches and GitHub growth depend on your product, channels and goals, so we scope them on a call and send a proposal with the price.",
  },
  {
    question: "How do I pay for the DX audit?",
    answer: `${DX_AUDIT.payment[0].toUpperCase()}${DX_AUDIT.payment.slice(1)}. The audit starts once we have access to your product, docs and repo, and the readout call lands ${DX_AUDIT.turnaround} later.`,
  },
  {
    question: "What happens after the audit?",
    answer:
      "You keep the friction log, findings and roadmap and can fix things with your own team. If you want Studio1 to do the fixes, such as rewriting docs, building quickstarts or running a launch, we scope that work on a call.",
  },
];

const BOOK_URL = "https://cal.com/studio1/collab";

const pad = (value: number) => String(value).padStart(2, "0");

const CARD =
  "rounded-[6px] bg-[#fbf9f5] shadow-[0_1px_0_rgba(20,20,20,0.04),0_22px_44px_-32px_rgba(20,20,20,0.35)] ring-1 ring-inset ring-[#141414]/[0.07]";

/** The paper tray inside a card, and one white tile on it. */
const TRAY =
  "rounded-[4px] bg-[#f4efe7] p-2 ring-1 ring-inset ring-[#141414]/[0.08]";
const TILE = "rounded-[4px] bg-white shadow-[0_1px_0_rgba(20,20,20,0.04)]";

const LABEL =
  "text-[11.5px] font-medium uppercase leading-none tracking-[0.14em] text-[#141414]/50";

const TEXT_LINK =
  "text-[15px] font-medium underline decoration-[#141414]/25 decoration-2 underline-offset-[6px] transition-colors hover:decoration-[#f97316]";

/** The white tile a drawing sits on, in the rows of what we audit. */
const ART_TILE =
  "flex size-11 shrink-0 items-center justify-center rounded-[6px] bg-white shadow-[0_1px_0_rgba(20,20,20,0.05),0_10px_18px_-14px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.08] sm:size-12";

/** A small white tag with the orange dot, as on the plan cards. */
function Chip({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-3 py-1.5 text-[12px] font-medium leading-none text-[#141414]/75 ring-1 ring-inset ring-[#141414]/[0.08]",
        className,
      )}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full"
        style={{ background: PRINT }}
      />
      {children}
    </span>
  );
}

export default function PricingPage() {
  const schema = [
    {
      ...serviceJsonLd({
        name: DX_AUDIT.name,
        description: DX_AUDIT.summary,
        path: PATH,
        serviceType: "Developer Experience Audit",
      }),
      offers: dxAuditOffer(),
    },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Pricing", path: PATH },
    ]),
  ];
  const steps = timeline();

  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {schema.map((item, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
        />
      ))}

      <PricingHero />

      {/* 01: the two ways Studio1 prices its work, side by side */}
      <PaperSection
        id="plans"
        tone="paper"
        className="scroll-mt-16 !pt-6 md:!pt-8"
      >
        <Container>
          <IndexBar index={1} name="Pricing" aside="Fixed · Custom" />
          <SectionHead
            title={
              <>
                What each service <Accent>costs</Accent>
              </>
            }
            description="The DX audit has a fixed scope, so it has a public price. Everything else depends on your product, channels and goals, so we scope it on a call."
          />
          <div className="mt-14 grid gap-x-4 gap-y-4 md:grid-cols-2 md:gap-y-0">
            <DxAuditPrice showPageLink />
            <PlanCard
              icon={SlidersHorizontal}
              name="Other services"
              chip="Scoped to you"
              price="Custom"
              priceNote="scoped on a call"
              summary="Pricing for every other service is custom, because it depends on your product, channels and goals."
              actions={
                <>
                  <PlanAction href={BOOK_URL} tone="white">
                    Book a call
                  </PlanAction>
                  <Link href="/services" className={TEXT_LINK}>
                    See all services
                  </Link>
                </>
              }
              listTitle="What we scope"
              listNote={`${SCOPED.length} services`}
              cells={CUSTOM_STEPS.map((step, index) => ({
                value: pad(index + 1),
                label: step,
              }))}
            >
              <ul role="list" className={PLAN_LIST}>
                {SCOPED.map((item) => (
                  <li key={item.href} className={PLAN_ROW}>
                    <Link
                      href={item.href}
                      className={cn(
                        "flex w-full items-center gap-2.5 py-3 transition-colors duration-200 hover:text-[#f97316]",
                        PLAN_ROW_TEXT,
                      )}
                    >
                      <item.art className="size-[26px] shrink-0" />
                      <span className="min-w-0 flex-1">{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </PlanCard>
          </div>
        </Container>
      </PaperSection>

      {/* 02: what the fixed price covers, and what it leaves out */}
      <PaperSection id="audit-scope" tone="paper" className="!pt-4 md:!pt-6">
        <Container>
          <IndexBar
            index={2}
            name="Scope"
            aside="One product · One path · One SDK"
          />
          <SectionHead
            title={
              <>
                What the audit <Accent>covers</Accent>
              </>
            }
            description="The audit shows exactly where developers drop off between finding your product and their first working request, and what to fix first."
          />

          <div className="mt-10 grid gap-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-4">
            <div className={cn(CARD, "min-w-0 px-6 pb-2 pt-7 sm:px-8")}>
              <h3 className={LABEL}>What we audit</h3>
              <ol role="list" className="mt-2">
                {DX_AUDIT.scope.map((item, index) => {
                  const RowArt = SCOPE_ART[index] ?? AnswerArt;
                  return (
                    <li
                      key={item}
                      className="flex items-center gap-4 border-b border-[#141414]/10 py-4 last:border-b-0 sm:gap-5 sm:py-5"
                    >
                      <span aria-hidden className={ART_TILE}>
                        <RowArt className="size-7 sm:size-8" />
                      </span>
                      <span className="min-w-0 flex-1 text-[16px] font-medium leading-[1.5] tracking-[-0.02em] sm:text-[17px]">
                        {item}
                      </span>
                      <span
                        aria-hidden
                        className="shrink-0 text-[13px] font-medium tabular-nums text-[#141414]/35 max-sm:hidden"
                      >
                        {pad(index + 1)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>

            <div className="grid min-w-0 gap-2 sm:max-lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-4">
              <div className={cn(CARD, "p-2")}>
                <h3 className={cn(LABEL, "px-4 pb-4 pt-5 sm:px-5")}>
                  Fixed scope
                </h3>
                <dl className={cn(TRAY, "grid grid-cols-3 gap-2")}>
                  {FIXED_SCOPE.map((cell) => (
                    <div
                      key={cell.label}
                      className={cn(TILE, "min-w-0 px-4 py-4")}
                    >
                      <dd className="flex items-center gap-3">
                        <cell.art className="size-8 shrink-0" />
                        <span
                          className="text-[40px] font-medium leading-[0.9] tracking-[-0.06em]"
                          style={{ color: PRINT }}
                        >
                          {cell.value}
                        </span>
                      </dd>
                      <dt className="mt-3 text-[13px] font-medium leading-snug">
                        {cell.label}
                      </dt>
                    </div>
                  ))}
                </dl>
              </div>

              <div className={cn(CARD, "flex flex-col p-6 sm:p-7")}>
                <h3 className={cn(LABEL, "flex items-center gap-2.5")}>
                  <span
                    aria-hidden
                    className="flex size-5 items-center justify-center rounded-full bg-[#141414] text-[#f4efe7]"
                  >
                    <Minus weight="bold" className="size-3" />
                  </span>
                  Not included
                </h3>
                <p className="mt-4 text-[15px] leading-[1.6] text-[#141414]/70">
                  {DX_AUDIT.excluded}
                </p>
                <p className="mt-auto pt-6">
                  <a
                    href={BOOK_URL}
                    target="_blank"
                    rel="noopener"
                    className={cn(
                      TEXT_LINK,
                      "group inline-flex items-center gap-2",
                    )}
                  >
                    Scope it on a call
                    <ArrowUpRight
                      weight="bold"
                      className="size-3.5 text-[#f97316] transition-transform duration-300 group-hover:rotate-45"
                    />
                  </a>
                </p>
              </div>
            </div>
          </div>
        </Container>
      </PaperSection>

      {/* 03: the two weeks, from the booking to the readout call */}
      <PaperSection id="audit-timeline" tone="paper" className="!pt-4 md:!pt-6">
        <Container>
          <IndexBar
            index={3}
            name="Timeline"
            aside={`${DX_AUDIT.turnaround} from access to readout`}
          />
          <SectionHead
            title={
              <>
                From booking to <Accent>readout</Accent>
              </>
            }
            description={`The audit starts once we have access to your product, docs and repo, and the readout call lands ${DX_AUDIT.turnaround} later.`}
          />
          <ol role="list" className="mt-10 grid gap-3 lg:grid-cols-4">
            {steps.map((step, index) => {
              const StepIcon = step.icon;
              const [before, after] = STRETCHES[index] ?? [null, null];
              const dot = { background: index === 0 ? INK : PRINT };
              // The third step is the two weeks themselves: a span, not a moment
              const span = index === 2;
              return (
                <li
                  key={step.title}
                  className="relative flex min-w-0 gap-4 lg:flex-col lg:gap-3"
                >
                  {/* Laptop: one line across the top. Each moment carries its
                      tag above the dot; the two weeks sit on the line itself. */}
                  <div
                    aria-hidden
                    className="relative hidden h-[68px] lg:block"
                  >
                    {span ? null : (
                      <>
                        <Chip className="absolute left-1/2 top-0 -translate-x-1/2">
                          {step.chip}
                        </Chip>
                        <span className="absolute left-1/2 top-[30px] h-[14px] w-px -translate-x-1/2 bg-[#141414]/20" />
                      </>
                    )}
                    {before ? (
                      <span
                        className={cn(
                          "absolute -left-1.5 right-1/2 top-[54px] -translate-y-1/2 border-t-2",
                          LINE[before],
                        )}
                      />
                    ) : null}
                    {after ? (
                      <span
                        className={cn(
                          "absolute -right-1.5 left-1/2 top-[54px] -translate-y-1/2 border-t-2",
                          LINE[after],
                        )}
                      />
                    ) : null}
                    {span ? (
                      <span
                        className="absolute left-1/2 top-[54px] -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-medium leading-none text-white"
                        style={{ background: PRINT }}
                      >
                        {step.chip}
                      </span>
                    ) : (
                      <span
                        className="absolute left-1/2 top-[54px] size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-[#f4efe7]"
                        style={dot}
                      />
                    )}
                  </div>
                  {/* Phone and tablet: the same line, down the left side */}
                  <div
                    aria-hidden
                    className="relative w-3.5 shrink-0 lg:hidden"
                  >
                    {before ? (
                      <span
                        className={cn(
                          "absolute left-1/2 top-0 h-11 -translate-x-1/2 border-l-2",
                          LINE[before],
                        )}
                      />
                    ) : null}
                    {after ? (
                      <span
                        className={cn(
                          "absolute -bottom-3 left-1/2 top-11 -translate-x-1/2 border-l-2",
                          LINE[after],
                        )}
                      />
                    ) : null}
                    <span
                      className="absolute left-1/2 top-11 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-[#f4efe7]"
                      style={dot}
                    />
                  </div>

                  <div className={cn(CARD, "flex min-w-0 flex-1 flex-col p-6")}>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        aria-hidden
                        className="flex size-10 shrink-0 items-center justify-center text-[#f4efe7]"
                        style={{ background: INK }}
                      >
                        <StepIcon className="size-5" />
                      </span>
                      {/* On a laptop the tag is on the line above; it stays
                          here for screen readers */}
                      <Chip className="lg:sr-only">{step.chip}</Chip>
                    </div>
                    <p
                      aria-hidden
                      className="mt-7 text-[13px] font-medium leading-none tabular-nums"
                      style={{ color: PRINT }}
                    >
                      {pad(index + 1)}
                    </p>
                    <h3 className="mt-3 text-[21px] font-medium leading-tight tracking-[-0.035em]">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[#141414]/65">
                      {step.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Container>
      </PaperSection>

      {/* 04: the pricing questions, every answer in the page */}
      <PaperSection
        id="pricing-questions"
        tone="paper"
        className="!pt-4 md:!pt-6"
      >
        <Container>
          <IndexBar index={4} name="FAQ" />
          <SectionHead
            title={
              <>
                Pricing <Accent>questions</Accent>
              </>
            }
            description={
              <>
                What the audit costs, why it is the only public price, how you
                pay, and what happens after. Something else?{" "}
                <a
                  href="mailto:contact@studio1hq.com"
                  className="font-medium text-[#141414] underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
                >
                  contact@studio1hq.com
                </a>
              </>
            }
          />
          {/* Native details, so every answer is in the page for readers and crawlers alike */}
          <div className={cn(CARD, "mt-10 min-w-0 px-6 py-2 sm:px-8")}>
            {FAQS.map((faq, index) => (
              <details
                key={faq.question}
                open={index === 0}
                className="group border-b border-[#141414]/10 last:border-b-0"
              >
                <summary className="group/q flex cursor-pointer list-none items-center gap-5 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316] focus-visible:ring-offset-2 focus-visible:ring-offset-[#fbf9f5] sm:py-6 [&::-webkit-details-marker]:hidden">
                  <span
                    aria-hidden
                    className="w-7 shrink-0 text-[13px] font-medium tabular-nums text-[#141414]/35 transition-colors group-open:text-[#f97316]"
                  >
                    {pad(index + 1)}
                  </span>
                  <span className="min-w-0 flex-1 text-[16px] font-medium leading-snug tracking-[-0.02em] transition-colors duration-200 group-open:text-[#f97316] group-hover/q:text-[#f97316] sm:text-[17px]">
                    {faq.question}
                  </span>
                  <span
                    aria-hidden
                    className="flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-[#f4efe7] text-[#141414]/55 ring-1 ring-inset ring-[#141414]/[0.08] transition-colors group-open:bg-[#f97316] group-open:text-white group-open:ring-0"
                  >
                    <Plus
                      weight="bold"
                      className="size-3.5 transition-transform duration-300 group-open:rotate-45"
                    />
                  </span>
                </summary>
                <p className="max-w-[760px] pb-6 pl-12 text-[15px] leading-[1.7] text-[#141414]/65 sm:pr-12">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </Container>
      </PaperSection>

      <PaperCta
        index={5}
        title="Start with the DX audit"
        description={`${DX_AUDIT.price} fixed, ${DX_AUDIT.turnaround}, and a ranked plan for getting developers to their first working request.`}
      />
    </div>
  );
}
