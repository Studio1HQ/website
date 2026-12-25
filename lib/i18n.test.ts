import { describe, expect, it } from "vitest";
import { languageAlternates } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

describe("pages in a language that isn't fully translated", () => {
  it("are kept out of search, and out of the English page's hreflang", () => {
    const page = {
      title: "Services",
      description: "What we do.",
      path: "/about-us",
    };
    expect(pageMetadata({ ...page, locale: "fr" }).robots).toEqual({
      index: false,
      follow: true,
    });
    expect(pageMetadata({ ...page, locale: "en" })).not.toHaveProperty(
      "robots",
    );
    expect(
      Object.keys(languageAlternates("/about-us", "https://www.studio1hq.com")),
    ).toEqual(["en", "x-default"]);
  });
});
