"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  NotePencil,
  Plus,
  X,
} from "@/components/internal/icons";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import {
  Card,
  CardTitle,
  buttonClass,
  inputClass,
  textareaClass,
} from "@/components/internal/ui";
import {
  saveProspectSettings as saveProspectSettingsAction,
  saveSearchSettings as saveSearchSettingsAction,
  saveSettings as saveSettingsAction,
} from "@/app/internal/(dashboard)/inbound/actions";
import {
  CAP_LIMITS,
  FIT_PROFILE_MAX,
  SEARCH_CAP_MAX,
  SEARCH_PROVIDERS,
  SEARCH_TOOLS,
  SEARCH_TOOL_PROVIDERS,
  WATCH_LIMITS,
  type AgentSettings,
  type SearchProvider,
  type SearchSetting,
  type SearchTool,
} from "@/lib/internal/inbound/schema";
import { providerLabel, usdLabel } from "@/lib/internal/inbound/wording";
import { cn } from "@/lib/utils";

const saveSettings = guarded(saveSettingsAction);
const saveProspectSettings = guarded(saveProspectSettingsAction);
const saveSearchSettings = guarded(saveSearchSettingsAction);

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
 * The bar under a settings form: whether anything is unsaved (or what went
 * wrong) and the one Save button. Below lg the page scrolls, so the bar
 * stays in sight at the bottom (fields keep a scroll margin so focus never
 * lands behind it).
 */
function SaveBar({
  error,
  dirty,
  justSaved,
  saving,
  onSave,
}: {
  error: string | null;
  dirty: boolean;
  justSaved: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  return (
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
        onClick={onSave}
        disabled={!dirty || saving}
        className={buttonClass("primary")}
      >
        {saving ? "Saving…" : "Save changes"}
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
        ...saved,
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

      <SaveBar
        error={error}
        dirty={dirty}
        justSaved={justSaved}
        saving={saving}
        onSave={save}
      />
    </div>
  );
}

/* ------------------------------------------------- prospects and search */

/** A whole-number field with its range under it; empty reads as `empty` (a placeholder). */
function NumberField({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  empty,
  required = false,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (next: string) => void;
  min: number;
  max: number;
  /** What an empty field means, shown in it. */
  empty?: string;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0 text-[12.5px] text-[var(--i-muted)]">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        required={required}
        value={value}
        placeholder={empty}
        onChange={(event) => onChange(event.target.value)}
        className={cn(inputClass(), "mt-1 tabular-nums max-lg:scroll-mb-28")}
      />
      {hint ? (
        <span className="mt-1 block text-[11.5px] leading-snug text-[var(--i-faint)]">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

/** A number as typed: the number, or the text when it isn't one (the server refuses it in words). */
function typedWhole(text: string): number | string {
  const trimmed = text.trim();
  const value = Number(trimmed);
  return trimmed && Number.isFinite(value) ? value : trimmed;
}

/**
 * The watch rules and the founders' words for a good fit, with one Save.
 * `watched` is how many companies are on the watch list now; null when it
 * can't be counted (the GTM migration not run included).
 */
export function ProspectSettingsForm({
  initial,
  watched,
}: {
  initial: Pick<AgentSettings, "watch" | "fit_profile">;
  watched: number | null;
}) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [enabled, setEnabled] = useState(initial.watch.enabled);
  const [perDay, setPerDay] = useState(String(initial.watch.per_day));
  const [everyDays, setEveryDays] = useState(String(initial.watch.every_days));
  const [fitText, setFitText] = useState(initial.fit_profile.text);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  const watch = {
    enabled,
    per_day: typedWhole(perDay),
    every_days: typedWhole(everyDays),
  };
  const watchChanged =
    watch.enabled !== saved.watch.enabled ||
    watch.per_day !== saved.watch.per_day ||
    watch.every_days !== saved.watch.every_days;
  // The server keeps it as one paragraph, so compare it that way.
  const oneParagraph = (text: string) => text.replace(/\s+/g, " ").trim();
  const fitChanged = oneParagraph(fitText) !== saved.fit_profile.text;
  const dirty = watchChanged || fitChanged;
  const edit =
    <T,>(set: (next: T) => void) =>
    (next: T) => {
      setJustSaved(false);
      set(next);
    };

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await saveProspectSettings({ watch, fitText });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSaved({
        watch: {
          enabled,
          per_day: Number(watch.per_day),
          every_days: Number(watch.every_days),
        },
        fit_profile: { text: oneParagraph(fitText) },
      });
      setFitText(oneParagraph(fitText));
      setJustSaved(true);
      toast("success", result.message ?? "Saved");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardTitle action={<Changed show={watchChanged} />}>
            Watch for signals
          </CardTitle>
          <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            People put a prospect on the watch list from its Outreach page. Each
            day new DevRel roles on the jobs board become signals, and strong
            signals reach the bell.
          </p>
          <div className="px-5">
            <Switch
              checked={enabled}
              onChange={edit(setEnabled)}
              title="Ask the agent to check watched companies every day"
              on="Each day the agent looks a few watched companies up again for funding, launches and GitHub stars."
              off="Nothing is checked by itself. People can still ask for a check from a company's page."
            />
          </div>
          <div className="grid gap-x-6 gap-y-4 px-5 pb-4 pt-2 sm:grid-cols-2">
            <NumberField
              label="Companies checked in a day"
              hint={`${WATCH_LIMITS.perDayMin} to ${WATCH_LIMITS.perDayMax}. The ones checked longest ago go first.`}
              value={perDay}
              onChange={edit(setPerDay)}
              min={WATCH_LIMITS.perDayMin}
              max={WATCH_LIMITS.perDayMax}
              required
            />
            <NumberField
              label="Days between checks of one company"
              hint={`${WATCH_LIMITS.everyDaysMin} to ${WATCH_LIMITS.everyDaysMax}.`}
              value={everyDays}
              onChange={edit(setEveryDays)}
              min={WATCH_LIMITS.everyDaysMin}
              max={WATCH_LIMITS.everyDaysMax}
              required
            />
          </div>
          <p className="mt-auto border-t border-[var(--i-line)] px-5 py-3 text-[13px] text-[var(--i-ink-2)]">
            {watched === null
              ? "Couldn't count the watch list. If this is new, run supabase/migrations/20261201100000_agent_gtm.sql first."
              : `${watched} of ${WATCH_LIMITS.watchedMax} companies are watched now.`}
          </p>
        </Card>

        <Card className="flex flex-col">
          <CardTitle
            action={
              <span className="flex items-center gap-3">
                <Changed show={fitChanged} />
                <span
                  className={cn(
                    "text-[12.5px] tabular-nums",
                    fitText.length > FIT_PROFILE_MAX
                      ? "text-rose-700 dark:text-rose-300"
                      : "text-[var(--i-muted)]",
                  )}
                >
                  {fitText.length} of {FIT_PROFILE_MAX}
                </span>
              </span>
            }
          >
            What a good fit looks like
          </CardTitle>
          <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            In your own words, one paragraph. The agent reads it when it makes a
            prospect kit. It doesn&rsquo;t change the fit label, which follows a
            fixed rule.
          </p>
          <div className="px-5 pb-4 pt-3">
            <textarea
              value={fitText}
              onChange={(event) => edit(setFitText)(event.target.value)}
              rows={7}
              maxLength={FIT_PROFILE_MAX}
              aria-label="What a good fit looks like"
              placeholder="DevTools companies with a fresh seed or Series A, an open source project people use, and no DevRel or content team yet."
              className={cn(textareaClass, "max-lg:scroll-mb-28")}
            />
          </div>
        </Card>
      </div>

      <SaveBar
        error={error}
        dirty={dirty}
        justSaved={justSaved}
        saving={saving}
        onSave={save}
      />
    </div>
  );
}

const TOOL_WORDS: Record<SearchTool, { name: string; what: string }> = {
  web_search: { name: "Web search", what: "Finding pages about a company" },
  read_page: { name: "Reading a page", what: "Getting a page's text" },
  extract_fields: {
    name: "Pulling facts from a page",
    what: "Funding, team size and the like",
  },
};

/** A tool's order as the form holds it: `custom` false leaves the server's file to decide. */
type ToolOrder = { custom: boolean; list: SearchProvider[] };

function startingOrders(search: SearchSetting): Record<SearchTool, ToolOrder> {
  const orders = {} as Record<SearchTool, ToolOrder>;
  for (const tool of SEARCH_TOOLS) {
    const set = search.order?.[tool] ?? [];
    const rest = SEARCH_TOOL_PROVIDERS[tool].filter(
      (provider) => !set.includes(provider),
    );
    orders[tool] = { custom: set.length > 0, list: [...set, ...rest] };
  }
  return orders;
}

/** The setting the form says, the way the server cleans it (so "changed" means changed). */
function searchValue(
  orders: Record<SearchTool, ToolOrder>,
  caps: Record<SearchProvider, string>,
  off: readonly SearchProvider[],
) {
  const value: {
    order?: Partial<Record<SearchTool, SearchProvider[]>>;
    monthly_caps?: Partial<Record<SearchProvider, number | string>>;
    off?: SearchProvider[];
  } = {};
  const order: Partial<Record<SearchTool, SearchProvider[]>> = {};
  for (const tool of SEARCH_TOOLS)
    if (orders[tool].custom) order[tool] = orders[tool].list;
  if (Object.keys(order).length) value.order = order;
  const monthly: Partial<Record<SearchProvider, number | string>> = {};
  for (const provider of SEARCH_PROVIDERS)
    if (caps[provider].trim()) monthly[provider] = typedWhole(caps[provider]);
  if (Object.keys(monthly).length) value.monthly_caps = monthly;
  const sortedOff = SEARCH_PROVIDERS.filter((provider) =>
    off.includes(provider),
  );
  if (sortedOff.length) value.off = sortedOff;
  return value;
}

/**
 * What the founders may change about the search router without touching
 * the server: each tool's order, a monthly limit per provider and a switch
 * per provider. Every part can be left to the server's file. Keys,
 * addresses and zones are never on this page.
 */
export function SearchSettingsForm({
  initial,
  spend,
}: {
  initial: SearchSetting;
  spend: SettingsSpend | null;
}) {
  const toast = useToast();
  const [saved, setSaved] = useState(() =>
    JSON.stringify(
      searchValue(
        startingOrders(initial),
        Object.fromEntries(
          SEARCH_PROVIDERS.map((provider) => [
            provider,
            initial.monthly_caps?.[provider] === undefined
              ? ""
              : String(initial.monthly_caps[provider]),
          ]),
        ) as Record<SearchProvider, string>,
        initial.off ?? [],
      ),
    ),
  );
  const [orders, setOrders] = useState(() => startingOrders(initial));
  const [caps, setCaps] = useState(
    () =>
      Object.fromEntries(
        SEARCH_PROVIDERS.map((provider) => [
          provider,
          initial.monthly_caps?.[provider] === undefined
            ? ""
            : String(initial.monthly_caps[provider]),
        ]),
      ) as Record<SearchProvider, string>,
  );
  const [off, setOff] = useState<SearchProvider[]>(initial.off ?? []);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  const value = searchValue(orders, caps, off);
  const dirty = JSON.stringify(value) !== saved;
  const calls = new Map(
    (spend?.searchCalls ?? []).map((item) => [item.provider, item.calls]),
  );

  const touch = () => setJustSaved(false);
  const setCustom = (tool: SearchTool, custom: boolean) => {
    touch();
    setOrders((current) => ({
      ...current,
      [tool]: { ...current[tool], custom },
    }));
  };
  const move = (tool: SearchTool, index: number, by: -1 | 1) => {
    touch();
    setOrders((current) => {
      const list = [...current[tool].list];
      const to = index + by;
      if (to < 0 || to >= list.length) return current;
      [list[index], list[to]] = [list[to], list[index]];
      return { ...current, [tool]: { custom: true, list } };
    });
  };

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await saveSearchSettings(value);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSaved(JSON.stringify(value));
      setJustSaved(true);
      toast("success", result.message ?? "Saved");
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col">
        <CardTitle action={<Changed show={dirty} />}>
          Search providers
        </CardTitle>
        <p className="px-5 text-[12.5px] leading-relaxed text-[var(--i-muted)]">
          Keys, addresses and zones stay in the server&rsquo;s own file and
          never come to this page. Here you can only change the order the agent
          tries providers in, set a monthly limit and switch a provider off.
          Anything you leave alone, the server&rsquo;s file decides.
        </p>
        <div className="grid gap-x-8 gap-y-5 px-5 pb-5 pt-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <section aria-label="The order for each tool" className="min-w-0">
            <h3 className="text-[13px] font-medium">Order for each tool</h3>
            <ul className="mt-2 grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              {SEARCH_TOOLS.map((tool) => {
                const { custom, list } = orders[tool];
                return (
                  <li
                    key={tool}
                    className="min-w-0 rounded-xl border border-[var(--i-line)] p-3"
                  >
                    <p className="text-[13px] font-medium">
                      {TOOL_WORDS[tool].name}
                    </p>
                    <p className="text-[12px] text-[var(--i-muted)]">
                      {TOOL_WORDS[tool].what}
                    </p>
                    <label className="mt-2 flex items-center gap-2 text-[12.5px] text-[var(--i-ink-2)]">
                      <input
                        type="checkbox"
                        checked={!custom}
                        onChange={(event) =>
                          setCustom(tool, !event.target.checked)
                        }
                        className="size-4 accent-[var(--i-accent)]"
                      />
                      Leave it to the server&rsquo;s file
                    </label>
                    <ol
                      className={cn("mt-2 space-y-1", !custom && "opacity-50")}
                      aria-label={`${TOOL_WORDS[tool].name}, first to last`}
                    >
                      {list.map((provider, index) => (
                        <li
                          key={provider}
                          className="flex items-center gap-1.5 rounded-lg bg-[var(--i-sunken)] px-2 py-1 text-[12.5px]"
                        >
                          <span className="w-4 text-right tabular-nums text-[var(--i-faint)]">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {providerLabel(provider)}
                          </span>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => move(tool, index, -1)}
                            aria-label={`Move ${providerLabel(provider)} up for ${TOOL_WORDS[tool].name.toLowerCase()}`}
                            className={cn(
                              buttonClass("ghost", "sm"),
                              "h-6 w-6 px-0",
                            )}
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={index === list.length - 1}
                            onClick={() => move(tool, index, 1)}
                            aria-label={`Move ${providerLabel(provider)} down for ${TOOL_WORDS[tool].name.toLowerCase()}`}
                            className={cn(
                              buttonClass("ghost", "sm"),
                              "h-6 w-6 px-0",
                            )}
                          >
                            <ArrowDown size={12} />
                          </button>
                        </li>
                      ))}
                    </ol>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11.5px] leading-snug text-[var(--i-faint)]">
              Only providers the server already uses for a tool are put in
              order; moving one never adds it.
            </p>
          </section>

          <section aria-label="Each provider" className="min-w-0">
            <h3 className="text-[13px] font-medium">Each provider</h3>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_7.5rem_auto] items-center gap-x-3 gap-y-2 text-[12.5px]">
              <span className="text-[12px] text-[var(--i-muted)]">
                Provider
              </span>
              <span className="text-[12px] text-[var(--i-muted)]">
                Monthly limit
              </span>
              <span className="text-[12px] text-[var(--i-muted)]">In use</span>
              {SEARCH_PROVIDERS.map((provider) => {
                const using = !off.includes(provider);
                const used = calls.get(provider);
                return (
                  <div key={provider} className="contents">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {providerLabel(provider)}
                      </span>
                      <span className="block text-[12px] text-[var(--i-muted)]">
                        {used === undefined
                          ? "No calls this month"
                          : `${used.toLocaleString("en-US")} calls this month`}
                      </span>
                    </span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={SEARCH_CAP_MAX}
                      step={1}
                      value={caps[provider]}
                      placeholder="Server's"
                      aria-label={`Monthly limit for ${providerLabel(provider)}`}
                      onChange={(event) => {
                        touch();
                        const next = event.target.value;
                        setCaps((current) => ({
                          ...current,
                          [provider]: next,
                        }));
                      }}
                      className={cn(
                        inputClass("sm"),
                        "tabular-nums max-lg:scroll-mb-28",
                      )}
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={using}
                      aria-label={`Use ${providerLabel(provider)}`}
                      onClick={() => {
                        touch();
                        setOff((current) =>
                          using
                            ? [...current, provider]
                            : current.filter((item) => item !== provider),
                        );
                      }}
                      className="inline-flex h-6 shrink-0 items-center rounded-full"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "relative h-5 w-9 rounded-full transition-colors",
                          using
                            ? "bg-[var(--i-accent)]"
                            : "bg-[var(--i-line-strong)]",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-all",
                            using ? "left-[18px]" : "left-0.5",
                          )}
                        />
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11.5px] leading-snug text-[var(--i-faint)]">
              A limit is calls in a month, 0 to{" "}
              {SEARCH_CAP_MAX.toLocaleString("en-US")}; 0 stops the provider.
              Leave it empty for the server&rsquo;s limit. Switched on means the
              server decides: this can switch a provider off, never on.
            </p>
          </section>
        </div>
      </Card>

      <SaveBar
        error={error}
        dirty={dirty}
        justSaved={justSaved}
        saving={saving}
        onSave={save}
      />
    </div>
  );
}
