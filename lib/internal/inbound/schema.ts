/**
 * Inbound: leads that book a call or email Studio1, and the design agent
 * that works on them. Types, constant lists and row mappers. Plain data,
 * safe for client components.
 *
 * Tables: supabase/migrations/20261127100000_agent_inbound.sql. A lead is a
 * row of outreach_orgs whose source is inbound_call or inbound_email; the
 * agent's work is queued as agent_events and its files are agent_files.
 *
 * Money (est_value, currency) is never part of these types: the founders
 * see deal values on Outreach, and nothing here reads them.
 */

export const INBOUND_SOURCES = ["inbound_call", "inbound_email"] as const;
export type InboundSource = (typeof INBOUND_SOURCES)[number];

/** The stages an inbound lead moves through, in order (the Outreach stages). */
export const INBOUND_STAGES = [
  "lead",
  "replied",
  "call_booked",
  "proposal",
  "won",
  "lost",
] as const;
export type InboundStage = (typeof INBOUND_STAGES)[number];

/** What a person (or the webhook, or the sorter) can ask the agent to do. */
export const EVENT_KINDS = [
  "lead_created",
  "call_notes_added",
  "founder_answers",
  "proposal_sent",
  "reply_received",
  "won",
  "lost",
  "ask",
  // Queued by the daily job (app/api/cron/inbound-follow-ups) when a
  // proposal's follow-up date comes with no reply: never a button.
  "follow_up_due",
  // Look the company up again: About, Funding and Why fit are replaced.
  "refresh_profile",
  // Outreach prospects only (see PROSPECT_EVENT_KINDS and eventFitsCompany):
  // a one-pager and a first message, from the company's Outreach page.
  "prospect_kit",
  // A watched prospect looked up for signals: queued by the daily job
  // (app/api/cron/gtm-signals) or "Check for signals now". No full run.
  "signal_check",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** The kinds that are for Outreach prospects; every other kind is for inbound leads. */
export const PROSPECT_EVENT_KINDS = ["prospect_kit", "signal_check"] as const;
export type ProspectEventKind = (typeof PROSPECT_EVENT_KINDS)[number];

/** The kinds that are for inbound leads: every kind but the prospects' own. */
export const LEAD_EVENT_KINDS: readonly EventKind[] = EVENT_KINDS.filter(
  (kind) => !(PROSPECT_EVENT_KINDS as readonly string[]).includes(kind),
);

export const EVENT_STATUSES = [
  "queued",
  "running",
  "done",
  "failed",
  "cancelled",
] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** The keys an event's payload may carry. */
export const PAYLOAD_KEYS = [
  "message",
  "notes",
  "answers",
  "contact_name",
  "contact_role",
  "call_at",
  "reason",
  "source",
  "ask",
  "asker",
  /** proposal_sent: the follow-up date set with it, "YYYY-MM-DD". */
  "follow_up_on",
  /** follow_up_due: the date the follow-up was due, "YYYY-MM-DD". */
  "due_on",
] as const;
export type PayloadKey = (typeof PAYLOAD_KEYS)[number];
export type EventPayload = Partial<Record<PayloadKey, string>>;

export const FILE_KINDS = [
  "brief",
  "deck_pdf",
  "deck_pptx",
  "outline",
  "proposal",
  // A prospect's "what we would do for you" page: one-pager*.pdf.
  "one_pager",
  "other",
] as const;
export type FileKind = (typeof FILE_KINDS)[number];

export const MAIL_STATUSES = ["new", "sorting", "sorted", "failed"] as const;
export type MailStatus = (typeof MAIL_STATUSES)[number];

/**
 * The labels the sorter puts on mail. The column accepts any text, so a new
 * label from the worker shows as it is; these are the ones the pages name.
 */
export const MAIL_LABELS = [
  { value: "lead", label: "Lead" },
  { value: "not_sure", label: "Not sure" },
  { value: "existing_lead", label: "Reply from a lead" },
  { value: "selling_to_us", label: "Selling to us" },
  { value: "job_ask", label: "Job or freelance ask" },
  { value: "partner_ask", label: "Partner or sponsor ask" },
  { value: "noise", label: "Notice or junk" },
  { value: "newsletter", label: "Newsletter" },
  { value: "auto_reply", label: "Auto-reply or bounce" },
  { value: "internal", label: "From Studio1" },
] as const;

/** Who decided a mail's label. */
export const MAIL_DECIDERS = ["rules", "model", "person"] as const;

/** The only headers kept from a received mail (lowercased keys). */
export const KEPT_HEADERS = [
  "auto-submitted",
  "precedence",
  "list-unsubscribe",
  "list-id",
  "return-path",
  "x-autoreply",
  "x-auto-response-suppress",
  "reply-to",
] as const;

/** The board's columns, in order. Lost is hidden unless asked for. */
export const BOARD_COLUMNS = [
  { key: "new", label: "New" },
  { key: "brief_ready", label: "Brief ready" },
  { key: "call_done", label: "Call done" },
  { key: "proposal", label: "Proposal" },
  { key: "won", label: "Won" },
  { key: "lost", label: "Lost" },
] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number]["key"];

/** The settings keys and what each holds. */
export type AgentSettings = {
  /** apply false: the sorter only labels mail and never creates a lead. */
  sorter: { apply: boolean };
  /**
   * booking / mail: start the agent for a lead from a booking / from mail.
   * outreach_move: a booking made with the exact email of one Outreach
   * prospect's contact moves that prospect into Inbound by itself. Off
   * unless a founder turns it on (a booking doesn't prove who typed the
   * email); a missing key reads as off.
   */
  auto_start: { booking: boolean; mail: boolean; outreach_move: boolean };
  house_rules: { rules: string[] };
  /**
   * Limits the worker checks before a run starts. Null dollar caps mean no
   * limit. Spend is known dollars at list prices (agent_usage); a month is
   * the calendar month in IST.
   */
  caps: {
    /** Runs for one lead in one day, 1 to 50. */
    events_per_lead_per_day: number;
    /** Dollars for one lead, all time, 1 to 10,000; null for no limit. */
    usd_per_lead: number | null;
    /** Dollars for all leads in a calendar month; null for no limit. */
    usd_per_month: number | null;
  };
  /**
   * The daily signal check of watched Outreach prospects
   * (app/api/cron/gtm-signals). enabled false: hiring signals and bell
   * notices still come, but nothing is queued for the agent.
   */
  watch: {
    enabled: boolean;
    /** Companies queued for a check in one day, 1 to 25. */
    per_day: number;
    /** Days between two checks of one company, 1 to 30. */
    every_days: number;
  };
  /** The founders' own words for a good-fit company, one paragraph, at most 600 characters. */
  fit_profile: { text: string };
  /**
   * What the founders change about the search router without touching the
   * server: every part optional, {} means the server's file decides.
   */
  search: SearchSetting;
};
export type SettingKey = keyof AgentSettings;
export const SETTING_KEYS: readonly SettingKey[] = [
  "sorter",
  "auto_start",
  "house_rules",
  "caps",
  "watch",
  "fit_profile",
  "search",
];

/** The search router's providers the setting may name. */
export const SEARCH_PROVIDERS = [
  "olostep",
  "brightdata",
  "scrapegraph",
  "github",
] as const;
export type SearchProvider = (typeof SEARCH_PROVIDERS)[number];

/** The router's tools whose providers may be put in another order. */
export const SEARCH_TOOLS = [
  "web_search",
  "read_page",
  "extract_fields",
] as const;
export type SearchTool = (typeof SEARCH_TOOLS)[number];

/**
 * The providers the router's shipped file lists for each tool, in its
 * order (config/router.studio1.example.toml). The site can't read the
 * server's file, so these are the ones the Settings page offers to
 * reorder; the router ignores any it doesn't list itself.
 */
export const SEARCH_TOOL_PROVIDERS: Record<
  SearchTool,
  readonly SearchProvider[]
> = {
  web_search: ["brightdata", "olostep"],
  read_page: ["olostep", "brightdata"],
  extract_fields: ["scrapegraph", "olostep"],
};

export type SearchSetting = {
  /** A tool missing here keeps the server's order. */
  order?: Partial<Record<SearchTool, SearchProvider[]>>;
  /** Calls a month, 0 to 100,000 (0 stops it); a provider missing here keeps the server's cap. */
  monthly_caps?: Partial<Record<SearchProvider, number>>;
  /** Providers switched off. Nothing here can switch one on. */
  off?: SearchProvider[];
};

/** The bounds of the watch setting, the fit text and a monthly search cap. */
export const WATCH_LIMITS = {
  perDayMin: 1,
  perDayMax: 25,
  everyDaysMin: 1,
  everyDaysMax: 30,
  /** Companies on the watch list at once. */
  watchedMax: 100,
} as const;
export const FIT_PROFILE_MAX = 600;
export const SEARCH_CAP_MAX = 100_000;

/** The runs-per-day limit when none is set (the worker uses the same). */
export const DEFAULT_RUNS_PER_DAY = 6;

/** The bounds validateSetting holds the limits to. */
export const CAP_LIMITS = {
  runsMin: 1,
  runsMax: 50,
  usdMin: 1,
  usdMax: 10_000,
} as const;

export const DEFAULT_SETTINGS: AgentSettings = {
  sorter: { apply: false },
  auto_start: { booking: true, mail: false, outreach_move: false },
  house_rules: { rules: [] },
  caps: {
    events_per_lead_per_day: DEFAULT_RUNS_PER_DAY,
    usd_per_lead: null,
    usd_per_month: null,
  },
  watch: { enabled: false, per_day: 5, every_days: 7 },
  fit_profile: { text: "" },
  search: {},
};

/* ------------------------------------------------------------------ rows */

/** A lead: an inbound organisation, with no money fields. */
export type LeadOrg = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  website: string | null;
  domain: string | null;
  stage: string;
  source: string;
  owner: string | null;
  next_step: string;
  interest: string;
  about: string;
  funding: string;
  why_fit: string;
  conflict: string;
  client_id: string | null;
  /** The day to follow up a sent proposal ("YYYY-MM-DD", IST), if one is set. */
  follow_up_on: string | null;
};

/** The columns read for a lead: never est_value, currency or notes. */
export const LEAD_COLUMNS =
  "id,created_at,updated_at,name,website,domain,stage,source,owner,next_step,interest,about,funding,why_fit,conflict,client_id,follow_up_on";

export type LeadContact = {
  id: string;
  org_id: string;
  name: string;
  title: string;
  email: string | null;
  is_primary: boolean;
};

export const CONTACT_COLUMNS = "id,org_id,name,title,email,is_primary";

export type AgentEvent = {
  id: string;
  created_at: string;
  created_by: string | null;
  org_id: string;
  kind: EventKind;
  payload: EventPayload;
  status: EventStatus;
  attempts: number;
  claimed_at: string | null;
  finished_at: string | null;
  error: string;
  report: string;
  done_items: string[];
  waiting_items: string[];
  next_items: string[];
};

export type AgentFile = {
  id: string;
  created_at: string;
  org_id: string;
  event_id: string | null;
  name: string;
  storage_path: string;
  content_type: string;
  bytes: number;
  kind: FileKind;
  /** The editable copy in Google Slides, when the worker uploaded one. */
  open_url: string | null;
  approved_to_send: boolean;
  approved_by: string | null;
  approved_at: string | null;
};

export type InboundMail = {
  id: string;
  received_at: string;
  message_id: string | null;
  from_address: string;
  from_name: string;
  subject: string;
  headers: Record<string, string>;
  /** Null once the worker has sorted the mail. */
  body_text: string | null;
  excerpt: string;
  status: MailStatus;
  label: string;
  decided_by: string;
  reason: string;
  confidence: number | null;
  held: boolean;
  org_id: string | null;
  correction: "" | "lead" | "not_lead";
  resolved_by: string | null;
  resolved_at: string | null;
};

/** How well a company fits what Studio1 sells: the worker's fixed rule (agent_fit). */
export const FIT_LEVELS = ["strong", "good", "weak", "unclear"] as const;
export type FitLevel = (typeof FIT_LEVELS)[number];

/** A company's row of agent_fit, as the pages show it. */
export type CompanyFit = {
  level: FitLevel;
  /** Short plain reasons, most telling first. */
  reasons: string[];
  checked_at: string;
};

/** One card on the board. */
export type LeadCard = {
  org: LeadOrg;
  column: BoardColumn;
  /**
   * The fit the worker's last lookup gave (agent_fit), else the one on the
   * first line of why_fit; null when neither says.
   */
  fit?: CompanyFit | null;
  primaryContact: { name: string; email: string | null } | null;
  /** The newest event, for a status line; null when none. */
  latest: {
    kind: EventKind;
    status: EventStatus;
    created_at: string;
    /** What went wrong, for a failed event; empty otherwise. */
    error: string;
    /** How many things the agent says it is waiting on a person for. */
    waiting: number;
  } | null;
};

export type LeadDetail = {
  org: LeadOrg;
  column: BoardColumn;
  /** The stable thread id the agent keeps this lead's work under. */
  threadId: string;
  contacts: LeadContact[];
  /** Newest first. */
  events: AgentEvent[];
  files: AgentFile[];
};

/* --------------------------------------------------------------- mappers */

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** A real calendar day as "YYYY-MM-DD", or null. */
function dateKeyOrNull(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
    ? value
    : null;
}

/**
 * A dollar cap as stored: a number from 1 to 10,000 with at most two
 * decimals, else null (no limit). Shared by the page and the setting check.
 */
export function usdCap(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < CAP_LIMITS.usdMin || value > CAP_LIMITS.usdMax) return null;
  return Math.abs(Math.round(value * 100) - value * 100) < 1e-6 ? value : null;
}

/** A runs-per-day cap as stored: a whole number from 1 to 50, else null. */
export function runsCap(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= CAP_LIMITS.runsMin &&
    value <= CAP_LIMITS.runsMax
    ? value
    : null;
}

function list(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** A whole number from min to max, else null. */
function wholeIn(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

/** Companies queued for a signal check in one day, as stored: 1 to 25, else null. */
export function watchPerDay(value: unknown) {
  return wholeIn(value, WATCH_LIMITS.perDayMin, WATCH_LIMITS.perDayMax);
}

/** Days between two checks of one company, as stored: 1 to 30, else null. */
export function watchEveryDays(value: unknown) {
  return wholeIn(value, WATCH_LIMITS.everyDaysMin, WATCH_LIMITS.everyDaysMax);
}

/** A monthly search cap as stored: a whole number from 0 to 100,000, else null. */
export function searchCap(value: unknown) {
  return wholeIn(value, 0, SEARCH_CAP_MAX);
}

const isSearchProvider = (value: unknown): value is SearchProvider =>
  (SEARCH_PROVIDERS as readonly unknown[]).includes(value);

/** Known provider names from a list, each once, in the order given; anything else is dropped. */
function providerList(value: unknown): SearchProvider[] {
  if (!Array.isArray(value)) return [];
  const kept: SearchProvider[] = [];
  for (const item of value) {
    const name = typeof item === "string" ? item.trim().toLowerCase() : item;
    if (isSearchProvider(name) && !kept.includes(name)) kept.push(name);
  }
  return kept;
}

/**
 * The search setting, cleaned: unknown tools and providers are dropped, a
 * tool's order keeps each known provider once (an empty order is left out,
 * so the server's stands), a cap is a whole number from 0 to 100,000 (null
 * or missing leaves the server's cap), and `off` keeps known providers
 * once. `strict` (a founder's save) refuses a cap that is there but isn't
 * a whole number in range; otherwise (reading the stored row) it is
 * dropped. Never adds anything the input didn't say.
 */
export function cleanSearchSetting(
  input: unknown,
  strict = false,
): { ok: true; value: SearchSetting } | { ok: false; message: string } {
  const given =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  const value: SearchSetting = {};

  const orderIn =
    given.order &&
    typeof given.order === "object" &&
    !Array.isArray(given.order)
      ? (given.order as Record<string, unknown>)
      : {};
  const order: Partial<Record<SearchTool, SearchProvider[]>> = {};
  for (const tool of SEARCH_TOOLS) {
    const providers = providerList(orderIn[tool]);
    if (providers.length) order[tool] = providers;
  }
  if (Object.keys(order).length) value.order = order;

  const capsIn =
    given.monthly_caps &&
    typeof given.monthly_caps === "object" &&
    !Array.isArray(given.monthly_caps)
      ? (given.monthly_caps as Record<string, unknown>)
      : {};
  const byName = new Map<string, unknown>();
  for (const [name, raw] of Object.entries(capsIn))
    byName.set(name.trim().toLowerCase(), raw);
  const caps: Partial<Record<SearchProvider, number>> = {};
  // In the providers' own order, so two equal settings compare equal.
  for (const provider of SEARCH_PROVIDERS) {
    const raw = byName.get(provider);
    if (raw === null || raw === undefined || raw === "") continue;
    const cap = searchCap(raw);
    if (cap === null) {
      if (strict)
        return {
          ok: false,
          message: `A monthly limit must be a whole number from 0 to ${SEARCH_CAP_MAX.toLocaleString("en-US")}, or empty to leave the server's.`,
        };
      continue;
    }
    caps[provider] = cap;
  }
  if (Object.keys(caps).length) value.monthly_caps = caps;

  const off = providerList(given.off).sort(
    (a, b) => SEARCH_PROVIDERS.indexOf(a) - SEARCH_PROVIDERS.indexOf(b),
  );
  if (off.length) value.off = off;
  return { ok: true, value };
}

function oneOf<T extends string>(
  options: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}

export function toLeadOrg(row: Record<string, unknown>): LeadOrg {
  return {
    id: text(row.id),
    created_at: text(row.created_at),
    updated_at: text(row.updated_at),
    name: text(row.name),
    website: textOrNull(row.website),
    domain: textOrNull(row.domain),
    stage: text(row.stage),
    source: text(row.source),
    owner: textOrNull(row.owner),
    next_step: text(row.next_step),
    interest: text(row.interest),
    about: text(row.about),
    funding: text(row.funding),
    why_fit: text(row.why_fit),
    conflict: text(row.conflict),
    client_id: textOrNull(row.client_id),
    follow_up_on: dateKeyOrNull(row.follow_up_on),
  };
}

export function toLeadContact(row: Record<string, unknown>): LeadContact {
  return {
    id: text(row.id),
    org_id: text(row.org_id),
    name: text(row.name),
    title: text(row.title),
    email: textOrNull(row.email),
    is_primary: row.is_primary === true,
  };
}

export function toAgentEvent(row: Record<string, unknown>): AgentEvent {
  const payload: EventPayload = {};
  if (
    row.payload &&
    typeof row.payload === "object" &&
    !Array.isArray(row.payload)
  ) {
    for (const key of PAYLOAD_KEYS) {
      const value = (row.payload as Record<string, unknown>)[key];
      if (typeof value === "string") payload[key] = value;
    }
  }
  return {
    id: text(row.id),
    created_at: text(row.created_at),
    created_by: textOrNull(row.created_by),
    org_id: text(row.org_id),
    kind: oneOf(EVENT_KINDS, row.kind, "lead_created"),
    payload,
    status: oneOf(EVENT_STATUSES, row.status, "queued"),
    attempts: Number(row.attempts) || 0,
    claimed_at: textOrNull(row.claimed_at),
    finished_at: textOrNull(row.finished_at),
    error: text(row.error),
    report: text(row.report),
    done_items: list(row.done_items),
    waiting_items: list(row.waiting_items),
    next_items: list(row.next_items),
  };
}

/**
 * A link to one Google Slides deck, in the one shape the worker builds
 * (https://docs.google.com/presentation/d/<file id>/edit), and nothing else.
 * docs.google.com also serves forms and published pages anyone can make, so
 * the host alone is not enough. The column is written by the worker, so the
 * page checks it again before making it a link. Null before the column
 * exists, too.
 */
const SLIDES_URL =
  /^https:\/\/docs\.google\.com\/presentation\/d\/[A-Za-z0-9_-]{10,100}\/edit$/;

export function slidesUrl(value: unknown): string | null {
  return typeof value === "string" && SLIDES_URL.test(value) ? value : null;
}

export function toAgentFile(row: Record<string, unknown>): AgentFile {
  return {
    id: text(row.id),
    created_at: text(row.created_at),
    org_id: text(row.org_id),
    event_id: textOrNull(row.event_id),
    name: text(row.name),
    storage_path: text(row.storage_path),
    content_type: text(row.content_type),
    // Postgres sends bigint as a number or text, by size.
    bytes: Number(row.bytes) || 0,
    kind: oneOf(FILE_KINDS, row.kind, "other"),
    open_url: slidesUrl(row.open_url),
    approved_to_send: row.approved_to_send === true,
    approved_by: textOrNull(row.approved_by),
    approved_at: textOrNull(row.approved_at),
  };
}

export function toInboundMail(row: Record<string, unknown>): InboundMail {
  const headers: Record<string, string> = {};
  if (
    row.headers &&
    typeof row.headers === "object" &&
    !Array.isArray(row.headers)
  ) {
    for (const [key, value] of Object.entries(
      row.headers as Record<string, unknown>,
    )) {
      if (typeof value === "string") headers[key] = value;
    }
  }
  const confidence =
    row.confidence === null || row.confidence === undefined
      ? null
      : Number(row.confidence);
  return {
    id: text(row.id),
    received_at: text(row.received_at),
    message_id: textOrNull(row.message_id),
    from_address: text(row.from_address),
    from_name: text(row.from_name),
    subject: text(row.subject),
    headers,
    body_text: textOrNull(row.body_text),
    excerpt: text(row.excerpt),
    status: oneOf(MAIL_STATUSES, row.status, "new"),
    label: text(row.label),
    decided_by: text(row.decided_by),
    reason: text(row.reason),
    confidence:
      confidence !== null && Number.isFinite(confidence) ? confidence : null,
    held: row.held === true,
    org_id: textOrNull(row.org_id),
    correction:
      row.correction === "lead" || row.correction === "not_lead"
        ? row.correction
        : "",
    resolved_by: textOrNull(row.resolved_by),
    resolved_at: textOrNull(row.resolved_at),
  };
}

/** Settings rows (key, value) into one object; missing or odd values keep their defaults. */
export function toAgentSettings(
  rows: readonly Record<string, unknown>[],
): AgentSettings {
  const settings: AgentSettings = structuredClone(DEFAULT_SETTINGS);
  for (const row of rows) {
    const value = row.value;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const given = value as Record<string, unknown>;
    if (row.key === "sorter" && typeof given.apply === "boolean")
      settings.sorter.apply = given.apply;
    if (row.key === "auto_start") {
      if (typeof given.booking === "boolean")
        settings.auto_start.booking = given.booking;
      if (typeof given.mail === "boolean")
        settings.auto_start.mail = given.mail;
      // Only a real true turns it on.
      settings.auto_start.outreach_move = given.outreach_move === true;
    }
    if (row.key === "house_rules")
      settings.house_rules.rules = list(given.rules);
    if (row.key === "caps") {
      settings.caps.events_per_lead_per_day =
        runsCap(given.events_per_lead_per_day) ?? DEFAULT_RUNS_PER_DAY;
      settings.caps.usd_per_lead = usdCap(given.usd_per_lead);
      settings.caps.usd_per_month = usdCap(given.usd_per_month);
    }
    if (row.key === "watch") {
      // Only a real true turns it on; a missing or odd number reads as its default.
      settings.watch.enabled = given.enabled === true;
      settings.watch.per_day =
        watchPerDay(given.per_day) ?? DEFAULT_SETTINGS.watch.per_day;
      settings.watch.every_days =
        watchEveryDays(given.every_days) ?? DEFAULT_SETTINGS.watch.every_days;
    }
    if (row.key === "fit_profile")
      settings.fit_profile.text =
        typeof given.text === "string"
          ? given.text.slice(0, FIT_PROFILE_MAX)
          : "";
    if (row.key === "search") {
      const search = cleanSearchSetting(given);
      settings.search = search.ok ? search.value : {};
    }
  }
  return settings;
}

/** Shown when a page reads a table that isn't there yet. */
export const INBOUND_MIGRATION_HINT =
  "Inbound needs its tables first: run supabase/migrations/20261127100000_agent_inbound.sql in the Supabase SQL editor, then reload.";

/** Shown where the GTM layer's tables, the watch column or the two new event kinds aren't there yet. */
export const GTM_MIGRATION_HINT =
  "This needs one more step: run supabase/migrations/20261201100000_agent_gtm.sql in the Supabase SQL editor, then reload.";

/** What a write answers: the new row's id, or a message safe to show. */
export type InboundResult =
  { ok: true; id?: string; message?: string } | { ok: false; message: string };

/** What a read answers. */
export type InboundLoad<T> =
  { ok: true; value: T } | { ok: false; missing: boolean; message: string };
