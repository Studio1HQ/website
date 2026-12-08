"use client";

import { StoryHero } from "@/components/pages/shared/service-story";
import { GITHUB_SIDES } from "@/components/pages/shared/hero-sides";

export default function Hero() {
  return (
    <StoryHero
      eyebrow="Services"
      pill="README · Launches · Demos · Community"
      titleAccent="GitHub Growth Agency"
      titleRest="for Open-Source Devtools"
      description="Studio1 fixes READMEs and onboarding, builds demo projects, and runs launches across developer communities. Memori grew from launch to 12,000+ GitHub stars, OpenLore from about 135 to 1,700+ in one month, and Corsair from about 300 to 2,000 in five weeks."
      primaryCta="Book a Strategy Call"
      secondaryCta="Explore Services"
      stats={[
        { value: "12K+", label: "stars for Memori" },
        // need-review
        // { value: "16K+", label: "stars for Nebius" },
        { value: "12x", label: "OpenLore in a month" },
        { value: "+567%", label: "Corsair stars in 5 weeks" },
      ]}
      highlights={["12,000+ GitHub stars"]}
      sides={GITHUB_SIDES}
    />
  );
}
