import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The job itself is tested in lib/internal/inbound/data.test.ts; this is the
// secret check and the bell notices.
vi.mock("@/lib/internal/inbound/data", () => ({
  FOLLOW_UP_CRON: "cron:follow-up",
  queueDueFollowUps: vi.fn(async () => ({
    ok: true,
    queued: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Acme" },
      { id: "22222222-2222-4222-8222-222222222222", name: "Kestrel" },
    ],
    cleared: 1,
    skipped: 0,
    failed: 0,
  })),
}));
vi.mock("@/lib/internal/notifications/data", () => ({
  notify: vi.fn(async () => undefined),
}));

const { GET } = await import("@/app/api/cron/inbound-follow-ups/route");
const { queueDueFollowUps } = await import("@/lib/internal/inbound/data");
const { notify } = await import("@/lib/internal/notifications/data");

const SECRET = "a-cron-secret-of-some-length";
const call = (authorization?: string) =>
  GET(
    new NextRequest(
      "https://dashboard.studio1hq.com/api/cron/inbound-follow-ups",
      {
        headers: authorization ? { authorization } : {},
      },
    ),
  );

describe("the follow-up job's route", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.mocked(queueDueFollowUps).mockClear();
    vi.mocked(notify).mockClear();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("runs nothing without the right secret", async () => {
    for (const header of [undefined, "Bearer wrong", `Bearer ${SECRET}x`]) {
      expect((await call(header)).status).toBe(404);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(404);
    expect(queueDueFollowUps).not.toHaveBeenCalled();
  });

  it("tells the founders once per lead, in the bell only", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      queued: 2,
      cleared: 1,
      skipped: 0,
      failed: 0,
    });
    expect(notify).toHaveBeenCalledTimes(2);
    const [to, actor, notice] = vi.mocked(notify).mock.calls[0];
    expect([...to].length).toBeGreaterThan(0);
    expect(actor).toBe("cron:follow-up");
    expect(notice.title).toBe("Follow-up is due for Acme");
    expect(notice.href).toBe("/inbound/11111111-1111-4111-8111-111111111111");
    expect(`${notice.title} ${notice.body}`).not.toMatch(/[–—!]/);
  });

  it("answers 500 and tells nobody when the job fails", async () => {
    vi.mocked(queueDueFollowUps).mockResolvedValueOnce({
      ok: false,
      message: "db down",
    });
    expect((await call(`Bearer ${SECRET}`)).status).toBe(500);
    expect(notify).not.toHaveBeenCalled();
  });
});
