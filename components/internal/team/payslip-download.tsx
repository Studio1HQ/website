"use client";

import { useState } from "react";
import { DownloadSimple } from "@/components/internal/icons";
import { Select } from "@/components/internal/select";
import { buttonClass } from "@/components/internal/ui";
import { monthLabel } from "@/lib/internal/team/shared";
import { cn } from "@/lib/utils";

/**
 * Pick a range of months and download their payslips as one PDF, a page
 * each. `months` are the ones to offer, newest first; `email` is "all" for
 * everyone's (founders), or left out for your own.
 */
export function PayslipRangeDownload({
  months,
  email,
  className,
}: {
  months: string[];
  email?: string;
  className?: string;
}) {
  const [from, setFrom] = useState(months[Math.min(months.length - 1, 2)] ?? "");
  const [to, setTo] = useState(months[0] ?? "");
  if (months.length === 0) return null;
  const options = months.map((value) => ({ value, label: monthLabel(value, true) }));
  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  const href = `/money/payroll/bundle?from=${start}&to=${end}${email ? `&email=${encodeURIComponent(email)}` : ""}`;
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      <Select value={from} onChange={setFrom} aria-label="From month" size="xs" className="w-auto" options={options} />
      <span className="text-[12px] text-[var(--i-muted)]">to</span>
      <Select value={to} onChange={setTo} aria-label="To month" size="xs" className="w-auto" options={options} />
      <a href={href} className={buttonClass("secondary", "sm")} title="One PDF, a page per payslip">
        <DownloadSimple size={13} /> Download
      </a>
    </div>
  );
}
