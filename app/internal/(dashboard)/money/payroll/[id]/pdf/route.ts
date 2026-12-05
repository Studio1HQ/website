import { NextResponse, type NextRequest } from "next/server";
import { emailAddress } from "@/lib/internal/token";
import { canSeeMoney, requireMember } from "@/lib/internal/session";
import { draftPayslip, getPayslip, payslipPdfInput, previewPayslip } from "@/lib/internal/team/payroll";
import { payslipFileName, payslipPdf } from "@/lib/internal/team/payslip-pdf";
import { cleanLines, isDateKey, isMonthKey, type Payslip } from "@/lib/internal/team/shared";

type Props = { params: Promise<{ id: string }> };

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "cache-control": "no-store" } });

/**
 * A payslip as a PDF, made on the fly (nothing is stored):
 *   /money/payroll/<id>/pdf                         a saved slip: admins, or
 *                                                      its own employee once sent
 *   /money/payroll/draft/pdf?email=…&month=YYYY-MM  an unsaved draft: admins
 *     …&edit={"earnings":[…],"deductions":[…],"lopDays":n,"payDate":"YYYY-MM-DD"}  with the editor's
 *     unsaved lines, so the preview matches what's typed before it's saved
 */

/** The editor's unsaved lines from the preview link, or null. */
function readEdit(value: string | null) {
  if (!value || value.length > 8000) return null;
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const lopDays = Number(parsed.lopDays);
    if (!Number.isFinite(lopDays)) return null;
    const payDate = isDateKey(parsed.payDate) ? parsed.payDate : null;
    return { earnings: cleanLines(parsed.earnings), deductions: cleanLines(parsed.deductions), lopDays, payDate };
  } catch {
    return null;
  }
}
export async function GET(request: NextRequest, { params }: Props) {
  const staff = await requireMember();
  const { id } = await params;
  let slip: Payslip | null = null;

  if (id === "draft") {
    if (!canSeeMoney(staff)) return notFound();
    const email = emailAddress(request.nextUrl.searchParams.get("email"));
    const month = request.nextUrl.searchParams.get("month");
    if (email && isMonthKey(month)) {
      const edit = readEdit(request.nextUrl.searchParams.get("edit"));
      slip = edit ? await previewPayslip(email, month, edit) : await draftPayslip(email, month);
    }
  } else {
    slip = await getPayslip(id);
    if (slip && !canSeeMoney(staff) && !(slip.email === staff.email && slip.status === "sent")) slip = null;
  }
  if (!slip) return notFound();

  let bytes: Uint8Array;
  try {
    bytes = await payslipPdf(await payslipPdfInput(slip));
  } catch (error) {
    console.error(`[payroll] making the PDF for ${slip.email} failed`, error);
    return new NextResponse("Couldn't make the PDF.", { status: 500, headers: { "cache-control": "no-store" } });
  }
  const name = payslipFileName(slip);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf",
      // ?download=1 saves it instead of opening it in the browser.
      "content-disposition": `${request.nextUrl.searchParams.get("download") ? "attachment" : "inline"}; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
