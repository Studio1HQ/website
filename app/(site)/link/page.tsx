import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { Container } from "@/components/home/ui";
import { PaperPageHeader } from "@/components/paper/paper-page-header";
import { hiddenLinkGroups } from "@/data/hidden-links";
import { PAPER_SCOPE, PRINT } from "@/lib/paper";
import { DEFAULT_LOCALE } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// A link-in-bio page: followed by crawlers, but not indexed itself.
export function generateMetadata(): Metadata {
  return {
    ...pageMetadata({
      title: "Studio1 Links",
      description:
        "Studio1's guides, free resources and comparisons in one place: startup credits, agency guides, case studies and a link to book a call with the team.",
      path: "/link",
      locale: DEFAULT_LOCALE,
    }),
    robots: { index: false, follow: true },
  };
}

export default function LinkPage() {
  const groups = hiddenLinkGroups();
  return (
    <div style={PAPER_SCOPE} className="overflow-x-clip">
      <PaperPageHeader className="pb-20 pt-32 md:pt-40">
        <Container>
          <div className="mx-auto max-w-[620px]">
            <p className="text-[13px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">
              Studio1 / Links
            </p>
            <h1 className="mt-4 text-[40px] font-medium leading-[1.05] tracking-[-0.055em] md:text-[52px]">
              Everything worth a click<span style={{ color: PRINT }}>.</span>
            </h1>
            <div className="mt-10 space-y-10">
              {groups.map((group) => (
                <section key={group.title}>
                  <h2 className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#141414]/55">
                    {group.title}
                  </h2>
                  <ul role="list" className="mt-3 grid gap-2">
                    {group.links.map((link) => {
                      const external = link.href.startsWith("http");
                      const className =
                        "group flex items-center justify-between gap-4 rounded-[6px] bg-[#fbf9f5] px-5 py-4 shadow-[0_20px_44px_-34px_rgba(20,20,20,0.45)] ring-1 ring-inset ring-[#141414]/[0.06] transition-[transform,background-color] duration-300 hover:-translate-y-0.5 hover:bg-white";
                      const body = (
                        <>
                          <span className="min-w-0">
                            <span className="block text-[16px] font-medium tracking-[-0.02em]">
                              {link.label}
                            </span>
                            {link.note ? (
                              <span className="mt-0.5 block text-[13px] text-[#141414]/60">
                                {link.note}
                              </span>
                            ) : null}
                          </span>
                          <span
                            className="flex size-8 shrink-0 items-center justify-center rounded-full text-white transition-transform duration-300 group-hover:rotate-45"
                            style={{ background: PRINT }}
                          >
                            <ArrowUpRight weight="bold" className="size-3.5" />
                          </span>
                        </>
                      );
                      return (
                        <li key={link.href}>
                          {external ? (
                            <a href={link.href} target="_blank" rel="noopener" className={className}>
                              {body}
                            </a>
                          ) : (
                            <Link href={link.href} className={className}>
                              {body}
                            </Link>
                          )}
                          {link.children?.length ? (
                            <ul role="list" className="mt-2 flex flex-wrap gap-1.5">
                              {link.children.map((child) => (
                                <li key={child.href}>
                                  <Link
                                    href={child.href}
                                    className="inline-flex rounded-full bg-white/70 px-3 py-1 text-[12.5px] font-medium text-[#141414]/75 ring-1 ring-inset ring-[#141414]/10 transition-colors hover:bg-white hover:text-[#141414]"
                                  >
                                    {child.label}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </Container>
      </PaperPageHeader>
    </div>
  );
}
