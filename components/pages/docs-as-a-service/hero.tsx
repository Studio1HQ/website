"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { StoryHero } from "@/components/pages/shared/service-story";
import { DOCS_SIDES } from "@/components/pages/shared/hero-sides";
import { DX_AUDIT } from "@/lib/pricing";

export default function Hero() {
  const t = useTranslations("ServiceHero.docs");

  return (
    <StoryHero
      eyebrow={t("badge")}
      pill="Docs audits · DX reviews · Quickstarts · First success"
      titleAccent={t("titleAccent")}
      titleRest={t("titleRest")}
      description={t("description")}
      note={t.rich("priceLine", {
        price: DX_AUDIT.price,
        weeks: DX_AUDIT.turnaroundWeeks,
        link: (chunks) => (
          <Link
            href="/pricing"
            className="underline decoration-[#f97316] decoration-2 underline-offset-[5px]"
          >
            {chunks}
          </Link>
        ),
      })}
      primaryCta={t("primaryCta")}
      secondaryCta={t("secondaryCta")}
      stats={[
        { value: "15+", label: t("stats.audits") },
        { value: "4+", label: t("stats.pages") },
      ]}
      highlights={["Docs audits, DX reviews, and quickstarts"]}
      sides={DOCS_SIDES}
    />
  );
}
