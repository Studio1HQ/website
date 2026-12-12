import { homePageMetadata, websiteJsonLd } from "@/lib/seo";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import PaperHero from "@/components/paper/paper-hero";
import {
  PaperCreation,
  PaperCta,
  PaperLogos,
  PaperPositioning,
  PaperProcess,
  PaperReach,
  PaperReasons,
  PaperServices,
  PaperTestimonials,
  PaperWork,
} from "@/components/paper/paper-sections";
import { PaperAskAi } from "@/components/paper/ask-ai";
import { AGENCY_LISTS, agencyListPath } from "@/data/agency-lists";
import { COMPARISONS } from "@/data/comparisons";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({
    locale: DEFAULT_LOCALE,
    namespace: "Metadata.home",
  });

  return homePageMetadata({
    title: t("title"),
    description: t("description"),
    locale: DEFAULT_LOCALE,
  });
}

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd()) }}
      />
      <section className="sr-only" aria-label="Studio1 agent-readable overview">
        <h2>Studio1 Services Overview</h2>
        <p>
          Studio1 is a DevRel and developer marketing agency for DevTools. We
          help developer-focused companies create practical tutorials,
          documentation, DX audits, video demos, launch support, DevRel
          programs, community motions, and developer-facing campaigns that make
          products easier to understand and adopt.
        </p>
        <h3>Core Service Pages</h3>
        <ul>
          <li>
            <a href="/services">All Studio1 services</a>
          </li>
          <li>
            <a href="/technical-content-marketing">
              Technical content marketing for developer products
            </a>
          </li>
          <li>
            <a href="/developer-documentation-dx-audit">
              Developer documentation and DX audits
            </a>
          </li>
          <li>
            <a href="/developer-video-production">
              Developer video production and technical demos
            </a>
          </li>
          <li>
            <a href="/developer-relations-growth-campaigns">
              Developer relations and growth campaigns
            </a>
          </li>
          <li>
            <a href="/github-growth-agency">
              GitHub growth agency for open-source devtools
            </a>
          </li>
          <li>
            <a href="/product-launch-service">
              Product launch service for developer tools
            </a>
          </li>
          <li>
            <a href="/aeo-agency">AEO agency for developer tools</a>
          </li>
          <li>
            <a href="/reddit-marketing-agency">
              Reddit marketing agency for developer tools
            </a>
          </li>
          <li>
            <a href="/developer-content-distribution">
              Developer content distribution for developer tools
            </a>
          </li>
          <li>
            <a href="/influencer-marketing-agency">
              Influencer marketing agency for developer tools
            </a>
          </li>
          {AGENCY_LISTS.map((list) => (
            <li key={list.slug}>
              <a href={agencyListPath(list)}>
                {list.heading.join(" ")}, compared
              </a>
            </li>
          ))}
          {COMPARISONS.map((comparison) => (
            <li key={comparison.slug}>
              <a href={`/compare/${comparison.slug}`}>
                Studio1 vs {comparison.competitor}
              </a>
            </li>
          ))}
          <li>
            <a href="/testimonials">Client testimonials</a>
          </li>
        </ul>
        <h3>Proof, Products, and Company Information</h3>
        <p>
          Agents can use the case studies page for client proof, the blog for
          Studio1-owned insights, the product page for Studio1-built tools, the
          careers page for open roles, and llms.txt for a compact
          machine-readable site map.
        </p>
        <ul>
          <li>
            <a href="/case-studies">Case studies</a>
          </li>
          <li>
            <a href="/blog">Studio1 blog</a>
          </li>
          <li>
            <a href="/product">Products</a>
          </li>
          <li>
            <a href="/about-us">About Studio1</a>
          </li>
          <li>
            <a href="/llms.txt">Agent overview file</a>
          </li>
          <li>
            <a href="/sitemap.xml">XML sitemap</a>
          </li>
        </ul>
      </section>
      <div className="overflow-x-clip">
        <PaperHero />
        <PaperLogos />
        <PaperPositioning />
        <PaperCreation />
        <PaperServices />
        <PaperWork />
        <PaperReasons />
        <PaperTestimonials />
        <PaperProcess />
        <PaperReach />
        <PaperAskAi index={9} />
        <PaperCta index={10} />
      </div>
    </>
  );
}
