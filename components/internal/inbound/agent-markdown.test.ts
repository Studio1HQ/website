import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AgentMarkdown } from "@/components/internal/inbound/agent-markdown";

const html = async (source: string) =>
  renderToStaticMarkup(await AgentMarkdown({ source }));

describe("the agent's Markdown on the research page", () => {
  it("renders headings, lists, tables and links that say where they go", async () => {
    const out = await html(
      "# Brief\n\n## Sources\n\n1. [Exa blog](https://exa.ai/blog)\n2. https://www.firecrawl.dev/blog\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n",
    );
    expect(out).toContain("<h1");
    expect(out).toContain("<ol");
    expect(out).toContain("<table");
    expect(out).toContain('href="https://exa.ai/blog"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    expect(out).toContain("(exa.ai)");
    // A bare address already says where it goes.
    expect(out).not.toContain("(firecrawl.dev)");
  });

  it("shows the real address when the words only mention it", async () => {
    const out = await html(
      "[exa.ai/blog?ref=evil.example](https://evil.example/x) and [Exa docs](https://exa.ai/docs)",
    );
    expect(out).toContain("(evil.example)");
    expect(out).toContain("(exa.ai)");
  });

  it("shows the real address for a name@ link or look-alike letters", async () => {
    const at = await html("<https://exa.ai@evil.example/x>");
    expect(at).toContain("(evil.example)");
    const lookalike = await html("[https://exа.ai/docs](https://exа.ai/docs)");
    expect(lookalike).toContain("(xn--");
  });

  it("drops raw HTML, never links a script address and never fetches a picture", async () => {
    const out = await html(
      'Hi <script>alert(1)</script> <img src=x onerror="alert(1)">\n\n[click](javascript:alert(1))\n\n![chart](https://evil.example/x.png)\n\n{1+1} and <Thing />',
    );
    expect(out).not.toContain("<script");
    expect(out).not.toContain("onerror");
    expect(out).not.toContain("javascript:");
    expect(out).not.toContain("<img");
    expect(out).toContain('href="https://evil.example/x.png"');
    expect(out).toContain("{1+1}");
  });

  it("keeps a lead's words in a code block as written", async () => {
    const out = await html("````text\n```\n[phish](https://evil.example)\n```\n````\n");
    expect(out).toContain("<pre");
    expect(out).not.toContain('href="https://evil.example"');
    expect(out).toContain("[phish](https://evil.example)");
  });

  it("renders the worker's run notes", async () => {
    const notes = readFileSync(
      new URL("./fixtures/run-notes.md", import.meta.url),
      "utf8",
    );
    const out = await html(notes);
    expect(out).toContain("What it searched and read");
    expect(out).toContain('href="https://exa.ai/blog"');
    expect(out).not.toContain("<script");
  });
});
