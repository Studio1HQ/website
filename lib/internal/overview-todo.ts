import type { SectionKey } from "@/lib/internal/sections";

/**
 * Home's "Needs you": what each line says, which part it goes in and what
 * its button does. No server imports, so the tests can check the wording.
 */

export type AreaKey =
  | "hiring"
  | "hackathons"
  | "blog"
  | "team"
  | "money"
  | "community"
  | "clients"
  | "outreach"
  | "inbound"
  | "access";

/** Say yes or no · look something over · catch up on it. */
export type TodoPart = "decide" | "review" | "late";

export const TODO_PARTS: readonly { key: TodoPart; title: string }[] = [
  { key: "decide", title: "Decide" },
  { key: "review", title: "Review" },
  { key: "late", title: "Catch up" },
];

export type Attention = {
  area: AreaKey;
  part: TodoPart;
  /** "88 job applications" */
  what: string;
  /** "82 waiting over 5 days" */
  note?: string;
  /** What the button says: "Review". */
  act: string;
  href: string;
  /** Overdue: the note reads in the accent colour. */
  urgent?: boolean;
};

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** "15 Nov": a day people only need roughly. */
export function dayMonth(day: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * Each form by its own name. The waitlist is left out: nobody reviews it,
 * people on it only wait for the site to open.
 */
const FORMS: Partial<
  Record<SectionKey, { area: AreaKey; one: string; many?: string }>
> = {
  jobs: { area: "hiring", one: "job application" },
  cohort: { area: "hiring", one: "cohort application" },
  hackathons: { area: "hackathons", one: "hackathon sign-up" },
  partners: { area: "hackathons", one: "hackathon partner application" },
  campus: { area: "community", one: "campus application" },
};

/** A form's entries nobody has looked at yet; null when there's nothing to review. */
export function formTodo(form: {
  key: SectionKey;
  path: string;
  awaiting: number;
  overdue: number;
}): Attention | null {
  const about = FORMS[form.key];
  if (!about || form.awaiting <= 0) return null;
  return {
    area: about.area,
    part: "review",
    what: plural(form.awaiting, about.one, about.many),
    note: form.overdue
      ? `${form.overdue === form.awaiting ? "waiting" : `${form.overdue} waiting`} over 5 days`
      : "new",
    act: "Review",
    href: `${form.path}?status=new`,
    urgent: form.overdue > 0,
  };
}

/** Money someone asked for (upfront, or owed back) that nobody has paid or turned down. */
export function moneyRequestTodo(
  requests: readonly { amount: number; purpose: string; kind: string }[],
  format: (amount: number) => string,
): Attention | null {
  if (!requests.length) return null;
  const total = requests.reduce((sum, request) => sum + request.amount, 0);
  const [first] = requests;
  return {
    area: "community",
    part: "decide",
    what:
      requests.length === 1
        ? `${format(total)} ${first.kind === "advance" ? "upfront" : "to pay back"}`
        : plural(requests.length, "money request"),
    note:
      requests.length === 1
        ? `asked for ${first.purpose || "an event"}`
        : `${format(total)} in all`,
    act: requests.length === 1 ? "Pay or decline" : "Decide",
    href: "/community/budget",
  };
}

/** Events that are over but still open: who came isn't recorded, or nobody closed them. */
export function closeOutTodo(
  events: readonly { id: string; name: string }[],
): Attention | null {
  if (!events.length) return null;
  return {
    area: "community",
    part: "late",
    what: events.length === 1 ? events[0].name : `${events.length} past events`,
    note: "record who came, then close",
    act: "Close out",
    href:
      events.length === 1
        ? `/community/events/${events[0].id}`
        : "/community/events",
    urgent: true,
  };
}

/** The list in its three parts, empty ones left out; urgent lines first in each. */
export function inParts(todo: readonly Attention[]) {
  return TODO_PARTS.map((part) => ({
    ...part,
    items: todo
      .filter((item) => item.part === part.key)
      .sort((a, b) => Number(Boolean(b.urgent)) - Number(Boolean(a.urgent))),
  })).filter((part) => part.items.length > 0);
}
