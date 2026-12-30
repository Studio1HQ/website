"use client";

import { StoryHero } from "@/components/pages/shared/service-story";
import { PRICING_SIDES } from "@/components/pages/shared/hero-sides";
import { DX_AUDIT } from "@/lib/pricing";

/** The pricing page's hero: the one public price, with the rest scoped on a call. */
export default function PricingHero() {
  return (
    <StoryHero
      eyebrow="Pricing"
      pill="Fixed audit · Custom for the rest"
      titleAccent="One fixed price to start."
      titleRest="The rest, scoped to you."
      description={`The Studio1 DX audit costs ${DX_AUDIT.price}, fixed, and takes ${DX_AUDIT.turnaround}.`}
      highlights={[`${DX_AUDIT.price}, fixed`]}
      note="Every other service has custom pricing: book a call and we'll send a proposal."
      primaryCta="Book the DX audit"
      secondaryCta="See what's included"
      secondaryHref="#plans"
      sides={PRICING_SIDES}
    />
  );
}
