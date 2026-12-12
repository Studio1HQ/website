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
 * everyone's (founders), or left out for your own. With `people` (founders),
 * a picker by employee ID and name narrows it to one person.
 */
export function PayslipRangeDownload({
  months,
  email,
  people,
  className,
}: {
  months: string[];
  email?: string;
  /** Who to offer in the picker: "S1-004 · Priya Sharma". */
  people?: { email: string; label: string }[];
  className?: string;
}) {
  const [who, setWho] = useState("all");
  const [from, setFrom] = useState(months[Math.min(months.length - 1, 2)] ?? "");
  const [to, setTo] = useState(months[0] ?? "");
  if (months.length === 0) return null;
  const options = months.map((value) => ({ value, label: monthLabel(value, true) }));
  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  const target = people ? who : email;
  const href = `/money/payroll/bundle?from=${start}&to=${end}${target ? `&email=${encodeURIComponent(target)}` : ""}`;
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {people ? (
        <Select
          value={who}
          onChange={setWho}
          aria-label="Whose payslips"
          size="xs"
          className="w-auto max-w-[15rem]"
          options={[{ value: "all", label: "Everyone" }, ...people.map((person) => ({ value: person.email, label: person.label }))]}
        />
      ) : null}
      <Select value={from} onChange={setFrom} aria-label="From month" size="xs" className="w-auto" options={options} />
      <span className="text-[12px] text-[var(--i-muted)]">to</span>
      <Select value={to} onChange={setTo} aria-label="To month" size="xs" className="w-auto" options={options} />
      <a href={href} className={buttonClass("secondary", "sm")} title="One PDF, a page per payslip">
        <DownloadSimple size={13} /> Download
      </a>
    </div>
  );
}
