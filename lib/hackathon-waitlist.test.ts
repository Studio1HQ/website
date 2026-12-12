import { describe, expect, it } from "vitest";
import { validateWaitlistEntry } from "@/lib/hackathon-waitlist";

const BASE = {
  hackathon: "builder-house-2027",
  name: "Asha Rao",
  email: "Asha@Example.com",
  role: "student",
  organisation: "Jadavpur University",
  city: "Kolkata",
  source: "hero",
  ref: "friend-42",
  contactConsent: true,
  emailUpdates: true,
};

describe("hackathon waitlist", () => {
  it("accepts a valid entry and cleans it", () => {
    const result = validateWaitlistEntry(BASE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.email).toBe("asha@example.com");
    expect(result.values.hackathon).toBe("builder-house-2027");
  });

  it("leaves organisation, city, source and ref optional", () => {
    const result = validateWaitlistEntry({
      ...BASE,
      organisation: "",
      city: "",
      source: "",
      ref: "",
    });
    expect(result.ok).toBe(true);
  });

  it("needs a name, an email, a role and the hackathon", () => {
    for (const field of ["name", "email", "role", "hackathon"] as const) {
      const result = validateWaitlistEntry({ ...BASE, [field]: "" });
      expect(!result.ok && result.errors[field]).toBeTruthy();
    }
  });

  it("refuses a bad email address", () => {
    for (const email of ["asha", "asha@", "a b@example.com", "asha@example"]) {
      const result = validateWaitlistEntry({ ...BASE, email });
      expect(!result.ok && result.errors.email).toBeTruthy();
    }
  });

  it("refuses a link in the name and in the organisation", () => {
    const name = validateWaitlistEntry({ ...BASE, name: "https://spam.example" });
    expect(!name.ok && name.errors.name).toBeTruthy();
    const organisation = validateWaitlistEntry({ ...BASE, organisation: "https://spam.example" });
    expect(!organisation.ok && organisation.errors.organisation).toBeTruthy();
  });

  it("allows names like Node.js in the organisation", () => {
    expect(validateWaitlistEntry({ ...BASE, organisation: "Node.js Kolkata" }).ok).toBe(true);
  });

  it("refuses an unknown hackathon and an unknown role", () => {
    const hackathon = validateWaitlistEntry({ ...BASE, hackathon: "other-event" });
    expect(!hackathon.ok && hackathon.errors.hackathon).toBeTruthy();
    const role = validateWaitlistEntry({ ...BASE, role: "wizard" });
    expect(!role.ok && role.errors.role).toBeTruthy();
    const proto = validateWaitlistEntry({ ...BASE, hackathon: "constructor" });
    expect(!proto.ok && proto.errors.hackathon).toBeTruthy();
  });

  it("checks city, source and referral code", () => {
    const city = validateWaitlistEntry({ ...BASE, city: "x".repeat(81) });
    expect(!city.ok && city.errors.city).toBeTruthy();
    const source = validateWaitlistEntry({ ...BASE, source: "a".repeat(41) });
    expect(!source.ok && source.errors.source).toBeTruthy();
    const ref = validateWaitlistEntry({ ...BASE, ref: "has space" });
    expect(!ref.ok && ref.errors.ref).toBeTruthy();
  });

  it("needs both consent ticks", () => {
    const result = validateWaitlistEntry({ ...BASE, contactConsent: false, emailUpdates: false });
    expect(!result.ok && result.errors.contactConsent).toBeTruthy();
    expect(!result.ok && result.errors.emailUpdates).toBeTruthy();
  });

  it("leaves the honeypot to the route", () => {
    expect(validateWaitlistEntry({ ...BASE, website: "http://bot.example", fillMs: 5 }).ok).toBe(true);
  });
});
