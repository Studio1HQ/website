import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INDEXNOW_KEY, recentUrls } from "@/lib/indexnow.mjs";

const entry = (path: string, lastmod: string) =>
  `<url><loc>https://www.studio1hq.com${path}</loc><lastmod>${lastmod}</lastmod></url>`;
const now = new Date("2026-12-26T10:00:00Z");

describe("IndexNow", () => {
  it("serves the key file that proves we own the host", () => {
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, "utf8").trim()).toBe(
      INDEXNOW_KEY,
    );
  });

  it("sends only pages changed today or yesterday", () => {
    const xml = [
      entry("/a", "2026-12-26"),
      entry("/b", "2026-12-25"),
      entry("/old", "2026-12-24"),
      entry("/future", "2027-01-04"),
    ].join("");
    expect(recentUrls(xml, now)).toEqual([
      "https://www.studio1hq.com/a",
      "https://www.studio1hq.com/b",
    ]);
  });

  it("sends nothing when nothing changed", () => {
    expect(recentUrls(entry("/old", "2026-11-01"), now)).toEqual([]);
  });
});
