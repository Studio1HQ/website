import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { COMPANY } from "@/lib/internal/team/company";
import {
  amountInWords,
  reimbursedTotal,
  reimbursementLines,
  round2,
  salaryLines,
} from "@/lib/internal/team/payroll-math";
import {
  daysInMonth,
  defaultPayDate,
  labelWithPercent,
  monthLabel,
  sumLines,
  type PayDetails,
  type PayLine,
  type Payslip,
  type PersonKind,
} from "@/lib/internal/team/shared";
import { STUDIO1_LOGO } from "@/lib/internal/team/studio1-logo";

/**
 * The payslip PDF, laid out like Zoho's free payslip generator: employer,
 * month, employee summary, net pay, earnings and deductions side by side,
 * reimbursements, total net payable and the amount in words. Studio1 Sans,
 * A4, Studio1 orange only in the logo. Interns get an Internship Stipend
 * slip: the same layout, worded for a stipend. Of the bank account only
 * the last 4 digits are printed. Server only.
 *
 * The fonts are read from app/fonts at request time; next.config.ts traces
 * them into every /internal/** function (outputFileTracingIncludes).
 */

export type PayslipPdfInput = Pick<
  Payslip,
  | "name"
  | "email"
  | "employee_code"
  | "designation"
  | "joined_on"
  | "month"
  | "paid_days"
  | "lop_days"
  | "earnings"
  | "deductions"
  | "reimbursement"
  | "net"
> & {
  /** The day it's paid; the 1st of the next month when not set. */
  payDate?: string | null;
  /** Interns get a stipend slip. */
  kind?: PersonKind;
  /** Set once per person on People: department, pay mode, bank account, PAN, leaving date. */
  details?: Partial<PayDetails> | null;
  /** The approved claims in `reimbursement`, listed with what each was for. */
  claims?: { note: string; amount: number }[];
};

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 48;
const CONTENT = PAGE.width - MARGIN * 2;
/** Baseline of the footer line; its rule sits 18pt above. */
const FOOTER_TOP = PAGE.height - MARGIN + 6;

const hex = (value: string): RGB =>
  rgb(parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255);

const INK = hex("#1c1917");
const INK_2 = hex("#44403c");
const MUTED = hex("#78716c");
const FAINT = hex("#a8a29e");
const LINE = hex("#e7e5e4");
const SUNKEN = hex("#faf9f7");

let fontFiles: Promise<{ regular: Buffer; medium: Buffer }> | null = null;

function loadFonts() {
  fontFiles ??= Promise.all([
    readFile(path.join(process.cwd(), "app/fonts/Studio1Sans-Regular.ttf")),
    readFile(path.join(process.cwd(), "app/fonts/Studio1Sans-Medium.ttf")),
  ]).then(([regular, medium]) => ({ regular, medium }));
  // A failed read shouldn't stick: try again on the next payslip.
  fontFiles.catch(() => {
    fontFiles = null;
  });
  return fontFiles;
}

const rupeeFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹45,000.00 */
export function rupees(amount: number) {
  return rupeeFormat.format(Number.isFinite(amount) ? amount : 0);
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function shortDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return "—";
  // Timestamps (the pay date) are shown on their IST day.
  if (value.length !== 10) {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(date);
  }
  return dateFormat.format(date);
}

function days(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** "XXXX4321": the last 4 digits of an account number. */
export function maskedAccount(value: string | null | undefined) {
  const account = (value ?? "").replace(/\s+/g, "");
  if (!account) return "";
  return account.length <= 4 ? account : `XXXX${account.slice(-4)}`;
}

/** "1–31 Dec 2026", or from the joining day / to the leaving day when either falls in the month. */
export function payPeriod(month: string, joinedOn?: string | null, leftOn?: string | null) {
  const inMonth = (date: string | null | undefined) => (date && date.slice(0, 7) === month ? Number(date.slice(8, 10)) : null);
  const first = inMonth(joinedOn) ?? 1;
  const last = inMonth(leftOn) ?? daysInMonth(month);
  return `${first}–${Math.max(first, last)} ${monthLabel(month, true)}`;
}

/** The name for the download: "Payslip-Priya-Sharma-Nov-2026.pdf". */
export function payslipFileName(slip: Pick<Payslip, "name" | "email" | "month">) {
  const who = (slip.name || slip.email.split("@")[0])
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60);
  return `Payslip-${who || "employee"}-${monthLabel(slip.month, true).replace(" ", "-")}.pdf`;
}

/* --------------------------------------------------------------- drawing */

type Fonts = { regular: PDFFont; medium: PDFFont };

class Canvas {
  constructor(
    readonly page: PDFPage,
    readonly fonts: Fonts,
  ) {}

  /** PDF y for a distance from the top of the page. */
  y(top: number) {
    return PAGE.height - top;
  }

  /** Cuts text down to fit, with an ellipsis. */
  fit(value: string, font: PDFFont, size: number, width: number) {
    if (font.widthOfTextAtSize(value, size) <= width) return value;
    let text = value;
    while (text.length > 1 && font.widthOfTextAtSize(`${text}…`, size) > width) text = text.slice(0, -1);
    return `${text.trimEnd()}…`;
  }

  /** Splits text into lines no wider than `width`. */
  wrap(value: string, font: PDFFont, size: number, width: number) {
    const lines: string[] = [];
    let line = "";
    for (const word of value.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(next, size) > width) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  /** Text whose baseline sits `top` points from the top of the page. */
  text(
    value: string,
    x: number,
    top: number,
    options: { size?: number; font?: "regular" | "medium"; color?: RGB; align?: "left" | "right" | "center"; maxWidth?: number } = {},
  ) {
    const size = options.size ?? 9.5;
    const font = this.fonts[options.font ?? "regular"];
    const content = options.maxWidth ? this.fit(value, font, size, options.maxWidth) : value;
    const width = font.widthOfTextAtSize(content, size);
    const left = options.align === "right" ? x - width : options.align === "center" ? x - width / 2 : x;
    this.page.drawText(content, { x: left, y: this.y(top), size, font, color: options.color ?? INK });
  }

  line(x1: number, top1: number, x2: number, top2: number, color = LINE, thickness = 0.75) {
    this.page.drawLine({ start: { x: x1, y: this.y(top1) }, end: { x: x2, y: this.y(top2) }, color, thickness });
  }

  /** An SVG path, scaled from its own units, with its origin at (x, top). */
  path(d: string, x: number, top: number, scale: number, color: RGB) {
    this.page.drawSvgPath(d, { x, y: this.y(top), scale, color });
  }

  rect(x: number, top: number, width: number, height: number, color: RGB) {
    this.page.drawRectangle({ x, y: this.y(top + height), width, height, color });
  }

  /** A rounded box: fill, border, or both. */
  box(
    x: number,
    top: number,
    width: number,
    height: number,
    options: { fill?: RGB; border?: RGB; radius?: number; borderWidth?: number },
  ) {
    const r = Math.min(options.radius ?? 0, width / 2, height / 2);
    const w = width;
    const h = height;
    const path = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
    this.page.drawSvgPath(path, {
      x,
      y: this.y(top),
      color: options.fill,
      borderColor: options.border,
      borderWidth: options.border ? (options.borderWidth ?? 0.75) : 0,
    });
  }
}

/* ---------------------------------------------------------------- layout */

/** The payslip as PDF bytes. */
export async function payslipPdf(slip: PayslipPdfInput): Promise<Uint8Array> {
  const files = await loadFonts();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  // Whole fonts: @pdf-lib/fontkit's subsetting drops most of Studio1 Sans's glyphs.
  const fonts: Fonts = {
    regular: await pdf.embedFont(files.regular),
    medium: await pdf.embedFont(files.medium),
  };
  const month = monthLabel(slip.month);
  const person = slip.name || slip.email;
  const intern = slip.kind === "intern";
  const details = slip.details ?? {};
  const docName = intern ? "Internship stipend" : "Payslip";
  pdf.setTitle(`${docName} for ${month} – ${person}`);
  pdf.setSubject(`${docName}, ${month}`);
  pdf.setAuthor(COMPANY.legalName);
  pdf.setCreator(`${COMPANY.legalName} Payroll`);
  pdf.setProducer(COMPANY.legalName);
  pdf.setCreationDate(new Date());
  pdf.setModificationDate(new Date());

  const page = pdf.addPage([PAGE.width, PAGE.height]);
  const c = new Canvas(page, fonts);
  const right = MARGIN + CONTENT;

  /* Header: the Studio1 logo and the employer on the left, the month on the right. */
  const logoHeight = 24;
  for (const part of [STUDIO1_LOGO.mark, STUDIO1_LOGO.wordmark]) {
    c.path(part.d, MARGIN, MARGIN, logoHeight / STUDIO1_LOGO.height, hex(part.color));
  }
  let top = MARGIN + logoHeight + 22;
  c.text(COMPANY.legalName, MARGIN, top, { size: 11, font: "medium", maxWidth: CONTENT - 200 });
  top += 15;
  c.text(COMPANY.website, MARGIN, top, { size: 9, color: MUTED });
  for (const line of COMPANY.address.filter(Boolean)) {
    top += 12.5;
    c.text(line, MARGIN, top, { size: 9, color: MUTED, maxWidth: CONTENT - 200 });
  }
  if (intern) {
    c.text("Internship Stipend", right, MARGIN + 12, { size: 15, font: "medium", align: "right" });
    c.text(`for the month of ${month}`, right, MARGIN + 28, { size: 9, color: MUTED, align: "right" });
  } else {
    c.text("Payslip for the month of", right, MARGIN + 3, { size: 9, color: MUTED, align: "right" });
    c.text(month, right, MARGIN + 21, { size: 15, font: "medium", align: "right" });
  }

  top += 20;

  /* Employee summary: two matching columns of label and value. Net pay is
     the total at the foot of the slip, so it isn't repeated up here. */
  top += 26;
  c.text(intern ? "INTERN SUMMARY" : "EMPLOYEE SUMMARY", MARGIN, top, { size: 7.5, font: "medium", color: MUTED });
  const who = intern ? "Intern" : "Employee";
  // Left before the month was out: their last day ends the pay period.
  const leftOn = details.left_on && details.left_on.slice(0, 7) <= slip.month ? details.left_on : null;
  const optional = (label: string, value: string | null | undefined): [string, string][] => (value ? [[label, value]] : []);
  const columns: [string, string][][] = [
    [
      [`${who} name`, person],
      [`${who} ID`, slip.employee_code || "—"],
      ["Designation", slip.designation || "—"],
      ["Department", details.department || "—"],
      ["Date of joining", shortDate(slip.joined_on)],
      ...optional("Date of leaving", leftOn ? shortDate(leftOn) : null),
    ],
    [
      ["Pay period", payPeriod(slip.month, slip.joined_on, leftOn)],
      ["Pay date", shortDate(slip.payDate || defaultPayDate(slip.month))],
      ["Paid days", days(slip.paid_days)],
      ["LOP days", days(slip.lop_days)],
      ...optional("Pay mode", details.pay_mode),
      ...optional("Bank A/c No.", maskedAccount(details.bank_account)),
      ...optional("PAN", details.pan),
    ],
  ];
  const summaryRows = Math.max(...columns.map((rows) => rows.length));
  const summaryTop = top + 22;
  const half = CONTENT / 2;
  const labelWidth = 92;
  columns.forEach((rows, column) => {
    const left = MARGIN + column * half + (column ? 24 : 0);
    rows.forEach(([label, value], index) => {
      const rowTop = summaryTop + index * 19;
      c.text(label, left, rowTop, { size: 9.5, color: MUTED });
      c.text(":", left + labelWidth, rowTop, { size: 9.5, color: FAINT });
      c.text(value, left + labelWidth + 10, rowTop, {
        size: 9.5,
        font: "medium",
        maxWidth: half - 24 - labelWidth - 10,
      });
    });
  });

  top = summaryTop + (summaryRows - 1) * 19 + 30;

  /* Earnings and deductions, side by side. One-off reimbursements are listed
     with the claims below, not as salary. */
  const earnings = salaryLines(slip.earnings);
  const repaid = [
    ...(slip.claims ?? []).filter((claim) => claim.amount > 0),
    ...reimbursementLines(slip.earnings),
  ];
  const repaidTotal = reimbursedTotal(slip);
  // Claims the list doesn't name (an older slip) still show as one line.
  const unnamed = round2(repaidTotal - repaid.reduce((sum, item) => sum + item.amount, 0));
  if (unnamed > 0.005) repaid.push({ note: "Approved expense claims", amount: unnamed });
  const shownRepaid = repaid.slice(0, 6);
  const repaidHeight = repaidTotal > 0 ? 30 + shownRepaid.length * 15 + 12 : 0;
  const headHeight = 26;
  const count = Math.max(earnings.length, slip.deductions.length, 1);
  // Long slips get tighter rows so everything stays above the footer rule:
  // rows share whatever the blocks under the table leave over.
  const wordsLabel = "Amount in words : ";
  const words = amountInWords(slip.net);
  const wordsWidth = fonts.regular.widthOfTextAtSize(wordsLabel, 9) + fonts.medium.widthOfTextAtSize(words, 9);
  const wordsLines = wordsWidth <= CONTENT ? [] : c.wrap(words, fonts.medium, 9, CONTENT);
  const below = 16 + (repaidHeight ? repaidHeight + 16 : 0) + 52 + 20 + 14 * wordsLines.length + 20;
  const room = FOOTER_TOP - 18 - below - top - headHeight - 12 - 28;
  const rowHeight = Math.max(13, Math.min(22, Math.floor(room / count)));
  const tableHeight = headHeight + count * rowHeight + 12 + 28;
  const tableTop = top;
  c.box(MARGIN, tableTop, CONTENT, headHeight + 6, { fill: SUNKEN, radius: 0 });
  c.rect(MARGIN + 0.5, tableTop + headHeight, CONTENT - 1, 7, hex("#ffffff"));
  c.line(MARGIN, tableTop + headHeight, right, tableTop + headHeight);

  const head = (label: string, x: number, align: "left" | "right" = "left") =>
    c.text(label, x, tableTop + 16.5, { size: 7.5, font: "medium", color: MUTED, align });
  head(intern ? "STIPEND" : "EARNINGS", MARGIN + 14);
  head("AMOUNT", MARGIN + half - 14, "right");
  head("DEDUCTIONS", MARGIN + half + 14);
  head("AMOUNT", right - 14, "right");

  // TDS and tax show their share of the gross: "TDS (5%)".
  const gross = sumLines(earnings);
  const column = (lines: readonly PayLine[], left: number, percent = false) => {
    lines.forEach((line, index) => {
      const rowTop = tableTop + headHeight + 16 + index * rowHeight;
      const label = percent ? labelWithPercent(line, gross) : line.label;
      c.text(label, left + 14, rowTop, { size: 9.5, color: INK_2, maxWidth: half - 120 });
      c.text(rupees(line.amount), left + half - 14, rowTop, { size: 9.5, align: "right" });
    });
    if (lines.length === 0) {
      c.text("None", left + 14, tableTop + headHeight + 16, { size: 9.5, color: FAINT });
    }
  };
  column(earnings, MARGIN);
  column(slip.deductions, MARGIN + half, true);

  const totalTop = tableTop + headHeight + count * rowHeight + 12;
  c.line(MARGIN, totalTop, right, totalTop);
  const grossLabel = intern ? "Gross stipend" : "Gross earnings";
  c.text(grossLabel, MARGIN + 14, totalTop + 18, { size: 9.5, font: "medium" });
  c.text(rupees(gross), MARGIN + half - 14, totalTop + 18, { size: 9.5, font: "medium", align: "right" });
  c.text("Total deductions", MARGIN + half + 14, totalTop + 18, { size: 9.5, font: "medium" });
  c.text(rupees(sumLines(slip.deductions)), right - 14, totalTop + 18, { size: 9.5, font: "medium", align: "right" });
  c.line(MARGIN + half, tableTop, MARGIN + half, tableTop + tableHeight);
  c.box(MARGIN, tableTop, CONTENT, tableHeight, { border: LINE, radius: 0 });

  top = tableTop + tableHeight + 16;

  /* Reimbursements, when there are any: each one with what it was for. */
  if (repaidHeight) {
    c.box(MARGIN, top, CONTENT, repaidHeight, { border: LINE, radius: 0 });
    c.text("Reimbursements", MARGIN + 14, top + 18, { size: 9.5, font: "medium" });
    c.text(rupees(repaidTotal), right - 14, top + 18, { size: 9.5, font: "medium", align: "right" });
    shownRepaid.forEach((item, index) => {
      const rowTop = top + 34 + index * 15;
      const last = index === shownRepaid.length - 1 && repaid.length > shownRepaid.length;
      const note = last ? `${item.note} and ${repaid.length - shownRepaid.length} more` : item.note;
      c.text(note, MARGIN + 14, rowTop, { size: 8.5, color: INK_2, maxWidth: CONTENT - 140 });
      const amount = last
        ? round2(repaid.slice(index).reduce((sum, rest) => sum + rest.amount, 0))
        : item.amount;
      c.text(rupees(amount), right - 14, rowTop, { size: 8.5, color: MUTED, align: "right" });
    });
    top += repaidHeight + 16;
  }

  /* Total net payable and the amount in words. */
  const netHeight = 52;
  c.box(MARGIN, top, CONTENT, netHeight, { fill: SUNKEN, border: LINE, radius: 0 });
  c.text("TOTAL NET PAYABLE", MARGIN + 16, top + 22, { size: 10, font: "medium" });
  c.text(
    repaidTotal > 0
      ? `${grossLabel} − Total deductions + Reimbursements`
      : `${grossLabel} − Total deductions`,
    MARGIN + 16,
    top + 37,
    { size: 8.5, color: MUTED },
  );
  c.text(rupees(slip.net), right - 16, top + 32, { size: 15, font: "medium", align: "right" });
  top += netHeight + 20;

  if (wordsLines.length === 0) {
    c.text(words, right, top, { size: 9, font: "medium", align: "right" });
    c.text(wordsLabel, right - fonts.medium.widthOfTextAtSize(words, 9), top, { size: 9, color: MUTED, align: "right" });
  } else {
    c.text(wordsLabel.trim(), right, top, { size: 9, color: MUTED, align: "right" });
    wordsLines.forEach((line, index) => {
      c.text(line, right, top + 14 * (index + 1), { size: 9, font: "medium", align: "right" });
    });
  }

  /* Footer. */
  c.text(`This is a system-generated ${intern ? "stipend slip" : "payslip"} and needs no signature.`, PAGE.width / 2, FOOTER_TOP, {
    size: 8.5,
    color: FAINT,
    align: "center",
  });

  return pdf.save();
}
