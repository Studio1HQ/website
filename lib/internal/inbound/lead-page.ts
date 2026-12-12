import {
  BOARD_COLUMNS,
  type AgentEvent,
  type AgentFile,
  type BoardColumn,
  type EventKind,
  type FileKind,
} from "@/lib/internal/inbound/schema";
import {
  canQueue,
  followUpSince,
  isInboundSource,
  isSideRun,
  normalizeEmail,
  queueableEvents,
  repliedSince,
  type FollowUpEvent,
} from "@/lib/internal/inbound/rules";
import { safeUrl } from "@/components/internal/ui";
import {
  FIT_LABELS,
  fitOf,
  type FitLevel,
} from "@/lib/internal/inbound/wording";

/** Pure helpers for the lead page, kept apart so they are tested. */

/** The events the lead page asks for (the same list inbound/actions.ts allows). */
export const ASKABLE_KINDS: readonly EventKind[] = [
  "lead_created",
  "refresh_profile",
  "call_notes_added",
  "founder_answers",
  "ask",
  "proposal_sent",
  "won",
  "lost",
];

/**
 * The events "Try again" takes: those, and a follow-up the daily job
 * queued (never a button of its own).
 */
export const RETRYABLE_KINDS: readonly EventKind[] = [
  ...ASKABLE_KINDS,
  "follow_up_due",
];

/**
 * The newest finished event: the "Next" panel reads its lists. A lookup of
 * the company (isSideRun) has no lists of its own, so it never hides the
 * last real result's.
 */
export function latestDone(events: readonly AgentEvent[]): AgentEvent | null {
  let best: AgentEvent | null = null;
  for (const event of events) {
    if (event.status !== "done" || isSideRun(event.kind)) continue;
    if (
      !best ||
      Date.parse(event.finished_at ?? event.created_at) >
        Date.parse(best.finished_at ?? best.created_at)
    )
      best = event;
  }
  return best;
}

/** The newest event still queued or running, if any. */
export function inFlight(events: readonly AgentEvent[]): AgentEvent | null {
  const open = events.filter(
    (event) => event.status === "queued" || event.status === "running",
  );
  return open.length ? open[0] : null;
}

/** The newest event of any status, by when it was queued. */
export function newestEvent(events: readonly AgentEvent[]): AgentEvent | null {
  let best: AgentEvent | null = null;
  for (const event of events)
    if (!best || Date.parse(event.created_at) > Date.parse(best.created_at))
      best = event;
  return best;
}

/** Whether "Try again" is offered for this event to this person. */
export function canRetry(
  event: Pick<AgentEvent, "status" | "kind">,
  stage: string,
  isFounder: boolean,
): boolean {
  if (event.status !== "failed") return false;
  if (!RETRYABLE_KINDS.includes(event.kind)) return false;
  if (event.kind === "founder_answers" && !isFounder) return false;
  return canQueue(stage, event.kind);
}

/** A report this long (or this many lines) starts collapsed. */
export function isLongReport(report: string) {
  return report.length > 280 || report.split("\n").length > 5;
}

/**
 * What the agent is waiting on a person for: the newest finished run's
 * list, unless the founders' answers to it are already queued or running.
 */
export function waitingItems(events: readonly AgentEvent[]): string[] {
  const done = latestDone(events);
  if (!done?.waiting_items.length) return [];
  const doneAt = Date.parse(done.finished_at ?? done.created_at);
  const answering = events.some(
    (event) =>
      event.kind === "founder_answers" &&
      (event.status === "queued" || event.status === "running") &&
      Date.parse(event.created_at) >= doneAt,
  );
  return answering ? [] : done.waiting_items;
}

/** Whether the agent has been asked to research this lead before (any outcome). */
export function wasResearched(events: readonly AgentEvent[]) {
  return events.some((event) => event.kind === "lead_created");
}

export type LeadStep =
  | { type: "retry"; event: AgentEvent }
  | { type: "ask"; kind: EventKind }
  | null;

/**
 * The one action the lead's state calls for, shown as the page's main
 * button (everything else this stage allows sits in the More menu):
 *   the newest run failed and can be tried again: Try again;
 *   the agent is working: nothing, wait for it;
 * (a lookup of the company, isSideRun, is left out of both: a failed one
 * is tried again from its own timeline line, and one that is running holds
 * nothing up);
 *   the agent is waiting on the founders: Answer the agent (founders only);
 *   never researched: Run the research;
 *   call booked: Add call notes, or Mark proposal sent once the call is done.
 * Null when nothing in particular is next (or the lead is won or lost).
 */
export function nextStep(input: {
  stage: string;
  column: BoardColumn;
  events: readonly AgentEvent[];
  isFounder: boolean;
}): LeadStep {
  const { stage, column, isFounder } = input;
  if (!queueableEvents(stage).length) return null;
  const events = input.events.filter((event) => !isSideRun(event.kind));
  const newest = newestEvent(events);
  if (newest && canRetry(newest, stage, isFounder))
    return { type: "retry", event: newest };
  if (inFlight(events)) return null;
  if (waitingItems(events).length)
    return isFounder && canQueue(stage, "founder_answers")
      ? { type: "ask", kind: "founder_answers" }
      : null;
  if (!wasResearched(events) && canQueue(stage, "lead_created"))
    return { type: "ask", kind: "lead_created" };
  if (stage === "call_booked")
    return {
      type: "ask",
      kind: column === "call_done" ? "proposal_sent" : "call_notes_added",
    };
  return null;
}

/**
 * The follow-up date to show on a lead at Proposal, by the daily job's own
 * rules (planFollowUps): its date, unless it wasn't set for a proposal
 * (no "Proposal sent" and no person set it) or a reply has come since it
 * was set; the job drafts nothing for those. `events` are the lead's
 * events and its mail replies (mailReplies); `setAt` is when a person last
 * changed the date, from the audit trail, if known. Null when there is
 * nothing to show.
 */
export function pendingFollowUp(
  org: {
    id: string;
    stage: string;
    source: string;
    follow_up_on: string | null;
  },
  events: readonly Pick<FollowUpEvent, "kind" | "status" | "created_at">[],
  setAt?: string | null,
): string | null {
  if (org.stage !== "proposal" || !org.follow_up_on) return null;
  if (!isInboundSource(org.source)) return null;
  const mine = events.map((event) => ({ ...event, org_id: org.id }));
  if (!followUpSince(org.id, mine, setAt)) return null;
  return repliedSince(org.id, mine, setAt) ? null : org.follow_up_on;
}

/* ---------------------------------------------------------------- header */

/** The board's name for a lead's column, so this page and the board agree. */
export function columnName(column: BoardColumn) {
  return BOARD_COLUMNS.find((item) => item.key === column)?.label ?? "New";
}

/** How the lead reached us, in the words the Add lead form uses. */
export function cameInBy(source: string) {
  if (source === "inbound_call") return "Reached us by call";
  if (source === "inbound_email") return "Reached us by mail";
  return "";
}

/** Letters, digits and . _ + - before the @: nothing that adds copies, a subject or a body to the mail. */
const PLAIN_ADDRESS = /^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** A mailto link for a contact's address, or null when it isn't a plain address. */
export function mailtoHref(email: string | null | undefined) {
  const address = normalizeEmail(email);
  return address && PLAIN_ADDRESS.test(address) ? `mailto:${address}` : null;
}

/* --------------------------------------------------------------- company */

/**
 * What they asked for, as a subject and the rest. A short first line set
 * apart by a blank line is the subject (a mail's subject comes first like
 * that); a mail that is one short line is all subject. Otherwise it's all
 * body.
 */
export function askedFor(
  interest: string,
  source: string,
): { subject: string; body: string } {
  const text = (interest ?? "").replace(/\r\n?/g, "\n").trim();
  if (!text) return { subject: "", body: "" };
  const split = /^([^\n]{1,200})\n[ \t]*\n([\s\S]+)$/.exec(text);
  if (split) return { subject: split[1].trim(), body: split[2].trim() };
  if (source === "inbound_email" && !text.includes("\n") && text.length <= 200)
    return { subject: text, body: "" };
  return { subject: "", body: text };
}

/**
 * Why they fit, without the machine line: the fit the research gave (from
 * its `Fit: Strong - reasons` first line, see fitOf) and the text under it.
 * When the first line isn't in that form, all of it is the text.
 */
export function fitParts(whyFit: string): {
  fit: { level: FitLevel; label: string; reasons: string } | null;
  rest: string;
} {
  const text = whyFit ?? "";
  const fit = fitOf(text);
  if (!fit) return { fit: null, rest: text.trim() };
  const reasons = fit.reasons
    ? fit.reasons.charAt(0).toUpperCase() + fit.reasons.slice(1)
    : "";
  return {
    fit: { level: fit.level, label: FIT_LABELS[fit.level], reasons },
    rest: text.split(/\r?\n/).slice(1).join("\n").trim(),
  };
}

export type LeadWhyFit = {
  fit: { level: FitLevel; label: string; reasons: string } | null;
  /** The GitHub line without its "GitHub: " prefix; "" when there is none. */
  github: string;
  /** Source links that are safe to open, deduped by full URL. */
  sources: string[];
  /** The "YYYY-MM-DD" the enrichment step looked the company up; "" if none. */
  checkedOn: string;
  /** Every other line, unchanged. */
  rest: string;
};

/**
 * why_fit split the way the worker writes it: the fit line, then optional
 * `GitHub:` and `Sources:` lines and the "Written by the enrichment step on
 * YYYY-MM-DD" note. Anything else (a person may type it by hand) stays in
 * `rest`; a source that is not an http(s) link is dropped.
 */
export function leadWhyFit(whyFit: string): LeadWhyFit {
  const lines = (whyFit ?? "").split(/\r?\n/);
  const out: LeadWhyFit = {
    fit: null,
    github: "",
    sources: [],
    checkedOn: "",
    rest: "",
  };
  const rest: string[] = [];
  const first = lines[0] ?? "";
  const fit = fitOf(first);
  if (fit) {
    const reasons = fit.reasons
      ? fit.reasons.charAt(0).toUpperCase() + fit.reasons.slice(1)
      : "";
    out.fit = { level: fit.level, label: FIT_LABELS[fit.level], reasons };
  }
  for (const line of fit ? lines.slice(1) : lines) {
    const text = line.trim();
    const written =
      /^Written by the enrichment step on (\d{4}-\d{2}-\d{2})\b/.exec(text);
    if (written) out.checkedOn = written[1];
    else if (/^GitHub:\s*\S/.test(text))
      out.github = text.replace(/^GitHub:\s*/, "");
    else if (/^Sources:/.test(text)) {
      for (const entry of text.replace(/^Sources:\s*/, "").split(/,\s+/)) {
        const url = safeUrl(entry);
        if (url && !out.sources.includes(url.toString()))
          out.sources.push(url.toString());
      }
    } else rest.push(line);
  }
  out.rest = rest.join("\n").trim();
  return out;
}

/** The about text with "Industry: X." and "Team size: Y." pulled out. */
export function aboutParts(about: string): {
  text: string;
  industry: string;
  teamSize: string;
} {
  let text = (about ?? "").trim();
  const take = (label: string) => {
    const match = new RegExp(`\\s*${label}:\\s*(.+?)\\.(?=\\s|$)`).exec(text);
    if (!match) return "";
    text = text.replace(match[0], "");
    return match[1].trim();
  };
  const industry = take("Industry");
  const teamSize = take("Team size");
  return { text: text.trim(), industry, teamSize };
}

/** "boat-dev/boat, 120 stars" from the worker's longer GitHub line. */
export function githubShort(github: string): string {
  const head = github.split(/\.?\s*Top repositories:/)[0];
  return head.split(", ").slice(0, 2).join(", ").replace(/\.$/, "");
}

/** A link's host without "www." ("https://www.boat.dev/x" is "boat.dev"). */
export function hostOf(url: string): string {
  const parsed = safeUrl(url);
  return parsed ? parsed.hostname.replace(/^www\./, "") : url;
}

/* -------------------------------------------------------------- timeline */

export type RunTone =
  "done" | "waiting" | "working" | "queued" | "failed" | "cancelled";

/**
 * A run's state in words. A finished run the agent is still waiting on a
 * person for (`waitingId`) reads "Waiting on you".
 */
export function runState(
  event: Pick<AgentEvent, "id" | "status">,
  waitingId: string | null,
): { tone: RunTone; label: string } {
  switch (event.status) {
    case "done":
      return event.id === waitingId
        ? { tone: "waiting", label: "Waiting on you" }
        : { tone: "done", label: "Done" };
    case "running":
      return { tone: "working", label: "Working" };
    case "queued":
      return { tone: "queued", label: "Waiting to start" };
    case "failed":
      return { tone: "failed", label: "Failed" };
    default:
      return { tone: "cancelled", label: "Cancelled" };
  }
}

/**
 * What shows under a run: its report when that is short, else what it did
 * (`items`, also joined as one `line` where there is room for one line
 * only). A long report goes in a fold under them.
 */
export function runSummary(event: Pick<AgentEvent, "report" | "done_items">): {
  line: string;
  items: string[];
  fold: string;
} {
  const report = event.report.trim();
  if (report && !isLongReport(report))
    return { line: report, items: [], fold: "" };
  return {
    line: event.done_items.join(" · "),
    items: event.done_items,
    fold: report,
  };
}

/* ----------------------------------------------------------------- files */

export type FileGroup = {
  name: string;
  /** Newest first; the first is the current version. */
  versions: AgentFile[];
};

/** Files with the same name together, newest version first, groups by their newest. */
export function groupFiles(files: readonly AgentFile[]): FileGroup[] {
  const sorted = [...files].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
  const groups = new Map<string, AgentFile[]>();
  for (const file of sorted) {
    const list = groups.get(file.name);
    if (list) list.push(file);
    else groups.set(file.name, [file]);
  }
  return [...groups].map(([name, versions]) => ({ name, versions }));
}

/** Decks first (what goes to the lead), then a proposal, briefs, anything else. */
const FILE_ORDER: Record<FileKind, number> = {
  deck_pdf: 0,
  deck_pptx: 1,
  proposal: 2,
  one_pager: 3,
  brief: 4,
  other: 5,
  outline: 6,
};

/** Kinds only the agent works from: listed after the rest, folded. */
const WORKING_KINDS: readonly FileKind[] = ["outline"];

/** The worker's notes on each run (studio1_worker/run_notes.py): one version per run. */
export const RUN_NOTES_NAME = "run-notes.md";

export function isRunNotes(file: Pick<AgentFile, "name">): boolean {
  return file.name === RUN_NOTES_NAME;
}

/** A file the research page can show as text: Markdown the agent or the worker wrote. */
export function isMarkdownFile(file: Pick<AgentFile, "name">): boolean {
  return /\.md$/i.test(file.name);
}

/**
 * The research page's two lists, newest first: the agent's Markdown files
 * (its brief first, then its other documents) and the worker's run notes.
 */
export function researchFiles(files: readonly AgentFile[]): {
  documents: AgentFile[];
  runs: AgentFile[];
} {
  const newest = [...files]
    .filter(isMarkdownFile)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const documents = newest.filter((file) => !isRunNotes(file));
  return {
    documents: [
      ...documents.filter((file) => file.kind === "brief"),
      ...documents.filter((file) => file.kind !== "brief"),
    ],
    runs: newest.filter(isRunNotes),
  };
}

/** The file a research panel shows: the one asked for by id, else the first. */
export function pickFile(
  files: readonly AgentFile[],
  id: string | string[] | undefined,
): AgentFile | null {
  const wanted = typeof id === "string" ? id.toLowerCase() : null;
  return (
    (wanted && files.find((file) => file.id === wanted)) || files[0] || null
  );
}

/**
 * The lead's files in the order people open or send them, and the agent's
 * working files apart. Newest first within a kind.
 */
export function sortedFiles(files: readonly AgentFile[]): {
  main: FileGroup[];
  working: FileGroup[];
} {
  const groups = groupFiles(files).sort(
    (a, b) =>
      (FILE_ORDER[a.versions[0].kind] ?? FILE_ORDER.other) -
      (FILE_ORDER[b.versions[0].kind] ?? FILE_ORDER.other),
  );
  const working = (group: FileGroup) =>
    WORKING_KINDS.includes(group.versions[0].kind) ||
    isRunNotes(group.versions[0]);
  return {
    main: groups.filter((group) => !working(group)),
    working: groups.filter(working),
  };
}
