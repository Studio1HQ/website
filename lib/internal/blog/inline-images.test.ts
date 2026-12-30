import { describe, expect, it } from "vitest";
import {
  LONGEST_RUN,
  MISSING_IMAGE,
  hasInlineImages,
  inlineImages,
  moveHtmlImages,
  moveInlineImages,
  sameAfterMovingImages,
  stuckText,
  withoutStuckText,
  type InlineImage,
  type Saved,
} from "@/lib/internal/blog/inline-images";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const URI = `data:image/png;base64,${PNG}`;
/** As long as a real screenshot. */
const BIG = `data:image/png;base64,${"iVBORw0KGgo+AbC/".repeat(25_000)}`;

/** Saves every image as /u/1, /u/2…; or answers `result` for all of them. */
async function move(text: string, result?: Saved) {
  const images: InlineImage[] = [];
  const moved = await moveInlineImages(text, async (image) => {
    images.push(image);
    return result ?? { url: `/u/${images.length}` };
  });
  return { ...moved, images };
}

describe("pasted images in a post's text", () => {
  it("finds one, with its alt text, type and bytes", () => {
    const body = `Intro.\n\n![Bar chart: devs ship](${URI})\n\nAfter.`;
    expect(hasInlineImages(body)).toBe(true);
    expect(inlineImages(body)).toEqual([{ alt: "Bar chart: devs ship", type: "png", data: PNG }]);
  });

  it("leaves ordinary images and text alone", async () => {
    const body = "![Logo](/internal/blog-media/x/logo.webp) and data:image words";
    expect(hasInlineImages(body)).toBe(false);
    expect(await move(body)).toMatchObject({ body, moved: 0, images: [] });
  });

  it.each([
    ["as copied", `![A chart](${URI})`, "![A chart](/u/1)"],
    ["with the link on the next line", `![A chart]\n(${URI})`, "![A chart](/u/1)"],
    ["wrapped over lines", `![A chart](data:image/jpg;base64,${PNG.slice(0, 20)}\n${PNG.slice(20)})`, "![A chart](/u/1)"],
    ["with a caption", `![A chart](${URI} "How it went")`, '![A chart](/u/1 "How it went")'],
    ["in angle brackets", `![A chart](<${URI}>)`, "![A chart](/u/1)"],
    ["pasted as plain text", `!\\[A chart]\n(${URI})`, "![A chart](/u/1)"],
    ["pasted as plain text, fully escaped", `\\!\\[A \\[big\\] chart\\]\\(${URI}\\)`, "![A \\[big\\] chart](/u/1)"],
    ["with brackets in the alt text", `![A [big] chart](${URI})`, "![A \\[big\\] chart](/u/1)"],
    ["inside a link", `[![A chart](${URI})](https://example.com)`, "[![A chart](/u/1)](https://example.com)"],
    ["as HTML", `<img width="20" src="${URI}" alt="A {chart}" />`, "![A \\{chart\\}](/u/1)"],
    ["on its own", `Look:\n\n${URI}\n\nThere.`, "Look:\n\n![](/u/1)\n\nThere."],
    ["on its own in angle brackets", `<${URI}>`, "![](/u/1)"],
    ["as a link's address", `[Open it](${URI})`, "[Open it](/u/1)"],
    ["with a parameter", `![A chart](data:image/png;charset=utf-8;base64,${PNG})`, "![A chart](/u/1)"],
    ["cut off at the end", `Before.\n\n![A chart](${URI}`, "Before.\n\n![A chart](/u/1)"],
  ])("moves one %s", async (_, body, expected) => {
    const result = await move(body);
    expect(result.body).toBe(expected);
    expect(result.moved).toBe(1);
    expect(result.images[0].data).toBe(PNG);
  });

  it("moves images the way Google Docs copies them, with the files at the end", async () => {
    const body = `Intro.\n\n![Bar chart][image1]\n\nMiddle ![][image2] and ![image1].\n\n[image1]: <${URI}>\n\n[image2]: <${BIG}>\n`;
    const result = await move(body);
    expect(result.body).toBe("Intro.\n\n![Bar chart](/u/1)\n\nMiddle ![](/u/2) and ![image1](/u/1).\n\n\n");
    expect(result.moved).toBe(2);
  });

  it("moves the same when the editor escaped them", async () => {
    const body = `!\\[Bar chart]\\[image1]\n\n\\[image1]: \\<${URI}>`;
    expect((await move(body)).body).toBe("![Bar chart](/u/1)\n\n");
  });

  it("shows a file nothing points at, instead of losing it", async () => {
    expect((await move(`Text.\n\n[image1]: <${URI}>`)).body).toBe("Text.\n\n![](/u/1)\n");
  });

  it("keeps two images on one line apart, and saves a repeated one once", async () => {
    const result = await move(`![One](${URI}) then ![Two](/ok.png) and ![Three](${URI})`);
    expect(result.body).toBe("![One](/u/1) then ![Two](/ok.png) and ![Three](/u/1)");
    expect(result.images).toHaveLength(1);
  });

  it("takes alt text as written", async () => {
    expect((await move(`![Pie $& \\_x\\_](${URI})`)).body).toBe("![Pie $& \\_x\\_](/u/1)");
  });
});

describe("pasted images in code", () => {
  it("leaves examples in fenced and inline code as written", async () => {
    const example = `![x](${URI})`;
    const body = `How it looks:\n\n\`\`\`md\n${example}\n\`\`\`\n\nOr inline: \`${example}\`.\n\n![Real chart](${URI})\n\n~~~\n${example}`;
    const result = await move(body);
    expect(result.images.map((image) => image.alt)).toEqual(["Real chart"]);
    expect(result.body).toBe(body.replace(`![Real chart](${URI})`, "![Real chart](/u/1)"));
  });

  it("points a huge one at its upload, so the post still opens", async () => {
    expect((await move(`\`\`\`md\n![x](${BIG})\n\`\`\``)).body).toBe("```md\n![x](/u/1)\n```");
  });
});

describe("an image that can't be kept", () => {
  it("leaves a note where it was, once it's certain", async () => {
    const result = await move(`Before.\n\n!\\[Bar chart]\n(${BIG}`, "unusable");
    expect(result.body).toBe(`Before.\n\n**\\[${MISSING_IMAGE}: Bar chart]**`);
    expect(result).toMatchObject({ moved: 0, missing: 1, left: 0 });
  });

  it("stays as it was when storage is down", async () => {
    const body = `![One](${URI}) text ![Two](${BIG})`;
    expect(await move(body, "later")).toMatchObject({ body, moved: 0, left: 2 });
  });
});

describe("speed", () => {
  it("handles a broken file with long runs of spaces", async () => {
    const started = performance.now();
    await move(`![x](data:image/png;base64,${"AAAA          ".repeat(20_000)}`);
    await move(`![x](data:image/png;base64,AAAA${" ".repeat(200_000)}`);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("handles ten full-size screenshots", async () => {
    const started = performance.now();
    const body = Array.from({ length: 10 }, (_, index) => `![Shot ${index}](${BIG}${index}A)\n\nText.`).join("\n\n");
    expect((await move(body)).moved).toBe(10);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("stuckText", () => {
  it("is null for a normal post, long links and code included", () => {
    const long = "x".repeat(LONGEST_RUN * 2);
    expect(stuckText(`## Title\n\nText with ![Logo](/a.webp) and [a diagram](https://mermaid.live/edit#pako:${long}).`)).toBeNull();
    expect(stuckText(`\`\`\`text\n${long}\n\`\`\``)).toBeNull();
    expect(stuckText(`![small](${URI})`)).toBeNull();
  });

  it("says what is in the way, and withoutStuckText takes it out", () => {
    expect(stuckText(`One ![a](${BIG}) two`)).toEqual({ kind: "images", count: 1 });
    expect(withoutStuckText(`One ![a](${BIG}) two`)).toBe(`One **\\[${MISSING_IMAGE}: a]** two`);
    const run = "AbCd".repeat(LONGEST_RUN);
    expect(stuckText(`One ${run} two`)).toEqual({ kind: "run", start: "AbCd".repeat(10), length: run.length });
    expect(withoutStuckText(`One ${run} two`)).toBe(`One ${"AbCd".repeat(10)}… two`);
    expect(stuckText(withoutStuckText(`One ${run} two`))).toBeNull();
  });
});

describe("moveHtmlImages", () => {
  it("swaps each file for its address and drops one that failed", async () => {
    const html = `<p>Hi <img alt="a" src="${URI}"> and <img src="${BIG}"></p>`;
    const result = await moveHtmlImages(html, async (image) => (image.data === PNG ? { url: "/u/1" } : "unusable"));
    expect(result).toEqual({ html: '<p>Hi <img alt="a" src="/u/1"> and </p>', failed: 1 });
  });
});

describe("sameAfterMovingImages", () => {
  const sent = `Intro.\n\n![Bar chart](${URI})\n\nMiddle.\n\n![Pie $&](${URI})\n\nEnd.`;
  const url = (name: string) => `/internal/blog-media/11111111-1111-4111-8111-111111111111/${name}.webp`;

  it("matches the text once its pasted images point at uploads", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle.\n\n![Pie $&](${url("pie")})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(true);
  });

  it("matches when an image couldn't be moved and stayed as it was, or became a note", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle.\n\n![Pie $&](${URI})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(true);
    expect(sameAfterMovingImages(sent, withoutStuckText(sent))).toBe(true);
  });

  it("matches whatever moveInlineImages makes of every form", async () => {
    const all = `!\\[A]\n(${URI})\n\n![B][image1]\n\n<img src="${URI}">\n\n${URI}\n\n[C](${URI})\n\n[image1]: <${BIG}>\n\nEnd.`;
    expect(sameAfterMovingImages(all, (await move(all)).body)).toBe(true);
    expect(sameAfterMovingImages(all, (await move(all, "unusable")).body)).toBe(true);
  });

  it("doesn't match when anything else changed", () => {
    const stored = `Intro.\n\n![Bar chart](${url("bar-chart")})\n\nMiddle, edited.\n\n![Pie $&](${url("pie")})\n\nEnd.`;
    expect(sameAfterMovingImages(sent, stored)).toBe(false);
    expect(sameAfterMovingImages(sent, `${sent} More.`)).toBe(false);
    expect(sameAfterMovingImages(sent, stored.replace("![Bar chart]", "![Other]"))).toBe(false);
  });
});
