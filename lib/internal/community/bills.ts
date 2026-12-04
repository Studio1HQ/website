import "server-only";
import { downloadFile, selectRows, signedFileUrl, signedUploadUrl } from "@/lib/supabase-server";
import {
  MAX_FILE_BYTES,
  TEAM_BUCKET,
  cleanFileName,
  deleteTeamFiles,
  sniffType,
} from "@/lib/internal/team/files";
import { authSecret, sha256 } from "@/lib/internal/token";
import { isUuid } from "@/lib/internal/community/clean";
import { BILL_TYPES, type BillExtension } from "@/lib/internal/community/schema";

/**
 * The bill for a community cost: a PDF or a photo, in the private
 * team-files bucket under bills/. The browser puts it there itself, with a
 * one-off upload link (a scanned PDF is often over the 4 MB a server action
 * takes), then the cost is saved with the upload's id and the file is
 * checked here before the cost points at it. Served only through
 * /community/budget/bill/<expense id>, to community managers.
 */

export type BillUpload = { id: string; ext: BillExtension; name: string };
export type BillFile = { path: string; name: string };

const isExtension = (value: unknown): value is BillExtension =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(BILL_TYPES, value);

/** An upload as the form sent it, or null when it isn't one. */
export function billUpload(value: unknown): BillUpload | null {
  if (!value || typeof value !== "object") return null;
  const { id, ext, name } = value as Record<string, unknown>;
  if (!isUuid(id) || !isExtension(ext)) return null;
  return { id, ext, name: typeof name === "string" ? name.slice(0, 200) : "" };
}

/**
 * Where `email`'s upload `id` goes. Named from who they are, so nobody can
 * point a cost at a file someone else uploaded. Null without a signing secret.
 */
async function billPath(email: string, id: string, ext: BillExtension) {
  const secret = authSecret();
  if (!secret) return null;
  const tag = (await sha256(`bill:${secret}:${email}:${id}`)).replace(/[^a-zA-Z0-9]/g, "").slice(0, 16);
  return `bills/${id}/${tag}.${ext}`;
}

/** A new upload id and the link to PUT the bill to. */
export async function startBillUpload(
  email: string,
  ext: unknown,
): Promise<{ ok: true; id: string; url: string } | { ok: false; message: string }> {
  if (!isExtension(ext)) return { ok: false, message: "Add a PDF or a photo (PNG, JPEG or WebP) of the bill." };
  const id = crypto.randomUUID();
  const path = await billPath(email, id, ext);
  const signed = path ? await signedUploadUrl(TEAM_BUCKET, path) : null;
  if (!signed?.ok) {
    if (signed) console.error(`[community] upload link for ${path} failed: ${signed.message}`);
    return { ok: false, message: "Couldn't start the upload. Try again in a minute." };
  }
  return { ok: true, id, url: signed.url };
}

/**
 * The bill `email` uploaded, once it's checked: it has to be there, be no
 * bigger than 10 MB, and really be the PDF or image it said. Anything else
 * is deleted and refused.
 */
export async function uploadedBill(
  email: string,
  upload: BillUpload,
): Promise<{ ok: true; file: BillFile } | { ok: false; message: string }> {
  const path = await billPath(email, upload.id, upload.ext);
  if (!path) return { ok: false, message: "Couldn't save the bill. Try again in a minute." };
  const file = await downloadFile(TEAM_BUCKET, path);
  if (!file.ok) return { ok: false, message: "The bill didn't upload. Add it again." };
  const bytes = new Uint8Array(file.body);
  const type = BILL_TYPES[upload.ext];
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE_BYTES || sniffType(bytes) !== type) {
    await deleteTeamFiles([path]);
    return { ok: false, message: "That file isn't a PDF or a photo of up to 10 MB. Add the bill again." };
  }
  return { ok: true, file: { path, name: cleanFileName(upload.name || "Bill", type) } };
}

/** Deletes bill files, best effort (a failure is logged). */
export async function deleteBills(paths: (string | null | undefined)[]) {
  await deleteTeamFiles(paths.filter((path) => typeof path === "string" && path.startsWith("bills/")));
}

/** A two-minute link to cost `id`'s bill, or null. The caller checks who's asking. */
export async function billUrl(id: string): Promise<string | null> {
  if (!isUuid(id)) return null;
  const result = await selectRows<{ receipt_path: string | null }>(
    "community_expenses",
    new URLSearchParams({ select: "receipt_path", id: `eq.${id}`, limit: "1" }),
  );
  const path = result.ok ? result.rows[0]?.receipt_path : null;
  if (!path) return null;
  const signed = await signedFileUrl(TEAM_BUCKET, path, 120);
  if (!signed.ok) {
    console.error(`[community] signing the bill for ${id} failed: ${signed.message}`);
    return null;
  }
  return signed.url;
}
