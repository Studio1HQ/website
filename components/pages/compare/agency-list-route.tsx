import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AgencyListPage } from "@/components/pages/compare/agency-list-page";
import {
  AGENCY_LISTS,
  agencyListPath,
  getAgencyList,
} from "@/data/agency-lists";
import { DEFAULT_LOCALE, localizedUrl } from "@/lib/i18n";
import { PAPER_SCOPE } from "@/lib/paper";
import { breadcrumbJsonLd, ORGANIZATION_ID, pageMetadata } from "@/lib/seo";
import { baseUrl } from "@/lib/site";

/*
 * What every "best X agencies" route renders (data/agency-lists.ts). Each
 * route folder is three lines: its slug, generateMetadata and the page.
 */

export function agencyListMetadata(slug: string): Metadata {
  const list = getAgencyList(slug);
  if (!list) return { title: "Not found" };
  return pageMetadata({
    title: list.title,
    description: list.description,
    path: agencyListPath(list),
    locale: DEFAULT_LOCALE,
    keywords: list.keywords,
  });
}

/** JSON for a <script> tag: "<" escaped, so no string in it can close the tag. */
const jsonLd = (value: unknown) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

export function AgencyListRoute({ slug }: { slug: string }) {
  const list = getAgencyList(slug);
  if (!list) notFound();

  const path = agencyListPath(list);
  const ranked = [list.studio1, ...list.agencies];
  const pageJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: list.title,
    description: list.description,
    url: localizedUrl(path, DEFAULT_LOCALE, baseUrl),
    dateModified: list.checked,
    publisher: { "@id": ORGANIZATION_ID },
    mainEntity: {
      "@type": "ItemList",
      name: list.name,
      itemListElement: ranked.map((agency, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item:
          index === 0
            ? { "@id": ORGANIZATION_ID }
            : { "@type": "Organization", name: agency.name, url: agency.url },
      })),
    },
  };

  // The service page first, then every other list.
  const related = [
    ...(list.service ? [list.service] : []),
    ...AGENCY_LISTS.filter((other) => other.slug !== list.slug).map(
      (other) => ({
        href: agencyListPath(other),
        label: other.heading.join(" "),
      }),
    ),
  ];

  return (
    <div style={PAPER_SCOPE}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(pageJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd(
            breadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: `Best ${list.name}`, path },
            ]),
          ),
        }}
      />
      <AgencyListPage list={list} related={related} />
    </div>
  );
}
