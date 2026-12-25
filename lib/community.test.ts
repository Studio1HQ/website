import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (load: unknown) => load }));
vi.mock("@/lib/supabase-server", () => ({
  isSupabaseConfigured: () => true,
  selectRows: async () => ({
    ok: true,
    rows: ["hackathon", "meetup"].map((kind, i) => ({
      id: String(i),
      name: `Campus ${kind}`,
      kind,
      status: "done",
      format: "in-person",
      starts_on: "2026-11-28",
      ends_on: "2026-11-29",
      city: "Kolkata",
      venue: "",
      registration_url: null,
      recap_url: null,
    })),
  }),
}));

import { isUpcomingEvent } from "@/data/events";
import {
  loadCommunity,
  loadStudioEvents,
  toStudioEvent,
} from "@/lib/community";

describe("the events record", () => {
  it("only links to web addresses", () => {
    const item = {
      id: "d-1",
      name: "Meetup",
      kind: "meetup" as const,
      date: "2026-11-28",
      city: "Kolkata",
      online: false,
      upcoming: false,
      external: true,
      cta: "Recap",
      ours: true,
    };
    const link = (href: string) => toStudioEvent({ ...item, href }).link;
    expect(link("https://lu.ma/x")).toBe("https://lu.ma/x");
    expect(link("javascript:alert(1)")).toBeUndefined();
  });

  it("gives /events and /community the same counts", async () => {
    const now = new Date("2026-12-25T10:00:00Z").getTime();
    const past = (await loadStudioEvents(now)).filter(
      (event) => !isUpcomingEvent(event, now),
    );
    const { totals } = await loadCommunity(now);
    expect(past).toHaveLength(totals.events);
    expect(past.filter((event) => event.kind === "Hackathon")).toHaveLength(
      totals.hackathons,
    );
    expect(past.at(-1)).toMatchObject({
      day: 28,
      endDay: 29,
      place: "Kolkata",
    });
  });
});
