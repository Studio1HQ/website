import { selectRows } from "@/lib/supabase-server";
import { COMPANY } from "@/lib/internal/team/company";
import { PERSON_KINDS, type PersonKind } from "@/lib/internal/team/shared";
import { teamPortrait } from "@/lib/internal/team/team-portrait";

/**
 * The page an ID card's QR code opens: studio1hq.com/id/<employee ID>. It
 * tells whoever scans the card that the holder is (or was) with Studio1,
 * and nothing more than the card itself shows.
 */

/** The QR print holds 42 characters, so the address has to stay under that. */
const QR_ROOM = 42;

/** An employee ID that can go in the address as it is; anything else gets no page. */
export function idCode(code: unknown): string | null {
  if (typeof code !== "string") return null;
  const clean = code.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,23}$/.test(clean) ? clean : null;
}

/**
 * What the card's QR code opens: the holder's page when they have an
 * employee ID that fits, the company's site when they don't.
 */
export function idCardLink(code: string | null | undefined) {
  const site = `https://${COMPANY.website}`;
  const clean = idCode(code);
  if (!clean) return site;
  const link = `${site}/id/${clean}`;
  return link.length <= QR_ROOM ? link : site;
}

export type VerifiedId = {
  name: string;
  code: string;
  designation: string;
  /** "Employee" or "Intern". */
  kind: string;
  /** "2026-11-03", or null when it isn't set. */
  joined_on: string | null;
  /** False once they've left: the card is no longer valid. */
  active: boolean;
  /** Their dot portrait from the team page, if they have one. */
  portrait: string | null;
};

export type VerifyResult = { ok: true; id: VerifiedId | null } | { ok: false };

/**
 * Who an employee ID belongs to. Open to anyone with the code, so it reads
 * only what is printed on the card: no email, no pay, nothing else.
 */
export async function verifyId(code: unknown): Promise<VerifyResult> {
  const clean = idCode(code);
  if (!clean) return { ok: true, id: null };
  // "_" matches any one character in the search, so the rows are checked again below.
  const result = await selectRows(
    "team_people",
    new URLSearchParams({
      select: "name,employee_code,kind,designation,joined_on,active",
      employee_code: `ilike.${clean}`,
      limit: "5",
    }),
  );
  if (!result.ok) {
    console.error(`[id] looking up an ID failed: ${result.message}`);
    return { ok: false };
  }
  const row = result.rows.find(
    (found) =>
      typeof found.employee_code === "string" &&
      found.employee_code.trim().toLowerCase() === clean.toLowerCase(),
  );
  if (!row || typeof row.name !== "string") return { ok: true, id: null };
  const kind = row.kind === "intern" ? "intern" : "employee";
  return {
    ok: true,
    id: {
      name: row.name,
      code: String(row.employee_code).trim(),
      designation: typeof row.designation === "string" ? row.designation : "",
      kind: PERSON_KINDS[kind as PersonKind],
      joined_on: typeof row.joined_on === "string" ? row.joined_on : null,
      active: row.active !== false,
      portrait: teamPortrait(row.name),
    },
  };
}
