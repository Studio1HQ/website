import { NextResponse, type NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";
import { emailAddress } from "@/lib/internal/token";
import { canSeeMoney, requireMember } from "@/lib/internal/session";
import { listPayslips, payslipPdfInput } from "@/lib/internal/team/payroll";
import { COMPANY } from "@/lib/internal/team/company";
import { payslipPdf } from "@/lib/internal/team/payslip-pdf";
import { isMonthKey, monthLabel } from "@/lib/internal/team/shared";

/** At most this many payslips in one download, so a request can't run away. */
const MAX_SLIPS = 120;

const plain = (message: string, status: number) =>
  new NextResponse(message, { status, headers: { "cache-control": "no-store" } });

/**
 * Several payslips as one PDF, a page each, for a range of months:
 *   /money/payroll/bundle?from=YYYY-MM&to=YYYY-MM           your own, once shared
 *   /money/payroll/bundle?from=…&to=…&email=…|all           founders: anyone's, or everyone's
 * Made on the fly; nothing is stored.
 */
export async function GET(request: NextRequest) {
  const staff = await requireMember();
  const params = request.nextUrl.searchParams;
  const from = params.get("from");
  const to = params.get("to");
  if (!isMonthKey(from) || !isMonthKey(to) || from > to) return plain("Pick a from and to month.", 400);

  const admin = canSeeMoney(staff);
  const who = params.get("email");
  // Everyone else only ever gets their own, and only payslips already shared with them.
  const email = admin ? (who === "all" ? undefined : (emailAddress(who) ?? undefined)) : staff.email;
  const listed = await listPayslips({ email, ...(admin ? {} : { status: "sent" as const }) });
  if (!listed.ok) return plain("Couldn't load the payslips. Try again in a minute.", 500);
  const slips = listed.slips
    .filter((slip) => slip.month >= from && slip.month <= to)
    .sort((a, b) => a.month.localeCompare(b.month) || a.name.localeCompare(b.name))
    .slice(0, MAX_SLIPS);
  if (slips.length === 0) return plain(`No payslips from ${monthLabel(from)} to ${monthLabel(to)}.`, 404);

  const bundle = await PDFDocument.create();
  bundle.setTitle(`Payslips, ${monthLabel(from)} to ${monthLabel(to)}`);
  bundle.setAuthor(COMPANY.legalName);
  bundle.setCreator(`${COMPANY.legalName} Payroll`);
  bundle.setProducer(COMPANY.legalName);
  try {
    for (const slip of slips) {
      const bytes = await payslipPdf(await payslipPdfInput(slip));
      const doc = await PDFDocument.load(bytes);
      for (const page of await bundle.copyPages(doc, doc.getPageIndices())) bundle.addPage(page);
    }
  } catch (error) {
    console.error("[payroll] making the payslip bundle failed", error);
    return plain("Couldn't make the PDF.", 500);
  }
  const name = `Payslips-${from}${from === to ? "" : `-to-${to}`}.pdf`;
  return new NextResponse(new Uint8Array(await bundle.save()), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
