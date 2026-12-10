import { describe, expect, it } from "vitest";
import { hasInlineImages, inlineImages } from "@/lib/internal/blog/media";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("pasted images in a post's text", () => {
  it("finds one, with its alt text, type and bytes", () => {
    const body = `Intro.\n\n![Bar chart: devs ship](data:image/png;base64,${PNG})\n\nAfter.`;
    expect(hasInlineImages(body)).toBe(true);
    expect(inlineImages(body)).toEqual([
      { text: `![Bar chart: devs ship](data:image/png;base64,${PNG})`, alt: "Bar chart: devs ship", type: "png", data: PNG },
    ]);
  });

  it("finds one whose link is on the next line, or wrapped, or titled", () => {
    const body = `![A chart]\n(data:image/jpg;base64,${PNG.slice(0, 20)}\n${PNG.slice(20)} "Title")`;
    const [image] = inlineImages(body);
    expect(image).toMatchObject({ alt: "A chart", type: "jpeg", data: PNG });
    expect(image.text).toBe(body);
  });

  it("leaves ordinary images and text alone", () => {
    const body = "![Logo](/internal/blog-media/x/logo.webp) and data:image words";
    expect(hasInlineImages(body)).toBe(false);
    expect(inlineImages(body)).toEqual([]);
  });
});
