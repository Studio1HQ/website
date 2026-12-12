import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Logo from "@/components/ui/svgs/logo";
import { COMPANY } from "@/lib/internal/team/company";
import { verifyId } from "@/lib/internal/team/id-verify";
import { PAPER_SCOPE } from "@/lib/paper";

export const metadata: Metadata = {
  title: "Studio1 ID check",
  robots: { index: false, follow: false },
};

const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const checkedAt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

type Props = { params: Promise<{ code: string }> };

/**
 * What a Studio1 ID card's QR code opens: whether the card is real, whose
 * it is and whether they're still with the company. No sign-in, and only
 * what is printed on the card.
 */
export default async function IdCheckPage({ params }: Props) {
  const { code } = await params;
  const result = await verifyId(decodeURIComponent(code));
  const id = result.ok ? result.id : null;
  const now = `${checkedAt.format(new Date())} IST`;

  const rows = id
    ? [
        { label: "Employee ID", value: id.code, mono: true },
        { label: "Designation", value: id.designation || id.kind },
        { label: "Type", value: id.kind },
        {
          label: "With Studio1 since",
          value: id.joined_on
            ? monthYear.format(new Date(`${id.joined_on}T00:00:00Z`))
            : "Not recorded",
        },
        { label: "Issued by", value: COMPANY.legalName },
      ]
    : [];

  return (
    <main
      style={PAPER_SCOPE}
      className="flex min-h-screen items-center justify-center px-4 py-14"
    >
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 flex items-center gap-2.5">
          <Logo className="size-8" />
          <span className="text-[17px] font-medium text-[#141414]">
            Studio1
          </span>
        </Link>

        <div className="overflow-hidden rounded-[14px] border border-[#141414]/10 bg-white shadow-[0_1px_2px_rgba(20,20,20,0.05)]">
          {id ? (
            <>
              {/* The verdict first: it is what the person scanning came for */}
              <div
                className={
                  id.active
                    ? "flex items-center gap-3 border-b border-[#15803d]/15 bg-[#f0fdf4] px-6 py-4"
                    : "flex items-center gap-3 border-b border-[#b45309]/15 bg-[#fffbeb] px-6 py-4"
                }
              >
                <span
                  aria-hidden
                  className={
                    id.active
                      ? "flex size-8 shrink-0 items-center justify-center rounded-full bg-[#16a34a] text-white"
                      : "flex size-8 shrink-0 items-center justify-center rounded-full bg-[#d97706] text-white"
                  }
                >
                  <svg viewBox="0 0 16 16" className="size-4" fill="none">
                    {id.active ? (
                      <path
                        d="M3.5 8.4l2.9 2.9 6.1-6.6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <path
                        d="M8 4v5M8 11.6v.4"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                </span>
                <div className="min-w-0">
                  <p
                    className={
                      id.active
                        ? "text-[15px] font-medium text-[#14532d]"
                        : "text-[15px] font-medium text-[#78350f]"
                    }
                  >
                    {id.active
                      ? "Verified Studio1 team member"
                      : "No longer with Studio1"}
                  </p>
                  <p
                    className={
                      id.active
                        ? "text-[13px] text-[#14532d]/70"
                        : "text-[13px] text-[#78350f]/75"
                    }
                  >
                    {id.active
                      ? "This ID card is genuine and currently valid."
                      : "This ID card was issued by Studio1 and is no longer valid."}
                  </p>
                </div>
              </div>

              <div className="p-6">
                <div className="flex items-center gap-4">
                  {id.portrait ? (
                    <div
                      className="relative size-[76px] shrink-0 overflow-hidden rounded-[10px] ring-1 ring-inset ring-[#141414]/[0.08]"
                      style={{
                        background:
                          "linear-gradient(180deg, #e6e3de 0%, #d8d4ce 100%)",
                      }}
                    >
                      <Image
                        src={id.portrait}
                        alt=""
                        fill
                        sizes="76px"
                        className="object-cover object-top"
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <h1 className="text-[24px] font-medium leading-tight tracking-[-0.02em] text-[#141414]">
                      {id.name}
                    </h1>
                    <p className="mt-1 text-[15px] text-[#141414]/60">
                      {id.designation || id.kind}
                    </p>
                  </div>
                </div>

                <dl className="mt-6 divide-y divide-[#141414]/[0.07] border-t border-[#141414]/[0.07]">
                  {rows.map((row) => (
                    <div
                      key={row.label}
                      className="flex items-baseline justify-between gap-4 py-3 text-[14px]"
                    >
                      <dt className="shrink-0 text-[#141414]/50">
                        {row.label}
                      </dt>
                      <dd
                        className={
                          row.mono
                            ? "min-w-0 break-words text-right font-mono text-[13.5px] font-medium tracking-[0.04em] text-[#141414]"
                            : "min-w-0 break-words text-right font-medium text-[#141414]"
                        }
                      >
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </>
          ) : (
            <div className="p-7">
              <div
                aria-hidden
                className="mb-5 h-[3px] w-10 rounded-full bg-[#f97316]"
              />
              <h1 className="text-[22px] font-medium leading-tight tracking-[-0.01em] text-[#141414]">
                {result.ok
                  ? "We couldn't verify this ID"
                  : "We couldn't check this ID right now"}
              </h1>
              <p className="mt-2.5 text-[15px] leading-relaxed text-[#141414]/70">
                {result.ok
                  ? "No Studio1 ID card matches this code. If someone showed you this card as proof they work with us, write to "
                  : "Something went wrong on our side. Scan the card again in a minute, or write to "}
                <a
                  href="mailto:contact@studio1hq.com"
                  className="underline decoration-[#f97316] underline-offset-4"
                >
                  contact@studio1hq.com
                </a>
                {result.ok ? " and we'll confirm." : "."}
              </p>
            </div>
          )}
        </div>

        <p className="mt-5 text-[12.5px] leading-relaxed text-[#141414]/45">
          Checked against Studio1&apos;s records on {now}. To confirm anything
          else about this person&apos;s work with us, write to{" "}
          <a
            href="mailto:contact@studio1hq.com"
            className="underline underline-offset-2"
          >
            contact@studio1hq.com
          </a>
          .
        </p>
      </div>
    </main>
  );
}
