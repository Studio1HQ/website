"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/internal/select";
import {
  Card,
  buttonClass,
  formatDate,
  inputClass,
} from "@/components/internal/ui";
import { ProgressBar, num } from "@/components/internal/mail/dialog";
import {
  sendFraction,
  useCampaignSend,
} from "@/components/internal/mail/send-loop";
import type { RecipientRow } from "@/lib/internal/mail/data";
import { fillTemplate, renderEmail } from "@/lib/internal/email-templates";
import {
  starterFor,
  type CampaignTotals,
  type MailCampaign,
} from "@/lib/internal/mail/schema";
import { cn } from "@/lib/utils";

const PAGE = 100;

const STATE_LABELS: Record<RecipientRow["state"], string> = {
  pending: "Still to go",
  scheduled: "Scheduled",
  sent: "Sent",
  delivered: "Delivered",
  delayed: "Delayed",
  bounced: "Bounced",
  complained: "Complained",
  failed: "Failed",
  suppressed: "Suppressed",
  canceled: "Canceled",
  unsubscribed: "Unsubscribed after",
  skipped: "Left out",
};

const BAD = new Set(["bounced", "complained", "failed"]);
const QUIET = new Set([
  "skipped",
  "unsubscribed",
  "suppressed",
  "canceled",
  "pending",
]);

function StateBadge({ state }: { state: RecipientRow["state"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset",
        BAD.has(state)
          ? "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-200 dark:ring-rose-500/25"
          : state === "delivered"
            ? "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-200 dark:ring-emerald-500/25"
            : QUIET.has(state)
              ? "bg-[var(--i-sunken)] text-[var(--i-muted)] ring-[var(--i-line)]"
              : "bg-[var(--i-sunken)] text-[var(--i-ink-2)] ring-[var(--i-line)]",
      )}
    >
      {STATE_LABELS[state]}
    </span>
  );
}

function ContinueSending({ id, remaining }: { id: string; remaining: number }) {
  const { state, run } = useCampaignSend(id);
  const started =
    state.running ||
    state.done ||
    state.remaining !== null ||
    Boolean(state.error);
  return (
    <div className="mt-3 space-y-2">
      {started ? (
        <ProgressBar value={sendFraction(state)} label="Emails sent" />
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {state.done ? null : (
          <button
            type="button"
            disabled={state.running}
            className={buttonClass("accent")}
            onClick={() => run()}
          >
            {state.running ? "Sending…" : "Continue sending"}
          </button>
        )}
        <p className="text-[12.5px] text-[var(--i-muted)]">
          {state.running
            ? `${num(state.sent)} sent${state.remaining !== null ? ` of ${num(state.sent + state.remaining)}` : ""}. Keep this page open.`
            : state.done
              ? `Done. ${num(state.sent)} sent.`
              : `Sending stopped partway with ${num(remaining)} still to go. Nobody gets it twice.`}
        </p>
      </div>
      {state.error ? (
        <p
          role="alert"
          className="text-[12.5px] text-rose-700 dark:text-rose-300"
        >
          {state.error}
        </p>
      ) : null}
    </div>
  );
}

export function CampaignResults({
  campaign,
  totals,
  rows,
  canSend,
  sender,
}: {
  campaign: MailCampaign;
  totals: CampaignTotals;
  rows: RecipientRow[];
  canSend: boolean;
  sender: string;
}) {
  const [q, setQ] = useState("");
  const [state, setState] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [showPreview, setShowPreview] = useState(false);

  const counts = useMemo(() => {
    const found = new Map<string, number>();
    for (const row of rows)
      found.set(row.state, (found.get(row.state) ?? 0) + 1);
    return found;
  }, [rows]);
  const term = q.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      rows.filter(
        (row) =>
          (!state || row.state === state) &&
          (!term ||
            row.email.toLowerCase().includes(term) ||
            (row.name ?? "").toLowerCase().includes(term)),
      ),
    [rows, state, term],
  );

  const starter = starterFor(campaign.starter);
  const preview = useMemo(
    () =>
      showPreview
        ? renderEmail({
            body: fillTemplate(campaign.body, {
              first_name: "Priya",
              program: campaign.name,
              sender,
            }),
            reason: campaign.reason.trim() || starter.reason,
            unsubscribeUrl: "#",
            banner: starter.banner,
            section: starter.section,
            assetBase: "",
          }).html
        : "",
    [
      showPreview,
      campaign,
      sender,
      starter.banner,
      starter.section,
      starter.reason,
    ],
  );

  const summary: [string, number][] = [
    ["People", totals.listed],
    ["Sent", totals.sent],
    ["Delivered", totals.delivered],
    ["Bounced", totals.bounced],
    ["Complained", totals.complained],
    ["Left out", totals.skipped],
    ["Still to go", totals.remaining],
  ];

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-[13.5px] text-[var(--i-ink-2)]">
          {summary.map(([label, value], index) => (
            <span key={label}>
              {index ? (
                <span className="mx-1.5 text-[var(--i-faint)]">·</span>
              ) : null}
              <span className="font-medium tabular-nums text-[var(--i-ink)]">
                {num(value)}
              </span>{" "}
              {label.toLowerCase()}
            </span>
          ))}
        </p>
        {campaign.status === "sending" && canSend ? (
          <ContinueSending id={campaign.id} remaining={totals.remaining} />
        ) : null}
      </Card>

      <Card className="p-4">
        <p className="text-[12px] text-[var(--i-muted)]">Subject</p>
        <p className="mt-0.5 text-[14px] font-medium">{campaign.subject}</p>
        <button
          type="button"
          className="mt-2 text-[12.5px] text-[var(--i-muted)] underline underline-offset-2 hover:text-[var(--i-ink)]"
          onClick={() => setShowPreview((on) => !on)}
          aria-expanded={showPreview}
        >
          {showPreview ? "Hide the email" : "Show the email"}
        </button>
        {showPreview ? (
          <iframe
            title="Email preview"
            srcDoc={preview}
            sandbox=""
            className="mt-3 h-[560px] w-full rounded-xl border border-[var(--i-line)] bg-[#f4efe7]"
          />
        ) : null}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setShown(PAGE);
          }}
          placeholder="Search name or email"
          aria-label="Search name or email"
          className={cn(
            inputClass("sm"),
            "h-9 w-full rounded-full px-4 sm:w-64",
          )}
        />
        <Select
          size="sm"
          aria-label="Filter by state"
          className="w-52"
          value={state}
          onChange={(next) => {
            setState(next);
            setShown(PAGE);
          }}
          options={[
            { value: "", label: `All (${num(rows.length)})` },
            ...[...counts.entries()].map(([key, count]) => ({
              value: key,
              label: `${STATE_LABELS[key as RecipientRow["state"]] ?? key} (${num(count)})`,
            })),
          ]}
        />
      </div>

      <Card className="overflow-hidden p-0">
        {filtered.length === 0 ? (
          <p className="px-5 py-10 text-center text-[13px] text-[var(--i-muted)]">
            {rows.length === 0
              ? "Nobody is on this campaign's list."
              : "Nobody matches."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--i-line)] text-[12px] text-[var(--i-muted)] [&>th]:px-4 [&>th]:py-2.5 [&>th]:font-normal first:[&>th]:pl-5 last:[&>th]:pr-5">
                  <th>Person</th>
                  <th>State</th>
                  <th>Detail</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody className="[&>tr]:border-b [&>tr]:border-[var(--i-line)] last:[&>tr]:border-0 [&>tr>td]:px-4 [&>tr>td]:py-2.5 first:[&>tr>td]:pl-5 last:[&>tr>td]:pr-5">
                {filtered.slice(0, shown).map((row) => (
                  <tr
                    key={`${row.id}-${row.email}`}
                    className="align-middle hover:bg-[var(--i-hover)]"
                  >
                    <td className="max-w-[18rem]">
                      <span className="block truncate font-medium">
                        {row.name || row.email}
                      </span>
                      {row.name ? (
                        <span className="block truncate text-[12px] text-[var(--i-muted)]">
                          {row.email}
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <StateBadge state={row.state} />
                    </td>
                    <td className="max-w-[20rem] truncate text-[var(--i-muted)]">
                      {row.detail ?? ""}
                    </td>
                    <td className="whitespace-nowrap text-[var(--i-muted)]">
                      {row.at ? formatDate(row.at) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {filtered.length > shown ? (
          <div className="flex items-center justify-between gap-3 border-t border-[var(--i-line)] px-5 py-2.5 text-[12.5px] text-[var(--i-muted)]">
            <span>
              Showing {num(shown)} of {num(filtered.length)}
            </span>
            <button
              type="button"
              className={buttonClass("secondary", "sm")}
              onClick={() => setShown((count) => count + PAGE)}
            >
              Show more
            </button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
