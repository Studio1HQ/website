import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase-server", async () => (await import("@/lib/internal/team/test-db")).fakeSupabase);

const { db, fakeSupabase } = await import("@/lib/internal/team/test-db");
const { billUpload, startBillUpload, uploadedBill } = await import("@/lib/internal/community/bills");
const { createRecord, deleteRecord, updateRecord } = await import("@/lib/internal/community/data");
const { cleanRecord } = await import("@/lib/internal/community/clean");
const { ENTITIES } = await import("@/lib/internal/community/schema");

const ME = "community@studio1hq.com";
const PDF = new TextEncoder().encode("%PDF-1.7 a bill");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Files the fake bucket holds, by path, and what was deleted. */
let stored: Map<string, Uint8Array>;
let removed: string[];

beforeEach(() => {
  vi.stubEnv("INTERNAL_AUTH_SECRET", "x".repeat(40));
  db.reset();
  stored = new Map();
  removed = [];
  vi.spyOn(fakeSupabase, "downloadFile").mockImplementation(async (_bucket: string, path: string) => {
    const bytes = stored.get(path);
    return bytes
      ? { ok: true as const, body: bytes.slice().buffer, contentType: "application/octet-stream" }
      : { ok: false as const, notFound: true, message: "404" };
  });
  vi.spyOn(fakeSupabase, "removeFiles").mockImplementation(async (_bucket: string, paths: string[]) => {
    removed.push(...paths);
    for (const path of paths) stored.delete(path);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

/** Starts an upload as `email` and puts `bytes` where the link points. */
async function upload(email: string, ext: "pdf" | "png", bytes: Uint8Array) {
  const start = await startBillUpload(email, ext);
  if (!start.ok) throw new Error(start.message);
  // The fake link is https://storage.test/<bucket>/<path>.
  stored.set(new URL(start.url).pathname.split("/").slice(2).join("/"), bytes);
  return { id: start.id, ext, name: "Pizza invoice.pdf" } as const;
}

describe("bill uploads", () => {
  it("only takes an upload id, a known type and a name", () => {
    const id = crypto.randomUUID();
    expect(billUpload({ id, ext: "pdf", name: "a.pdf" })).toEqual({ id, ext: "pdf", name: "a.pdf" });
    expect(billUpload({ id, ext: "html", name: "a.html" })).toBeNull();
    expect(billUpload({ id: "../../photos/x", ext: "pdf" })).toBeNull();
    expect(billUpload({ id, ext: "constructor" })).toBeNull();
    expect(billUpload("bills/x.pdf")).toBeNull();
  });

  it("keeps a PDF that is one, under bills/", async () => {
    const result = await uploadedBill(ME, await upload(ME, "pdf", PDF));
    expect(result.ok && result.file.path).toMatch(/^bills\/[0-9a-f-]{36}\/[A-Za-z0-9]{16}\.pdf$/);
    expect(result.ok && result.file.name).toBe("Pizza invoice.pdf");
  });

  it("refuses and deletes a file that isn't what it said", async () => {
    const given = await upload(ME, "pdf", PNG);
    const result = await uploadedBill(ME, given);
    expect(result.ok).toBe(false);
    expect(removed).toHaveLength(1);
  });

  it("won't hand one person's upload to someone else", async () => {
    const given = await upload("someone@studio1hq.com", "pdf", PDF);
    expect((await uploadedBill(ME, given)).ok).toBe(false);
  });

  it("refuses a type it doesn't take before handing out a link", async () => {
    expect((await startBillUpload(ME, "svg")).ok).toBe(false);
  });
});

describe("a cost's bill", () => {
  const COST = { description: "Pizza for 80", amount: "12000", currency: "INR" };
  const row = (id: string) => db.rows("community_expenses").find((item) => item.id === id)!;

  /** Adds the cost with `file` as its bill; its id. */
  async function add(file: Awaited<ReturnType<typeof bill>>) {
    const result = await createRecord("expense", COST, ME, file);
    if (!result.ok || !result.id) throw new Error("the cost didn't save");
    return result.id;
  }

  async function bill(bytes = PDF) {
    const checked = await uploadedBill(ME, await upload(ME, "pdf", bytes));
    if (!checked.ok) throw new Error(checked.message);
    return checked.file;
  }

  it("is set from a form only by clearing it", () => {
    const path = (value: string) => cleanRecord(ENTITIES.expense, { receipt_path: value }, "update");
    expect(path("")).toEqual({ ok: true, row: { receipt_path: null } });
    expect(path("bills/someone-else/x.pdf").ok).toBe(false);
  });

  it("is saved with a new cost", async () => {
    const file = await bill();
    const id = await add(file);
    expect(row(id)).toMatchObject({ receipt_path: file.path, receipt_name: "Pizza invoice.pdf" });
  });

  it("is deleted when the cost doesn't save", async () => {
    const file = await bill();
    const result = await createRecord("expense", { ...COST, description: "" }, ME, file);
    expect(result.ok).toBe(false);
    expect(removed).toEqual([file.path]);
  });

  it("deletes the file it replaces, and the one cleared", async () => {
    const first = await bill();
    const id = await add(first);
    const second = await bill();
    expect((await updateRecord("expense", id, {}, ME, second)).ok).toBe(true);
    expect(row(id).receipt_path).toBe(second.path);
    expect(removed).toEqual([first.path]);

    expect((await updateRecord("expense", id, { receipt_path: "" }, ME)).ok).toBe(true);
    expect(row(id)).toMatchObject({ receipt_path: null, receipt_name: null });
    expect(removed).toEqual([first.path, second.path]);
  });

  it("leaves the file alone when other fields change", async () => {
    const file = await bill();
    const id = await add(file);
    await updateRecord("expense", id, { status: "paid" }, ME);
    expect(row(id).receipt_path).toBe(file.path);
    expect(removed).toEqual([]);
  });

  it("goes with the cost", async () => {
    const file = await bill();
    const id = await add(file);
    expect((await deleteRecord("expense", id)).ok).toBe(true);
    expect(removed).toEqual([file.path]);
  });
});
