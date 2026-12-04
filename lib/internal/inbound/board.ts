import {
  BOARD_COLUMNS,
  type BoardColumn,
  type LeadCard,
} from "@/lib/internal/inbound/schema";
import {
  failureText,
  shortError,
  statusLine,
} from "@/lib/internal/inbound/wording";

/** Small pure helpers for the Inbound board page. */

export type SourceFilter = "" | "call" | "mail";

/** The ?source= value: only the two known ones count. */
export function parseSource(value: string | undefined): SourceFilter {
  return value === "call" || value === "mail" ? value : "";
}

/** Cards for the chosen source; Lost cards only when asked for. */
export function filterCards(
  cards: readonly LeadCard[],
  source: SourceFilter,
  showLost: boolean,
): LeadCard[] {
  return cards.filter((card) => {
    if (card.column === "lost" && !showLost) return false;
    if (source === "call") return card.org.source === "inbound_call";
    if (source === "mail") return card.org.source === "inbound_email";
    return true;
  });
}

/** Cards of one column, in the order given. */
export function inColumn(cards: readonly LeadCard[], column: BoardColumn) {
  return cards.filter((card) => card.column === column);
}

const columnRank = (column: BoardColumn) =>
  BOARD_COLUMNS.findIndex((item) => item.key === column);

const timeOf = (iso: string) => {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : 0;
};

/**
 * Leads in board order: by stage, the way the columns run (New first, Lost
 * last), then newest first, then by name. The table lists them like this and
 * each board column keeps the same order, so the two views agree.
 */
export function inBoardOrder(cards: readonly LeadCard[]): LeadCard[] {
  return [...cards].sort(
    (a, b) =>
      columnRank(a.column) - columnRank(b.column) ||
      timeOf(b.org.created_at) - timeOf(a.org.created_at) ||
      a.org.name.localeCompare(b.org.name),
  );
}

/**
 * Who has the ball on a lead, from its newest event:
 * - "you": the agent finished and waits on a person (the one to act on);
 * - "working": the agent is on it now;
 * - "queued": waiting for the agent to pick it up;
 * - "failed": the agent's last step failed (`detail` says what went wrong);
 * - "quiet": nothing waits on anyone ("Brief ready", "Marked won", ...).
 */
export type BallTone = "you" | "working" | "queued" | "failed" | "quiet";

export type Ball = {
  tone: BallTone;
  /** The words on the card and in the table. */
  text: string;
  /** A longer note for a hover: the whole failure, or what waits on you. */
  detail: string;
};

export function whoHasTheBall(latest: LeadCard["latest"], stage: string): Ball {
  const text = statusLine(latest, stage);
  if (!latest) return { tone: "quiet", text, detail: "" };
  switch (latest.status) {
    case "queued":
      return { tone: "queued", text, detail: "" };
    case "running":
      return { tone: "working", text, detail: "" };
    case "failed":
      return {
        tone: "failed",
        text: "Failed",
        detail: shortError(failureText(latest.error ?? ""), 300),
      };
    case "done":
      if (latest.waiting > 0)
        return {
          tone: "you",
          text,
          detail:
            latest.waiting === 1
              ? "The agent needs one thing from you"
              : `The agent needs ${latest.waiting} things from you`,
        };
      return { tone: "quiet", text, detail: "" };
    default:
      return { tone: "quiet", text, detail: "" };
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** How long ago, in short words: "Today", "3 days ago", "2 weeks ago". */
export function ageLabel(iso: string, now = new Date()) {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const days = Math.floor((now.getTime() - then) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

/** The lead whose newest event failed most recently, or null. */
export function lastFailure(cards: readonly LeadCard[]): LeadCard | null {
  let found: LeadCard | null = null;
  for (const card of cards) {
    if (card.latest?.status !== "failed") continue;
    if (!found || card.latest.created_at > (found.latest?.created_at ?? ""))
      found = card;
  }
  return found;
}
