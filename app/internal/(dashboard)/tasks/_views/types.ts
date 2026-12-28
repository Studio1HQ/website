import type { Staff } from "@/lib/internal/session";
import type { TaskViewer } from "@/lib/internal/tasks/access";
import type { VisiblePerson } from "@/lib/internal/tasks/load";
import { tasksHref } from "@/lib/internal/tasks/shared";

/** What every Tasks view gets from the page. */
export type ViewProps = {
  staff: Staff;
  viewer: TaskViewer;
  /** Whose tasks the page is showing. */
  person: VisiblePerson;
  /** The viewer's own tasks. */
  own: boolean;
  /** Everyone the viewer may see (themselves first). */
  people: VisiblePerson[];
  /** The page's search params, one value each. */
  params: Record<string, string>;
  /** IST. */
  today: string;
};

/** In tab order. The week calendar is where people add and update their tasks; it's the default. */
export const VIEWS = [
  { key: "week", label: "Week" },
  { key: "board", label: "Board" },
  { key: "month", label: "Month" },
] as const;

/** "team" and "today" are for those who see others (founders, the associate, intern reviewers). */
export type ViewKey = (typeof VIEWS)[number]["key"] | "team" | "today";

/**
 * The tabs on Tasks: the views, the team's day and week for those who see
 * others, and the founders' Monthly review (a page of its own that shows the
 * same tabs). `link` makes a view's address, keeping whose tasks are open.
 */
export function taskTabs(options: {
  others: boolean;
  founder: boolean;
  link?: (view: string | null) => string;
}) {
  const link = options.link ?? ((view) => tasksHref({ view }));
  return [
    ...VIEWS.map((item) => ({ key: item.key as string, label: item.label as string, href: link(item.key === "week" ? null : item.key) })),
    ...(options.others
      ? [
          { key: "today", label: "Today", href: tasksHref({ view: "today" }) },
          { key: "team", label: "Team", href: tasksHref({ view: "team" }) },
        ]
      : []),
    ...(options.founder ? [{ key: "review", label: "Monthly review", href: "/tasks/reports/review" }] : []),
  ];
}

export function isViewKey(value: unknown): value is ViewKey {
  return value === "team" || value === "today" || VIEWS.some((view) => view.key === value);
}
