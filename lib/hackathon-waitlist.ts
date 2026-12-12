/**
 * Hackathon waitlist (POST /api/hackathons/waitlist): one validator for the
 * route, plus the choices the hackathon site's form offers. Registrations
 * aren't open yet, so this only collects who wants to hear first.
 */

import {
  consentErrors,
  readConsent,
  type ContactConsentValues,
} from "@/lib/contact-consent";
import { isEmailAddress, nameError, placeError } from "@/lib/form-checks";
import {
  hackathonError,
  oneLine,
  shortTextError,
  type HackathonSlug,
} from "@/lib/hackathon-forms";

export const WAITLIST_ROLES = ["student", "professional", "other"] as const;
export type WaitlistRole = (typeof WAITLIST_ROLES)[number];

export type WaitlistValues = ContactConsentValues & {
  hackathon: HackathonSlug;
  name: string;
  email: string;
  role: WaitlistRole;
  /** College or company. */
  organisation: string;
  city: string;
  /** Where on the site they joined from: "hero", "airlock"… */
  source: string;
  /** Referral code. */
  ref: string;
};

export type WaitlistField = keyof WaitlistValues;
export type WaitlistErrors = Partial<Record<WaitlistField, string>>;

const ORGANISATION_MAX = 120;
const CITY_MAX = 80;
const SOURCE_MAX = 40;
const REF_MAX = 40;

/** Checks a waitlist entry and returns cleaned values or per-field errors. */
export function validateWaitlistEntry(
  input: Partial<Record<string, unknown>>,
): { ok: true; values: WaitlistValues } | { ok: false; errors: WaitlistErrors } {
  const role = oneLine(input.role).toLowerCase();
  const raw = {
    hackathon: oneLine(input.hackathon),
    name: oneLine(input.name),
    email: oneLine(input.email).toLowerCase(),
    role,
    organisation: oneLine(input.organisation),
    city: oneLine(input.city),
    source: oneLine(input.source),
    ref: oneLine(input.ref),
    ...readConsent(input),
  };

  const errors: WaitlistErrors = {};
  const hackathon = hackathonError(raw.hackathon);
  if (hackathon) errors.hackathon = hackathon;
  const name = nameError(raw.name);
  if (name) errors.name = name;
  if (!isEmailAddress(raw.email)) errors.email = "Enter a valid email address.";
  if (!(WAITLIST_ROLES as readonly string[]).includes(raw.role)) errors.role = "Pick one.";
  const organisation = shortTextError(raw.organisation, "your college or company", false, ORGANISATION_MAX);
  if (organisation) errors.organisation = organisation;
  if (raw.city) {
    const city = placeError(raw.city, "Enter your city.", CITY_MAX);
    if (city) errors.city = city;
  }
  if (raw.source && (raw.source.length > SOURCE_MAX || !/^[A-Za-z0-9 _.:-]+$/.test(raw.source)))
    errors.source = "Not a valid source.";
  if (raw.ref && (raw.ref.length > REF_MAX || !/^[A-Za-z0-9-]+$/.test(raw.ref)))
    errors.ref = "Not a valid referral code.";
  Object.assign(errors, consentErrors(raw));

  return Object.keys(errors).length > 0
    ? { ok: false, errors }
    : { ok: true, values: raw as WaitlistValues };
}
