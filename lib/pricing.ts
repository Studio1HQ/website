import { pageUrl } from "@/lib/seo";

/**
 * The fixed-scope DX audit, Studio1's one published price. It is shown on
 * /pricing and in llms.txt; every other engagement is scoped on a call.
 * Change the price here and every place that shows it follows.
 */
const DX_AUDIT_WEEKS = 2;

export const DX_AUDIT = {
  name: "Studio1 DX Audit",
  priceUsd: 2000,
  price: "$2,000",
  turnaroundWeeks: DX_AUDIT_WEEKS,
  turnaround: `${DX_AUDIT_WEEKS} weeks`,
  payment: "50% upfront, 50% on delivery",
  path: "/developer-documentation-dx-audit",
  summary:
    "A fixed-scope developer experience audit: we walk your product as a new developer and hand back a ranked plan to fix what slows them down.",
  scope: [
    "One product and its main developer path: landing page, signup, API key, then the first successful request or run",
    "The docs and quickstart for one SDK or language",
    "Your GitHub README",
    "An AI-readiness check: llms.txt, and how ChatGPT and Perplexity answer “how do I get started with your product?”",
  ],
  deliverables: [
    "A friction log from walking the path as a new developer",
    "A prioritized findings report",
    "A fix roadmap ranked by impact and effort",
    "A 45 to 60 minute readout call",
  ],
  excluded:
    "Writing or fixing the docs, more than one product, and more than one SDK. Those are scoped on a call.",
} as const;

/**
 * The audit's headline facts as value and label pairs, for the price card:
 * "2 weeks" turnaround, then each part of the payment split ("50%" upfront,
 * "50%" on delivery). Read from the strings above, so they cannot drift.
 */
export function dxAuditFacts(): { value: string; label: string }[] {
  const payment = DX_AUDIT.payment.split(", ").map((part) => {
    const [value, ...label] = part.split(" ");
    return { value, label: label.join(" ") };
  });
  return [{ value: DX_AUDIT.turnaround, label: "turnaround" }, ...payment];
}

/** Studio1's pricing in one line, for comparison tables and agency lists. */
export const STUDIO1_PRICING_LINE = "Scoped on a call. Book a call to get a proposal.";

/** The audit as a schema.org Offer, nested in the DX audit Service. */
export function dxAuditOffer() {
  return {
    "@type": "Offer",
    name: DX_AUDIT.name,
    description: DX_AUDIT.summary,
    price: String(DX_AUDIT.priceUsd),
    priceCurrency: "USD",
    url: pageUrl(DX_AUDIT.path),
    availability: "https://schema.org/InStock",
  };
}

/** Questions answered on both the DX audit page and /pricing. */
export const DX_AUDIT_PRICE_FAQ = {
  question: "How much does a DX audit cost?",
  answer: `A Studio1 DX audit costs ${DX_AUDIT.price}, fixed, and takes ${DX_AUDIT.turnaround} from access to the readout call. It covers one product's main developer path, the docs and quickstart for one SDK, your GitHub README and an AI-readiness check, and you get a friction log, a prioritized findings report and a ranked fix roadmap. Writing the docs, or audits across several products or SDKs, are scoped on a call.`,
};
