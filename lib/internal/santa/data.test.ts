import { beforeEach, describe, expect, it, vi } from "vitest";

const callRpc = vi.hoisted(() => vi.fn());
const insertRows = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-server", () => ({ callRpc, insertRows, deleteRows: vi.fn(), selectRows: vi.fn(), updateRows: vi.fn(), upsertRows: vi.fn() }));

import { drawNames, reveal, tellEveryone } from "@/lib/internal/santa/data";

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

it("doesn't say \"draw first\" when the round is already revealed", async () => {
  callRpc.mockReset().mockResolvedValue({ ok: true, data: false });
  const result = await reveal(2026);
  expect(result.ok).toBe(false);
  expect(result.message).not.toMatch(/draw/i);
});

it("rings the bell for a team bigger than one notice takes", async () => {
  insertRows.mockReset().mockResolvedValue({ ok: true });
  const team = Array.from({ length: 150 }, (_, index) => `p${index}@studio1hq.com`);
  await tellEveryone(team, "", { kind: "other", title: "Hello", href: "/" });
  const told = insertRows.mock.calls.flatMap(([, rows]) => rows.map((row: { email: string }) => row.email));
  expect(told).toEqual(team);
});
