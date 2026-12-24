import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase-server", async () => (await import("@/lib/internal/team/test-db")).fakeSupabase);

import { GET } from "@/app/api/cron/secret-santa/route";
import { db } from "@/lib/internal/team/test-db";

const SECRET = "a-long-enough-test-secret";
const call = (secret = SECRET) =>
  GET(new NextRequest("http://localhost/api/cron/secret-santa", { headers: { authorization: `Bearer ${secret}` } }));

describe("the Secret Santa announcement", () => {
  beforeEach(() => {
    db.reset();
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.useFakeTimers({ toFake: ["Date"] });
    db.add("secret_santa", { year: 2026, stage: "open", announced_at: null });
    db.add("team_people", { email: "a@studio1hq.com" }, { email: "i@studio1hq.com", kind: "intern" }, { email: "left@studio1hq.com", active: false });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("tells everyone active once, from 24 December", async () => {
    vi.setSystemTime("2026-12-23T04:00:00Z");
    await call();
    expect(db.rows("internal_notifications")).toHaveLength(0);
    vi.setSystemTime("2026-12-24T04:00:00Z");
    await call();
    await call();
    expect(db.rows("internal_notifications").map((row) => row.email)).toEqual(["a@studio1hq.com", "i@studio1hq.com"]);
    // A teaser: it points at the sidebar and doesn't give the surprise away.
    const [notice] = db.rows("internal_notifications");
    expect(notice.title).toBe("There's something special in the sidebar");
    expect(`${notice.title} ${notice.body} ${notice.href}`).not.toMatch(/santa/i);
  });

  it("refuses the wrong secret", async () => {
    vi.setSystemTime("2026-12-24T04:00:00Z");
    expect((await call("nope")).status).toBe(404);
    expect(db.rows("internal_notifications")).toHaveLength(0);
  });
});
