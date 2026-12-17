import { describe, expect, it } from "vitest";
import { blogOgUrl, uploadedBanner } from "@/lib/blog-cover";

describe("uploadedBanner", () => {
  it("finds a banner uploaded for the post", () => {
    expect(
      uploadedBanner(
        "/blog/uploads/self-healing-agent/cover-deep-agents-fa5d06.webp",
      ),
    ).toBe("/blog/uploads/self-healing-agent/cover-deep-agents-fa5d06.webp");
    expect(uploadedBanner("/blog/uploads/a-post/banner-1.png?v=2")).toBe(
      "/blog/uploads/a-post/banner-1.png",
    );
  });

  it("skips the generated cover saved as cover.png", () => {
    expect(uploadedBanner("/blog/uploads/a-post/cover.png")).toBeUndefined();
  });

  it("skips anything outside the blog uploads, other formats and empty values", () => {
    expect(uploadedBanner("https://example.com/banner.webp")).toBeUndefined();
    expect(uploadedBanner("/assets/site/banner.webp")).toBeUndefined();
    expect(
      uploadedBanner("/blog/uploads/../../secrets/x.webp"),
    ).toBeUndefined();
    expect(uploadedBanner("/blog/uploads/a-post/banner.svg")).toBeUndefined();
    expect(uploadedBanner("")).toBeUndefined();
    expect(uploadedBanner(undefined)).toBeUndefined();
  });
});

describe("blogOgUrl", () => {
  it("names the banner in the URL, so a new banner is a new URL", () => {
    expect(blogOgUrl("p", "2026-11-29")).toBe("/og/blog/p?v=10-2026-11-29");
    expect(
      blogOgUrl(
        "p",
        "2026-11-29",
        "/blog/uploads/p/cover-deep-agents-fa5d06.webp",
      ),
    ).toBe("/og/blog/p?v=10-2026-11-29&b=cover-deep-agents-fa5d06");
  });
});
