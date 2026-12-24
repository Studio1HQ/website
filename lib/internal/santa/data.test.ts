import { beforeEach, describe, expect, it, vi } from "vitest";

const callRpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-server", () => ({ callRpc, deleteRows: vi.fn(), selectRows: vi.fn(), updateRows: vi.fn(), upsertRows: vi.fn() }));

import { drawNames } from "@/lib/internal/santa/data";

const DEADLOCK = { ok: false, message: '500 {"code":"40P01","message":"deadlock detected"}' };

describe("drawing names", () => {
  beforeEach(() => callRpc.mockReset());

  it("tries again when someone's save lands in the same instant", async () => {
    callRpc.mockResolvedValueOnce(DEADLOCK).mockResolvedValueOnce({ ok: true, data: 8 });
    expect(await drawNames(2026)).toEqual({ ok: true, count: 8 });
    expect(callRpc).toHaveBeenCalledTimes(2);
  });

  it("gives up after three tries, and doesn't repeat any other refusal", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    callRpc.mockResolvedValue(DEADLOCK);
    expect((await drawNames(2026)).ok).toBe(false);
    expect(callRpc).toHaveBeenCalledTimes(3);
    callRpc.mockReset().mockResolvedValue({ ok: false, message: '400 {"code":"P0001","message":"santa_closed"}' });
    expect(await drawNames(2026)).toMatchObject({ ok: false, message: expect.stringContaining("closed") });
    expect(callRpc).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
  });
});
