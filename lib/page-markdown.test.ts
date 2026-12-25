import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";
import { HackathonFaqList } from "@/components/hackathons/hackathon-ui";
import { PaperServiceFaq } from "@/components/pages/shared/paper-service-kit";
import { pageToMarkdown, serverText } from "@/lib/page-markdown";

const items = [
  { question: "What does it cost?", answer: "We scope each one on a call." },
];

/** What an AI crawler gets for a page holding this element. */
function aiVersion(element: ReactElement): string {
  const { document } = parseHTML(
    `<html><body><main><h1>Page</h1>${renderToStaticMarkup(element)}</main></body></html>`,
  );
  return pageToMarkdown(document as unknown as Document, {
    pathname: "/page",
    textOf: serverText,
  });
}

describe("FAQs in the markdown AI crawlers get", () => {
  it.each([
    ["service pages", createElement(PaperServiceFaq, { index: 1, items })],
    ["/hackathons", createElement(HackathonFaqList, { items })],
  ])("%s: collapsed answers are included", (_, element) => {
    const markdown = aiVersion(element);
    expect(markdown).toContain("### What does it cost?");
    expect(markdown).toContain("We scope each one on a call.");
  });
});
