import { describe, expect, it } from "vitest";
import { hasInlineImages, inlineImages, sameAfterMovingImages } from "@/lib/internal/blog/media";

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

describe("pasted images in code", () => {
  it("leaves examples in fenced and inline code as written", () => {
    const example = `![x](data:image/png;base64,${PNG})`;
    const real = `![Real chart](data:image/png;base64,${PNG})`;
    const body = `How it looks:\n\n\`\`\`md\n${example}\n\`\`\`\n\nOr inline: \`${example}\`.\n\n${real}\n\n~~~\n${example}`;
    expect(inlineImages(body).map((image) => image.alt)).toEqual(["Real chart"]);
  });
});

describe("a broken pasted image", () => {
  it("is given up on quickly, even with long runs of spaces", () => {
    const body = `![x](data:image/png;base64,${"AAAA          ".repeat(20_000)}`;
    const oneRun = `![x](data:image/png;base64,AAAA${" ".repeat(200_000)}`;
    const started = performance.now();
    expect(inlineImages(body)).toEqual([]);
    // The old pattern never finished this one (it rescanned the spaces for every split).
    expect(inlineImages(oneRun)).toEqual([]);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe("sameAfterMovingImages", () => {
  const sent = `Intro.\n\n![Bar chart](data:image/png;base64,${PNG})\n\nMiddle.\n\n![Pie $&](data:image/png;base64,${PNG})\n\nEnd.`;
  const url = (name: string) => `/internal/blog-media/11111111-1111-4111-8111-111111111111/${name}.webp`;

  it("matches the text once its pasted images point at uploads", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle.\n\n![Pie $&](${url("pie")})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(true);
  });

  it("matches when an image couldn't be moved and stayed as it was", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle.\n\n![Pie $&](data:image/png;base64,${PNG})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(true);
  });

  it("doesn't match when anything else changed", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle, edited.\n\n![Pie $&](${url("pie")})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(false);
    expect(sameAfterMovingImages(sent, `${sent} More.`)).toBe(false);
    expect(sameAfterMovingImages(sent, stored.replace("![Bar chart]", "![Other]"))).toBe(false);
  });
});
