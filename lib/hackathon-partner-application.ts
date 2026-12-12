/**
 * Hackathon partner applications (POST /api/hackathons/partners): sponsors,
 * community and chapter partners asking to work with a Studio1 hackathon.
 * One validator for the route; the form lives on the hackathon site.
 * The organisation's link is `orgUrl`, not `website`: `website` is the
 * honeypot field.
 */

import {
  consentErrors,
  readConsent,
  type ContactConsentValues,
} from "@/lib/contact-consent";
import { normalizeUrl } from "@/lib/devrel-cohort-application";
import { isEmailAddress, nameError } from "@/lib/form-checks";
import {
  hackathonError,
  multiLine,
  oneLine,
  shortTextError,
  type HackathonSlug,
} from "@/lib/hackathon-forms";

export const PARTNER_KINDS = [
  { key: "sponsor", label: "Sponsor" },
  { key: "community_partner", label: "Community partner" },
  { key: "chapter_partner", label: "Chapter partner" },
  { key: "partner", label: "Other partner" },
] as const;
export type PartnerKind = (typeof PARTNER_KINDS)[number]["key"];

export type PartnerApplicationValues = ContactConsentValues & {
  hackathon: HackathonSlug;
  kind: PartnerKind;
  orgName: string;
  /** http(s) link, or empty. */
  orgUrl: string;
  contactName: string;
  email: string;
  contactRole: string;
  phone: string;
  /** Community size or reach. */
  audience: string;
  message: string;
};

export type PartnerApplicationField = keyof PartnerApplicationValues;
export type PartnerApplicationErrors = Partial<Record<PartnerApplicationField, string>>;

export const ORG_MAX = 120;
export const URL_MAX = 300;
export const ROLE_MAX = 80;
export const AUDIENCE_MAX = 120;
export const MESSAGE_MIN = 20;
export const MESSAGE_MAX = 2000;

/** A phone number as people type it: digits with + ( ) - . and spaces, 7 to 15 digits. */
export function phoneError(value: string): string | undefined {
  if (!value) return undefined;
  const digits = value.replace(/\D/g, "");
  if (!/^[+\d][\d\s().+-]*$/.test(value) || digits.length < 7 || digits.length > 15 || value.length > 30)
    return "Enter a phone number with the country code, like +91 98765 43210.";
  return undefined;
}

/** Labels for stored kinds, for the dashboard. */
export function partnerKindLabel(kind: unknown) {
  return PARTNER_KINDS.find((item) => item.key === kind)?.label ?? String(kind ?? "");
}

/** Checks a partner application and returns cleaned values or per-field errors. */
export function validatePartnerApplication(
  input: Partial<Record<string, unknown>>,
): { ok: true; values: PartnerApplicationValues } | { ok: false; errors: PartnerApplicationErrors } {
  const rawUrl = oneLine(input.orgUrl);
  const raw = {
    hackathon: oneLine(input.hackathon),
    kind: oneLine(input.kind),
    orgName: oneLine(input.orgName),
    orgUrl: normalizeUrl(rawUrl),
    contactName: oneLine(input.contactName),
    email: oneLine(input.email).toLowerCase(),
    contactRole: oneLine(input.contactRole),
    phone: oneLine(input.phone),
    audience: oneLine(input.audience),
    message: multiLine(input.message),
    ...readConsent(input),
  };

  const errors: PartnerApplicationErrors = {};
  const hackathon = hackathonError(raw.hackathon);
  if (hackathon) errors.hackathon = hackathon;
  if (!PARTNER_KINDS.some((item) => item.key === raw.kind)) errors.kind = "Pick one.";
  const org = shortTextError(raw.orgName, "your organisation's name", true, ORG_MAX);
  if (org) errors.orgName = org;
  if (rawUrl && (!raw.orgUrl || raw.orgUrl.length > URL_MAX))
    errors.orgUrl = "That doesn't look like a link. Try https://example.com.";
  const contact = nameError(raw.contactName);
  if (contact) errors.contactName = contact;
  if (!isEmailAddress(raw.email)) errors.email = "Enter a valid email address.";
  const role = shortTextError(raw.contactRole, "your role", false, ROLE_MAX);
  if (role) errors.contactRole = role;
  const phone = phoneError(raw.phone);
  if (phone) errors.phone = phone;
  const audience = shortTextError(raw.audience, "your audience", false, AUDIENCE_MAX);
  if (audience) errors.audience = audience;
  if (raw.message.length < MESSAGE_MIN)
    errors.message = "Tell us a little more. A sentence or two is plenty.";
  else if (raw.message.length > MESSAGE_MAX)
    errors.message = `Keep it under ${MESSAGE_MAX} characters.`;
  Object.assign(errors, consentErrors(raw));

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, values: raw as PartnerApplicationValues };
}
