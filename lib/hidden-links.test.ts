import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hiddenLinkGroups } from "@/data/hidden-links";

const SITE = path.join(process.cwd(), "app", "(site)");

/** A site path resolves to a page file, allowing one dynamic segment. */
function routeExists(href: string) {
  const parts = href.split("/").filter(Boolean);
  const direct = path.join(SITE, ...parts, "page.tsx");
  if (existsSync(direct)) return true;
  const parent = path.join(SITE, ...parts.slice(0, -1));
  if (!existsSync(parent)) return false;
  return readdirSync(parent).some(
    (entry) =>
      entry.startsWith("[") &&
      existsSync(path.join(parent, entry, "page.tsx")),
  );
}

describe("/link", () => {
  it("only lists pages that exist", () => {
    for (const group of hiddenLinkGroups()) {
      for (const link of group.links.flatMap((l) => [l, ...(l.children ?? [])])) {
        if (link.href.startsWith("http")) continue;
        expect(routeExists(link.href), link.href).toBe(true);
      }
    }
  });

  it("never lists the same page twice", () => {
    const hrefs = hiddenLinkGroups().flatMap((group) =>
      group.links.flatMap((link) => [link.href, ...(link.children ?? []).map((c) => c.href)]),
    );
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
