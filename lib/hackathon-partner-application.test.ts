import { describe, expect, it } from "vitest";
import {
  partnerKindLabel,
  validatePartnerApplication,
} from "@/lib/hackathon-partner-application";

const BASE = {
  hackathon: "builder-house-2027",
  kind: "sponsor",
  orgName: "Acme Cloud",
  orgUrl: "acme.example/devrel",
  contactName: "Ravi Menon",
  email: "Ravi@Acme.example",
  contactRole: "Developer advocate",
  phone: "+91 98765 43210",
  audience: "12,000 developers on Discord",
  message: "We'd like to sponsor a track and send two mentors.",
  contactConsent: true,
  emailUpdates: true,
};

describe("hackathon partner application", () => {
  it("accepts a valid application and cleans it", () => {
    const result = validatePartnerApplication(BASE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.values.email).toBe("ravi@acme.example");
    expect(result.values.orgUrl).toBe("https://acme.example/devrel");
  });

  it("leaves link, role, phone and audience optional", () => {
    const result = validatePartnerApplication({
      ...BASE,
      orgUrl: "",
      contactRole: "",
      phone: "",
      audience: "",
    });
    expect(result.ok).toBe(true);
  });

  it("needs the required fields", () => {
    for (const field of ["hackathon", "kind", "orgName", "contactName", "email", "message"] as const) {
      const result = validatePartnerApplication({ ...BASE, [field]: "" });
      expect(!result.ok && result.errors[field]).toBeTruthy();
    }
  });

  it("refuses a bad email address", () => {
    const result = validatePartnerApplication({ ...BASE, email: "ravi@" });
    expect(!result.ok && result.errors.email).toBeTruthy();
  });

  it("refuses a link in the contact name", () => {
    const result = validatePartnerApplication({ ...BASE, contactName: "www.spam.example" });
    expect(!result.ok && result.errors.contactName).toBeTruthy();
  });

  it("refuses an unknown hackathon and an unknown kind", () => {
    const hackathon = validatePartnerApplication({ ...BASE, hackathon: "other-event" });
    expect(!hackathon.ok && hackathon.errors.hackathon).toBeTruthy();
    const kind = validatePartnerApplication({ ...BASE, kind: "investor" });
    expect(!kind.ok && kind.errors.kind).toBeTruthy();
  });

  it("takes only http(s) links for orgUrl", () => {
    for (const orgUrl of ["javascript:alert(1)", "ftp://acme.example", "not a link", "localhost"]) {
      const result = validatePartnerApplication({ ...BASE, orgUrl });
      expect(!result.ok && result.errors.orgUrl).toBeTruthy();
    }
    expect(validatePartnerApplication({ ...BASE, orgUrl: "http://acme.example" }).ok).toBe(true);
  });

  it("keeps the message between 20 and 2000 characters", () => {
    const short = validatePartnerApplication({ ...BASE, message: "Hi there" });
    expect(!short.ok && short.errors.message).toBeTruthy();
    const long = validatePartnerApplication({ ...BASE, message: "x".repeat(2001) });
    expect(!long.ok && long.errors.message).toBeTruthy();
    expect(validatePartnerApplication({ ...BASE, message: "x".repeat(2000) }).ok).toBe(true);
  });

  it("checks the phone number when given", () => {
    const result = validatePartnerApplication({ ...BASE, phone: "call me" });
    expect(!result.ok && result.errors.phone).toBeTruthy();
  });

  it("needs both consent ticks", () => {
    const result = validatePartnerApplication({ ...BASE, contactConsent: false, emailUpdates: false });
    expect(!result.ok && result.errors.contactConsent).toBeTruthy();
    expect(!result.ok && result.errors.emailUpdates).toBeTruthy();
  });

  it("leaves the honeypot to the route, and orgUrl is not the honeypot", () => {
    expect(validatePartnerApplication({ ...BASE, website: "http://bot.example", fillMs: 5 }).ok).toBe(true);
  });

  it("labels kinds", () => {
    expect(partnerKindLabel("chapter_partner")).toBe("Chapter partner");
  });
});
