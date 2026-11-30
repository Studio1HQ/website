"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { NotePencil, Plus, X } from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import {
  Card,
  CardTitle,
  buttonClass,
  inputClass,
} from "@/components/internal/ui";
import { saveSettings as saveSettingsAction } from "@/app/internal/(dashboard)/inbound/actions";
import { CAP_LIMITS, type AgentSettings } from "@/lib/internal/inbound/schema";
import { providerLabel, usdLabel } from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

const saveSettings = guarded(saveSettingsAction);

/** The limits validateSetting (lib/internal/inbound/rules.ts) enforces. */
export const MAX_RULES = 30;
export const MAX_RULE_LENGTH = 300;

const clean = (rules: string[]) =>
  rules.map((rule) => rule.replace(/\s+/g, " ").trim()).filter(Boolean);

/** What the agent spent this month, for the Limits group (founders only, like the page). */
export type SettingsSpend = {
  monthUsd: number | null;
  searchCalls: { provider: string; calls: number }[];
  /** More usage than was read: the numbers are floors. */
  partial: boolean;
};

/** A limit as typed: a number, or null for an empty field; NaN for anything else. */
function typed(text: string): number | null {
  const trimmed = text.trim();
  return trimmed ? Number(trimmed) : null;
}

const asText = (value: number | null) => (value === null ? "" : String(value));

/** One number field of the Limits group, with a $ in front for dollars. */
function LimitField({
  label,
  hint,
  value,
  onChange,
  dollars = false,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (next: string) => void;
  dollars?: boolean;
}) {
  return (
    <label className="block min-w-0 text-[12.5px] text-[var(--i-muted)]">
      {label}
      <span className="relative mt-1 block">
        {dollars ? (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[13px] text-[var(--i-faint)]"
          >
            $
          </span>
        ) : null}
        <input
          type="number"
          inputMode={dollars ? "decimal" : "numeric"}
          min={dollars ? CAP_LIMITS.usdMin : CAP_LIMITS.runsMin}
          max={dollars ? CAP_LIMITS.usdMax : CAP_LIMITS.runsMax}
          step={dollars ? 0.01 : 1}
          required={!dollars}
          value={value}
          placeholder={dollars ? "No limit" : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            inputClass(),
            "tabular-nums max-lg:scroll-mb-28",
            dollars && "pl-6",
          )}
        />
      </span>
      <span className="mt-1 block text-[11.5px] leading-snug text-[var(--i-faint)]">
        {hint}
      </span>
    </label>
  );
}

/** A rule being edited: `key` keeps each field (and its focus) in place as rules are added and removed. */
type Draft = { key: number; text: string };

/** A small "Changed" mark for a section with unsaved edits. */
function Changed({ show }: { show: boolean }) {
  return show ? (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-normal text-[var(--i-muted)]">
      <span
        aria-hidden
        className="size-1.5 rounded-full bg-[var(--i-accent)]"
      />
      Changed
    </span>
  ) : null;
}

/**
 * One switch with its name and what each position means. The line for the
 * position it is in now reads darker.
 */
function Switch({
  checked,
  onChange,
  title,
  on,
  off,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  /** What happens while it is on. */
  on: string;
  /** What happens while it is off. */
  off: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p id={`${id}-title`} className="text-[14px] font-medium">
          {title}
        </p>
        <dl
          id={`${id}-means`}
          className="mt-1 grid grid-cols-[2rem_minmax(0,1fr)] items-baseline gap-x-1 gap-y-0.5 text-[13px] leading-snug"
        >
          {(
            [
              ["On", on, checked],
              ["Off", off, !checked],
            ] as const
          ).map(([word, means, current]) => (
            <div key={word} className="contents">
              <dt
                className={cn(
                  "text-[12px]",
                  current
                    ? "font-medium text-[var(--i-ink)]"
                    : "text-[var(--i-faint)]",
                )}
              >
                {word}
              </dt>
              <dd
                className={
                  current ? "text-[var(--i-ink)]" : "text-[var(--i-muted)]"
                }
              >
                {means}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-means`}
        onClick={() => onChange(!checked)}
        className="mt-0.5 inline-flex h-6 shrink-0 items-center rounded-full"
      >
        <span
          aria-hidden
          className={cn(
            "relative h-5 w-9 rounded-full transition-colors",
            checked ? "bg-[var(--i-accent)]" : "bg-[var(--i-line-strong)]",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-all",
              checked ? "left-[18px]" : "left-0.5",
            )}
          />
        </span>
      </button>
    </div>
  );
}

/**
 * The agent's switches and house rules, in two titled sections with one
 * Save for both. The bar under them says whether anything is unsaved, and
 * each section marks itself when it has changes. The action writes only
 * the settings that differ from what is stored.
 */
export function SettingsForm({
  initial,
  spend,
}: {
  initial: AgentSettings;
  /** Null when it couldn't be read. */
  spend: SettingsSpend | null;
}) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [apply, setApply] = useState(initial.sorter.apply);
  const [booking, setBooking] = useState(initial.auto_start.booking);
  const [mail, setMail] = useState(initial.auto_start.mail);
  const [move, setMove] = useState(initial.auto_start.outreach_move);
  const [runs, setRuns] = useState(
    String(initial.caps.events_per_lead_per_day),
  );
  const [perLead, setPerLead] = useState(asText(initial.caps.usd_per_lead));
  const [perMonth, setPerMonth] = useState(asText(initial.caps.usd_per_month));
  const [rules, setRules] = useState<Draft[]>(() =>
    initial.house_rules.rules.map((text, key) => ({ key, text })),
  );
  const nextKey = useRef(initial.house_rules.rules.length);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  // Where focus goes after a rule is added or removed: a field by its key, or the Add button.
  const fields = useRef(new Map<number, HTMLInputElement>());
  const addButton = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<number | "add" | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    const element =
      target === "add" ? addButton.current : fields.current.get(target);
    element?.focus();
    element?.scrollIntoView({ block: "nearest" });
  }, [rules]);

  const texts = rules.map((rule) => rule.text);
  const switchesChanged =
    apply !== saved.sorter.apply ||
    booking !== saved.auto_start.booking ||
    mail !== saved.auto_start.mail ||
    move !== saved.auto_start.outreach_move;
  const rulesChanged =
    JSON.stringify(clean(texts)) !== JSON.stringify(saved.house_rules.rules);
  const caps = {
    events_per_lead_per_day: typed(runs),
    usd_per_lead: typed(perLead),
    usd_per_month: typed(perMonth),
  };
  const capsChanged =
    caps.events_per_lead_per_day !== saved.caps.events_per_lead_per_day ||
    caps.usd_per_lead !== saved.caps.usd_per_lead ||
    caps.usd_per_month !== saved.caps.usd_per_month;
  const dirty = switchesChanged || rulesChanged || capsChanged;
  const full = rules.length >= MAX_RULES;

  const edit = (key: number, text: string) => {
    setJustSaved(false);
    setRules((current) =>
      current.map((rule) => (rule.key === key ? { ...rule, text } : rule)),
    );
  };
  const add = () => {
    if (full) return;
    const key = nextKey.current++;
    focusNext.current = key;
    setJustSaved(false);
    setRules((current) => [...current, { key, text: "" }]);
  };
  const remove = (key: number) => {
    const at = rules.findIndex((rule) => rule.key === key);
    const after = rules.filter((rule) => rule.key !== key);
    focusNext.current = after.length
      ? after[Math.min(at, after.length - 1)].key
      : "add";
    setJustSaved(false);
    setRules(after);
  };
  const toggle = (set: (next: boolean) => void) => (next: boolean) => {
    setJustSaved(false);
    set(next);
  };
  const type = (set: (next: string) => void) => (next: string) => {
    setJustSaved(false);
    set(next);
  };

  const save = () => {
    setError(null);
    const nextRules = clean(texts);
    startSaving(async () => {
      const result = await saveSettings({
        sorterApply: apply,
        startOnBooking: booking,
        startOnMail: mail,
        moveFromOutreach: move,
        rules: nextRules,
        caps,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSaved({
        sorter: { apply },
        auto_start: { booking, mail, outreach_move: move },
        house_rules: { rules: nextRules },
        caps: {
          events_per_lead_per_day:
            caps.events_per_lead_per_day ?? saved.caps.events_per_lead_per_day,
          usd_per_lead: caps.usd_per_lead,
          usd_per_month: caps.usd_per_month,
        },
      });
      // The fields keep their places; blank ones go, as they weren't saved.
      setRules((current) =>
        current
          .map((rule) => ({ ...rule, text: clean([rule.text])[0] ?? "" }))
          .filter((rule) => rule.text),
      );
      setJustSaved(true);
      toast("success", result.message ?? "Saved");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardTitle action={<Changed show={switchesChanged} />}>
            What the agent does by itself
          </CardTitle>
          <p className="px-5 text-[12.5px] text-[var(--i-muted)]">
            Each switch decides whether a step waits for a person.
          </p>
          <div className="divide-y divide-[var(--i-line)] px-5 pb-1">
            <Switch
              checked={apply}
              onChange={toggle(setApply)}
              title="Create leads from mail the sorter is sure about"
              on="Mail it is sure about goes on the board as a new lead."
              off="It only labels mail. You decide on each one in Review."
            />
            <Switch
              checked={booking}
              onChange={toggle(setBooking)}
              title="Start the agent when a call is booked"
              on="The agent starts researching the lead as soon as a call is booked."
              off="The lead is added, and the agent waits for someone to start it."
            />
            <Switch
              checked={mail}
              onChange={toggle(setMail)}
              title="Start the agent for a lead from mail"
              on="The agent starts researching a lead from mail as soon as it is added."
              off="The lead is added, and the agent waits for someone to start it."
            />
            <Switch
              checked={move}
              onChange={toggle(setMove)}
              title="Move a prospect to Inbound when their own contact books a call"
              on="A booking made with the email of a contact we hold moves that prospect to Inbound and tells the founders."
              off="Nothing moves. The founders get a notice and can move it with one click."
            />
          </div>
        </Card>

        <Card className="flex min-h-0 flex-col">
          <CardTitle
            action={
              <span className="flex items-center gap-3">
                <Changed show={rulesChanged} />
                <span
                  className={cn(
                    "text-[12.5px] tabular-nums",
                    full ? "text-[var(--i-ink-2)]" : "text-[var(--i-muted)]",
                  )}
                >
                  {rules.length} of {MAX_RULES}
                </span>
              </span>
            }
          >
            House rules
          </CardTitle>
          <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            Short rules the agent follows for every lead, one line each, up to{" "}
            {MAX_RULE_LENGTH} characters.
          </p>
          {rules.length ? (
            <ol className="mt-3 space-y-2 overflow-y-auto px-5 py-1 lg:max-h-[max(6rem,calc(100dvh-42rem))]">
              {rules.map((rule, index) => (
                <li key={rule.key} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="w-5 shrink-0 text-right text-[12px] tabular-nums text-[var(--i-faint)]"
                  >
                    {index + 1}
                  </span>
                  <input
                    ref={(element) => {
                      if (element) fields.current.set(rule.key, element);
                      else fields.current.delete(rule.key);
                    }}
                    value={rule.text}
                    maxLength={MAX_RULE_LENGTH}
                    onChange={(event) => edit(rule.key, event.target.value)}
                    placeholder="Write the rule"
                    aria-label={`Rule ${index + 1}`}
                    className={cn(inputClass(), "max-lg:scroll-mb-28")}
                  />
                  <button
                    type="button"
                    onClick={() => remove(rule.key)}
                    aria-label={`Remove rule ${index + 1}`}
                    title="Remove this rule"
                    className={cn(
                      buttonClass("ghost", "sm"),
                      "w-8 px-0 hover:text-rose-700 dark:hover:text-rose-300",
                    )}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <div className="mx-5 mt-3 flex flex-col items-center rounded-xl border border-dashed border-[var(--i-line-strong)] px-6 py-6 text-center">
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg border border-[var(--i-line)] bg-[var(--i-sunken)] text-[var(--i-muted)]">
                <NotePencil size={16} />
              </span>
              <p className="text-[13.5px] font-medium">No house rules yet</p>
              <p className="mt-1 max-w-xs text-[12.5px] leading-relaxed text-[var(--i-muted)]">
                Add one for anything the agent should always do, or never do,
                for a lead.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 px-5 pb-4 pt-3">
            <button
              ref={addButton}
              type="button"
              disabled={full}
              onClick={add}
              className={cn(
                buttonClass("secondary", "sm"),
                "max-lg:scroll-mb-28",
              )}
            >
              <Plus size={14} />
              Add a rule
            </button>
            {full ? (
              <span className="text-[12.5px] text-[var(--i-muted)]">
                That&rsquo;s the most it takes. Remove one to add another.
              </span>
            ) : null}
          </div>
        </Card>
      </div>

      <Card className="flex flex-col">
        <CardTitle action={<Changed show={capsChanged} />}>Limits</CardTitle>
        <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
          The agent won&rsquo;t start a run past one of these, and the lead says
          why. Spend is the known cost at list prices.
        </p>
        <div className="grid gap-x-6 gap-y-4 px-5 pb-4 pt-2 sm:grid-cols-3 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.15fr)]">
          <LimitField
            label="Runs for one lead in a day"
            hint={`${CAP_LIMITS.runsMin} to ${CAP_LIMITS.runsMax}. Company lookups don't count.`}
            value={runs}
            onChange={type(setRuns)}
          />
          <LimitField
            label="Dollars for one lead"
            hint="All time. Empty for no limit."
            value={perLead}
            onChange={type(setPerLead)}
            dollars
          />
          <LimitField
            label="Dollars in a month"
            hint={
              spend?.monthUsd != null
                ? `${spend.partial ? "At least" : "About"} ${usdLabel(spend.monthUsd)} so far. Empty for no limit.`
                : "Empty for no limit."
            }
            value={perMonth}
            onChange={type(setPerMonth)}
            dollars
          />
          <div className="min-w-0 sm:col-span-3 lg:col-span-1 lg:border-l lg:border-[var(--i-line)] lg:pl-6">
            <p className="text-[12.5px] text-[var(--i-muted)]">
              Search calls this month{spend?.partial ? ", at least" : ""}
            </p>
            {!spend ? (
              <p className="mt-1.5 text-[13px] text-[var(--i-muted)]">
                Couldn&rsquo;t load these just now.
              </p>
            ) : spend.searchCalls.length ? (
              <dl className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-[13px]">
                {spend.searchCalls.map((item) => (
                  <div key={item.provider} className="contents">
                    <dt className="truncate text-[var(--i-ink-2)]">
                      {providerLabel(item.provider)}
                    </dt>
                    <dd className="text-right tabular-nums text-[var(--i-ink)]">
                      {item.calls.toLocaleString("en-US")}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-1.5 text-[13px] text-[var(--i-ink-2)]">
                Nothing recorded yet
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Below lg the page scrolls, so the bar stays in sight at the bottom
          (fields keep a scroll margin so focus never lands behind it). */}
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 rounded-2xl border border-[var(--i-line)] bg-[var(--i-panel)] px-5 py-3 shadow-[var(--i-shadow-sm)] max-lg:sticky max-lg:bottom-3 max-lg:z-10 max-lg:shadow-[var(--i-shadow-pop)] dark:border-transparent">
        <p
          aria-live="polite"
          className="mr-auto flex min-w-0 items-center gap-2 text-[13px]"
        >
          {error ? (
            <span role="alert" className="text-rose-700 dark:text-rose-300">
              {error}
            </span>
          ) : dirty ? (
            <>
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-[var(--i-accent)]"
              />
              <span className="text-[var(--i-ink-2)]">Unsaved changes</span>
            </>
          ) : (
            <span className="text-[var(--i-muted)]">
              {justSaved ? "All changes saved" : "No changes yet"}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className={buttonClass("primary")}
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>
    </div>
  );
}
