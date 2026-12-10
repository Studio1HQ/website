import { isEmailAddress } from "@/lib/form-checks";
import type { EmailPipeline } from "@/lib/internal/email-banners";

/**
 * Mail: the dashboard's own mailing lists and the campaigns sent to them.
 * Plain data and pure helpers, safe in client components (the CSV import
 * reads the file in the browser; the server checks every row again).
 * Tables: supabase/migrations/20261211170000_mail_contacts_and_campaigns.sql.
 */

export type MailContact = {
  id: string;
  created_at: string;
  updated_at: string;
  /** Lowercased; one row per address. */
  email: string;
  name: string | null;
  tags: string[];
  /** Other columns from the file it was imported from. */
  fields: Record<string, string>;
  added_by: string;
};

export const CAMPAIGN_STATUSES = ["draft", "sending", "sent"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

/** The address a campaign sends from (lib/mailer.ts streams). */
export const MAIL_STREAMS = {
  studio1: { label: "Studio1", address: "contact@studio1hq.com" },
  hackathons: {
    label: "Studio1 Hackathons",
    address: "team@hackathons.studio1hq.com",
  },
} as const;
export type MailStreamKey = keyof typeof MAIL_STREAMS;

export type MailCampaign = {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  /** Who gets it: everyone with any of these tags… */
  tags: string[];
  /** …except anyone with one of these. */
  exclude_tags: string[];
  starter: string;
  stream: MailStreamKey;
  subject: string;
  body: string;
  /** The footer line saying why people got it. */
  reason: string;
  status: CampaignStatus;
  scheduled_for: string | null;
  created_by: string;
  sent_by: string | null;
  started_at: string | null;
  finished_at: string | null;
  lock_until: string | null;
};

/** The most people one campaign reaches (and one tag filter reads). */
export const MAX_AUDIENCE = 20_000;
/** Contacts one import request carries; the dialog sends a big file in parts. */
export const IMPORT_CHUNK = 500;
/** Extra CSV columns kept per contact, and their size. */
const MAX_FIELDS = 20;
const MAX_FIELD_LENGTH = 300;

const SIGN_OFF = "{sender}\nStudio1";

/**
 * Where a campaign starts: its text, the header picture it opens with
 * (a pipeline template's banner, lib/internal/email-banners.ts), the index
 * line's name and the sender. Everything stays editable.
 */
export type MailStarter = {
  key: string;
  label: string;
  subject: string;
  body: string;
  banner?: { pipeline: EmailPipeline; template: string };
  /** The index line above the header ("01 — Hackathons"). */
  section: string;
  stream: MailStreamKey;
  /** The footer line saying why people got it. */
  reason: string;
  /**
   * Emails that count as this one already (internal_email_log templates):
   * anyone who got one of them is left out, so nobody gets the same
   * invite twice from two campaigns, or from a pipeline and a campaign.
   */
  sameAs: string[];
};

/** The Buildathon invites, however they were sent: the waitlist template and both campaign starters. */
const BUILDATHON_INVITES = [
  "buildathon-invite",
  "campaign:buildathon-past-participants",
  "campaign:buildathon-invite",
];

const BUILDATHON_DETAILS = `- Online round, 12–19 Dec: build an open-source project from anywhere and submit it by 19 Dec.
- Final day, 26 Dec: shortlisted teams build and demo live. We'll share the venue soon.
- Over ₹20K worth of prizes, credits and swag.

If you'd like to join, register your team here: [Register for Buildathon](https://forms.gle/XpffuAsXmFkRS7FW7)

All the details are on [the Buildathon site](https://www.buildathon.studio1hq.com), and you can say hello on [our Discord](https://discord.gg/cCbjnxVhzx).`;

export const MAIL_STARTERS: MailStarter[] = [
  {
    key: "buildathon-past-participants",
    label: "Buildathon invite: past participants",
    subject: "You hacked with us before. Come build at Buildathon 2026",
    body: `Hi {first_name},\n\nYou took part in our last hackathon, and we'd love to have you back.\n\nThis December we're running Buildathon 2026 by Studio1. It's a free hackathon for teams of two, partly online and partly in person.\n\n${BUILDATHON_DETAILS}\n\nIf you have any questions, just reply to this email.\n\nCheers,\n${SIGN_OFF}`,
    banner: { pipeline: "waitlist", template: "buildathon-invite" },
    section: "Hackathons",
    stream: "hackathons",
    reason:
      "You're getting this because you took part in a hackathon or campus event with Studio1.",
    sameAs: BUILDATHON_INVITES,
  },
  {
    key: "buildathon-invite",
    label: "Buildathon invite: anyone",
    subject: "Buildathon 2026 by Studio1: hack online 12–19 Dec",
    body: `Hi {first_name},\n\nWe're running Buildathon 2026 by Studio1 this December. It's a free hackathon for teams of two, partly online and partly in person.\n\n${BUILDATHON_DETAILS}\n\nIf you have any questions, just reply to this email.\n\nCheers,\n${SIGN_OFF}`,
    banner: { pipeline: "waitlist", template: "buildathon-invite" },
    section: "Hackathons",
    stream: "hackathons",
    reason:
      "You're getting this because you've been in touch with Studio1 about hackathons or community events.",
    sameAs: BUILDATHON_INVITES,
  },
  {
    key: "custom",
    label: "Write your own",
    subject: "",
    body: `Hi {first_name},\n\n\n\nCheers,\n${SIGN_OFF}`,
    section: "Studio1",
    stream: "studio1",
    reason: "You're getting this because you've been in touch with Studio1.",
    sameAs: [],
  },
];

export function starterFor(key: unknown): MailStarter {
  return (
    MAIL_STARTERS.find((starter) => starter.key === key) ??
    MAIL_STARTERS[MAIL_STARTERS.length - 1]
  );
}

/* ------------------------------------------------------------------ CSV */

/**
 * Rows of a CSV file (RFC 4180: quoted cells, "" for a quote inside one,
 * line breaks inside quotes). Commas, semicolons or tabs, whichever the
 * first line uses most. A byte-order mark and blank lines are dropped.
 */
export function parseCsv(text: string): string[][] {
  const source = text.replace(/^﻿/, "");
  const firstLine = source.slice(0, source.search(/\r?\n|$/));
  const delimiter = [",", ";", "\t"]
    .map((char) => ({ char, count: firstLine.split(char).length - 1 }))
    .sort((a, b) => b.count - a.count)[0].char;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows
    .map((cells) => cells.map((value) => value.trim()))
    .filter((cells) => cells.some((value) => value !== ""));
}

/** Which columns hold what: indexes into the header row, or null. */
export type ColumnMap = {
  email: number | null;
  name: number | null;
  firstName: number | null;
  lastName: number | null;
};

const squash = (header: string) => header.toLowerCase().replace(/[^a-z]/g, "");

const NOT_A_PERSON = [
  "first",
  "last",
  "team",
  "user",
  "project",
  "college",
  "company",
  "organisation",
  "organization",
  "event",
  "file",
];

/**
 * Guesses the email and name columns from the headers ("Email address",
 * "Full Name", "First name" + "Last name"…). Without an email header, the
 * column whose cells are mostly email addresses.
 */
export function guessColumns(
  header: string[],
  sample: string[][] = [],
): ColumnMap {
  const keys = header.map(squash);
  const find = (test: (key: string) => boolean) => {
    const index = keys.findIndex(test);
    return index >= 0 ? index : null;
  };
  let email = find(
    (key) =>
      key === "email" ||
      key === "emailaddress" ||
      key === "mail" ||
      key === "emailid",
  );
  email ??= find((key) => key.includes("email") || key.includes("mail"));
  if (email === null && sample.length) {
    const scores = header.map(
      (_, column) =>
        sample.filter((row) => isEmailAddress(row[column] ?? "")).length,
    );
    const best = scores.indexOf(Math.max(...scores));
    if (scores[best] > sample.length / 2) email = best;
  }
  const firstName = find(
    (key) => key === "firstname" || key === "first" || key === "givenname",
  );
  const lastName = find(
    (key) =>
      key === "lastname" ||
      key === "last" ||
      key === "surname" ||
      key === "familyname",
  );
  let name = find((key) =>
    [
      "name",
      "fullname",
      "yourname",
      "participantname",
      "participant",
      "teammember",
      "membername",
    ].includes(key),
  );
  // "Participant's name" and the like, never a team, project or college name.
  name ??= find(
    (key) =>
      key.endsWith("name") && !NOT_A_PERSON.some((word) => key.includes(word)),
  );
  return { email, name, firstName, lastName };
}

/** One contact as the import sends it to the server. */
export type ImportContact = {
  email: string;
  name: string;
  fields: Record<string, string>;
  tags?: string[];
};

/** The most tags one person carries, and one import adds. */
export const MAX_TAGS = 30;

/**
 * A tag as stored: letters, digits, spaces and a few marks (no commas,
 * quotes or braces, which would break the array filters), single spaces,
 * at most 48 characters.
 */
export function cleanMailTag(value: unknown) {
  if (typeof value !== "string") return null;
  const tag = value
    .replace(/[^\p{L}\p{N} &+/._'’×:#()-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 48);
  return tag || null;
}

export function cleanMailTags(value: unknown) {
  const list = Array.isArray(value) ? value : [];
  return [
    ...new Set(
      list.map(cleanMailTag).filter((tag): tag is string => tag !== null),
    ),
  ].slice(0, MAX_TAGS);
}

/** Tags as a PostgREST array literal, each quoted: {"Past hackathon","HackSpire'26"}. */
export function tagArray(tags: string[]) {
  return `{${tags.map((tag) => `"${tag}"`).join(",")}}`;
}

export type ImportPreview = {
  contacts: ImportContact[];
  /** Rows whose email cell isn't an address we can send to. */
  invalid: { row: number; value: string }[];
  /** Rows repeating an address already earlier in the file. */
  duplicates: number;
};

/**
 * The contacts in a parsed CSV (header row first), with the columns
 * mapped: addresses lowercased and checked, repeats dropped (the first
 * one wins), a name from Name or First + Last, and the other columns kept
 * as fields.
 */
export function contactsFromRows(
  rows: string[][],
  map: ColumnMap,
): ImportPreview {
  const [header = [], ...data] = rows;
  const used = new Set(
    [map.email, map.name, map.firstName, map.lastName].filter(
      (index) => index !== null,
    ),
  );
  const extra = header
    .map((label, index) => ({ label: label.trim().slice(0, 60), index }))
    .filter((column) => !used.has(column.index) && column.label)
    .slice(0, MAX_FIELDS);
  const seen = new Set<string>();
  const contacts: ImportContact[] = [];
  const invalid: ImportPreview["invalid"] = [];
  let duplicates = 0;
  data.forEach((cells, index) => {
    const raw = map.email === null ? "" : (cells[map.email] ?? "");
    const email = raw
      .replace(/^mailto:/i, "")
      .trim()
      .toLowerCase();
    if (!isEmailAddress(email)) {
      invalid.push({ row: index + 2, value: raw.slice(0, 80) });
      return;
    }
    if (seen.has(email)) {
      duplicates += 1;
      return;
    }
    seen.add(email);
    const joined = [map.firstName, map.lastName]
      .map((column) => (column === null ? "" : (cells[column] ?? "")))
      .filter(Boolean)
      .join(" ");
    const name = (map.name !== null ? (cells[map.name] ?? "") : "") || joined;
    const fields: Record<string, string> = {};
    for (const column of extra) {
      const value = (cells[column.index] ?? "").slice(0, MAX_FIELD_LENGTH);
      if (value) fields[column.label] = value;
    }
    contacts.push({ email, name: cleanName(name), fields });
  });
  return { contacts, invalid, duplicates };
}

/** A name as stored: single spaces, at most 200 characters. */
export function cleanName(value: unknown) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, 200)
    : "";
}

/** One imported contact checked again on the server, or null. */
export function cleanImportContact(value: unknown): ImportContact | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const email =
    typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  if (!isEmailAddress(email)) return null;
  const fields: Record<string, string> = {};
  if (
    typeof record.fields === "object" &&
    record.fields !== null &&
    !Array.isArray(record.fields)
  ) {
    for (const [key, item] of Object.entries(
      record.fields as Record<string, unknown>,
    ).slice(0, MAX_FIELDS)) {
      const label = key.trim().slice(0, 60);
      if (label && typeof item === "string" && item.trim())
        fields[label] = item.trim().slice(0, MAX_FIELD_LENGTH);
    }
  }
  return {
    email,
    name: cleanName(record.name),
    fields,
    tags: cleanMailTags(record.tags),
  };
}

/** What Mail pages say before their tables exist. */
export const MAIL_MIGRATION_HINT =
  "Mail needs its tables: run supabase/migrations/20261211170000_mail_contacts_and_campaigns.sql in Supabase.";

/** A campaign's footer line when none is given. */
export const DEFAULT_REASON =
  "You're getting this because you've been in touch with Studio1.";

/* ----------------------------------------------- dashboard lists as sources */

/**
 * The dashboard's own lists whose people can be added to Mail, each with
 * its own tag. Only people
 * who asked to hear from us: everyone on the hackathon waitlist (that's what
 * it's for), registrants and applicants who ticked "email me about future
 * events", and the subscribers.
 */
export const MAIL_SOURCES = {
  waitlist: {
    label: "Hackathon waitlist who want updates",
    tag: "Builder House waitlist",
    table: "hackathon_waitlist",
    filter: {
      review_status: "neq.removed",
      email_updates: "is.true",
    } as Record<string, string>,
  },
  hackathons: {
    label: "Hackathon sign-ups who want updates",
    tag: "Hackathon sign-ups",
    table: "hackathon_registrations",
    filter: { email_updates: "is.true" } as Record<string, string>,
  },
  subscribers: {
    label: "Email subscribers",
    tag: "Subscribers",
    table: "email_subscribers",
    filter: {} as Record<string, string>,
  },
} as const;
export type MailSourceKey = keyof typeof MAIL_SOURCES;

export function isMailSource(value: unknown): value is MailSourceKey {
  return typeof value === "string" && Object.hasOwn(MAIL_SOURCES, value);
}

/* ------------------------------------------------------------- results */

/** How one campaign email ended up, for the results list. */
export type RecipientState =
  | "scheduled"
  | "sent"
  | "delivered"
  | "delayed"
  | "bounced"
  | "complained"
  | "failed"
  | "suppressed"
  | "canceled";

export type CampaignTotals = {
  /** People with the campaign's tags. */
  listed: number;
  /** Emails accepted by Resend for this campaign. */
  sent: number;
  delivered: number;
  bounced: number;
  complained: number;
  /** Left out: unsubscribed, bounced or complained before, or not an address. */
  skipped: number;
  /** Still to go (draft or a send that stopped partway). */
  remaining: number;
};

export function statusLabel(
  status: CampaignStatus,
  scheduledFor: string | null,
  now = Date.now(),
) {
  if (status === "draft") return "Draft";
  if (status === "sending") return "Sending";
  if (scheduledFor && Date.parse(scheduledFor) > now) return "Scheduled";
  return "Sent";
}
