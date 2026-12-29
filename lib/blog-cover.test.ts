import { describe, expect, it } from "vitest";
import { blogCoverUrl, blogOgUrl, uploadedBanner } from "@/lib/blog-cover";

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

describe("image URLs", () => {
  const post = { title: "Bun vs Deno: which to pick", tags: ["bun"] };
  const banner = "/blog/uploads/p/cover-deep-agents-fa5d06.webp";

  it("carry a short hash, the same for a cover and its share card", () => {
    expect(blogCoverUrl("p", post)).toMatch(/^\/blog-cover\/p\?v=[0-9a-f]{8}$/);
    expect(blogOgUrl("p", post).split("?")[1]).toBe(
      blogCoverUrl("p", post).split("?")[1],
    );
  });

  it("stay the same when an edit doesn't change the picture", () => {
    const edited = {
      title: "Bun vs Deno: an honest look, updated",
      tags: ["bun", "runtimes"],
      updatedDate: "2026-12-29",
    };
    expect(blogCoverUrl("p", edited)).toBe(blogCoverUrl("p", post));
    expect(blogOgUrl("p", edited)).toBe(blogOgUrl("p", post));
  });

  it("change when the words or the illustration do", () => {
    const url = blogCoverUrl("p", post);
    expect(
      blogCoverUrl("p", { ...post, title: "Bun vs Node: which" }),
    ).not.toBe(url);
    expect(blogCoverUrl("p", { ...post, coverArt: "rate-card" })).not.toBe(url);
  });

  it("follow the uploaded banner, not the title, when there is one", () => {
    const url = blogOgUrl("p", { ...post, bannerImage: banner });
    expect(url).toMatch(/^\/og\/blog\/p\?v=[0-9a-f]{8}$/);
    expect(url).not.toBe(blogOgUrl("p", post));
    expect(
      blogOgUrl("p", { title: "New", tags: [], bannerImage: banner }),
    ).toBe(url);
    expect(
      blogOgUrl("p", {
        ...post,
        bannerImage: banner.replace("fa5d06", "0b1c2d"),
      }),
    ).not.toBe(url);
  });
});
