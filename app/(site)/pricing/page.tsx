import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { PaperCta } from "@/components/paper/paper-sections";
import { DxAuditPrice } from "@/components/pricing/dx-audit-price";
import { DX_AUDIT, DX_AUDIT_PRICE_FAQ, dxAuditOffer } from "@/lib/pricing";
import { PAPER_SCOPE, PRINT } from "@/lib/paper";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { breadcrumbJsonLd, faqPageJsonLd, pageMetadata, serviceJsonLd } from "@/lib/seo";

const PATH = "/pricing";

export function generateMetadata(): Metadata {
  return pageMetadata({
    title: `Pricing: DX Audit for ${DX_AUDIT.price}, Fixed`,
    description: `Studio1 pricing: a fixed-scope DX audit for ${DX_AUDIT.price}, delivered in ${DX_AUDIT.turnaround}. Every other service has custom pricing; book a call for a proposal.`,
    path: PATH,
    locale: DEFAULT_LOCALE,
    keywords: ["DX audit cost", "developer experience audit price", "developer marketing agency pricing", "Studio1 pricing"],
  });
}

/** Everything else Studio1 does, priced to scope. */
const SCOPED = [
  { label: "Technical content marketing", href: "/technical-content-marketing" },
  { label: "DevRel and growth campaigns", href: "/developer-relations-growth-campaigns" },
  { label: "GitHub and open-source growth", href: "/github-growth-agency" },
  { label: "Product launches", href: "/product-launch-service" },
  { label: "Developer video", href: "/developer-video-production" },
  { label: "AEO for developer tools", href: "/aeo-agency" },
];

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

export default function PricingPage() {
  const schema = [
    { ...serviceJsonLd({
      name: DX_AUDIT.name,
      description: DX_AUDIT.summary,
      path: PATH,
      serviceType: "Developer Experience Audit",
    }), offers: dxAuditOffer() },
    faqPageJsonLd(FAQS),
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Pricing", path: PATH },
    ]),
  ];
  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      {schema.map((item, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }} />
      ))}
      <PaperPageHeader className="pb-16 pt-32 md:pt-40">
        <Container>
          <div className="mx-auto max-w-[1040px]">
            <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">Studio1 / Pricing</p>
            <h1 className="mt-4 max-w-[760px] text-[40px] font-medium leading-[1.05] tracking-[-0.055em] md:text-[56px]">
              One fixed price to start<span style={{ color: PRINT }}>.</span> Everything else, scoped to you.
            </h1>
            <p className="mt-6 max-w-[680px] text-[17px] leading-[1.65] text-[#141414]/70">
              The Studio1 DX audit costs {DX_AUDIT.price}, fixed, and takes {DX_AUDIT.turnaround}. It shows exactly where
              developers drop off between finding your product and their first working request, and what to fix first.
              Every other service has custom pricing: book a call and we'll send a proposal.
            </p>
            <DxAuditPrice className="mt-12" showPageLink />

            <section className="mt-16">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-[24px] font-medium tracking-[-0.035em]">Other services: custom pricing</h2>
                  <p className="mt-2 max-w-[640px] text-[15px] leading-[1.6] text-[#141414]/65">
                    Pricing for every other service is custom, because it depends on your product, channels and goals. Book a
                    call, tell us what you need, and we&apos;ll send a proposal with the scope and price.
                  </p>
                </div>
                <a
                  href="https://cal.com/studio1/collab"
                  target="_blank"
                  rel="noopener"
                  className="group inline-flex shrink-0 items-center gap-3 self-start rounded-full bg-[#141414] py-2 pl-5 pr-2 text-[15px] font-medium text-white sm:self-auto"
                >
                  Book a call
                  <span
                    className="flex size-8 items-center justify-center rounded-full transition-transform duration-300 group-hover:rotate-45"
                    style={{ background: PRINT }}
                  >
                    <ArrowUpRight weight="bold" className="size-3.5" />
                  </span>
                </a>
              </div>
              <ul role="list" className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {SCOPED.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="group flex items-center justify-between gap-4 rounded-[6px] bg-[#fbf9f5] px-5 py-4 ring-1 ring-inset ring-[#141414]/[0.06] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-white"
                    >
                      <span className="text-[15px] font-medium tracking-[-0.02em]">{item.label}</span>
                      <ArrowUpRight weight="bold" className="size-4 shrink-0 text-[#141414]/40 transition-transform group-hover:rotate-45" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="mt-16">
              <h2 className="text-[24px] font-medium tracking-[-0.035em]">Pricing questions</h2>
              <div className="mt-6 divide-y divide-[#141414]/10 border-y border-[#141414]/10">
                {FAQS.map((faq) => (
                  <details key={faq.question} className="group py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-medium">
                      {faq.question}
                      <span className="text-[#141414]/40 transition-transform group-open:rotate-45">+</span>
                    </summary>
                    <p className="mt-3 text-[15px] leading-[1.65] text-[#141414]/65">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          </div>
        </Container>
      </PaperPageHeader>
      <PaperCta
        index={1}
        title="Start with the DX audit"
        description={`${DX_AUDIT.price} fixed, ${DX_AUDIT.turnaround}, and a ranked plan for getting developers to their first working request.`}
      />
    </div>
  );
}
