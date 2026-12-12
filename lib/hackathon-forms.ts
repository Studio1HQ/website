/**
 * What the hackathon site's two forms (waitlist and partner applications,
 * /api/hackathons/waitlist and /api/hackathons/partners) share: the events
 * that may be written to, and the small text rules. The forms live on the
 * hackathon sites (builderhouse.studio1hq.com), not here.
 */

/** Events the forms accept. Add a slug (and its name) to open another event. */
export const HACKATHON_EVENTS = {
  "builder-house-2027": "Builder House 2027",
} as const;
export type HackathonSlug = keyof typeof HACKATHON_EVENTS;

export function isHackathonSlug(value: unknown): value is HackathonSlug {
  return typeof value === "string" && Object.hasOwn(HACKATHON_EVENTS, value);
}

/** An event's name as the dashboard and emails show it; unknown slugs show as typed. */
export function hackathonName(slug: unknown) {
  return isHackathonSlug(slug) ? HACKATHON_EVENTS[slug] : String(slug ?? "the hackathon");
}

/** Collapses whitespace in a one-line answer. */
export const oneLine = (value: unknown) =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";

/** A long answer keeps its line breaks. */
export const multiLine = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/\r\n?/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : "";

/** A short free-text answer: within the length and no web address. Bare names like "Node.js" pass. */
export function shortTextError(value: string, label: string, required: boolean, max: number) {
  if (!value) return required ? `Add ${label}.` : undefined;
  if (value.length > max) return `Keep it under ${max} characters.`;
  if (/[a-z][a-z0-9+.-]*:\/\/|(^|\s)www\./i.test(value) || value.includes("@"))
    return "Just the name here, without a link or email address.";
  return undefined;
}

export function hackathonError(value: string) {
  return isHackathonSlug(value) ? undefined : "Unknown hackathon.";
}
