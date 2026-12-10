import {
  GOOGLE_SCOPES,
  googleAccessToken,
  googleError,
  serviceAccount,
} from "@/lib/internal/google";

/**
 * Reads one range of a Google Sheet as the dashboard's service account
 * (lib/internal/google.ts), which must be shared on the sheet as a Viewer.
 * Throws with a reason somebody can act on; callers turn that into a note.
 */
export async function readSheetRange(
  sheetId: string,
  range: string,
): Promise<string[][]> {
  const account = serviceAccount();
  if (!account) throw new Error("The Google service account isn't connected.");
  const token = await googleAccessToken(account, GOOGLE_SCOPES.sheets);
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${encodeURIComponent(range)}`,
    {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    },
  );
  if (response.status === 403 || response.status === 404) {
    throw new Error(
      `Google Sheets won't show the sign-ups tab (${await googleError(response)}). Share the responses sheet with ${account.email} as a Viewer, and turn on the Google Sheets API in its Google Cloud project.`,
    );
  }
  if (!response.ok)
    throw new Error(`Google Sheets answered: ${await googleError(response)}`);
  const json = (await response.json()) as { values?: unknown[][] };
  return (json.values ?? []).map((row) => row.map((cell) => String(cell ?? "")));
}
