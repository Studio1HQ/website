import { describe, expect, it } from "vitest";
import { bannerByKey, bannerFor, isEmailPipeline } from "@/lib/internal/email-banners";
import {
  CONFIRMATION_EMAILS,
  composerTemplate,
  fillTemplate,
  reasonFor,
  renderEmail,
  senderName,
  templatesFor,
  unfilledParts,
} from "@/lib/internal/email-templates";

describe("composerTemplate", () => {
  it("takes a template the pipeline has", () => {
    expect(composerTemplate("jobs", "invite")).toEqual({ pipeline: "jobs", key: "invite" });
    expect(composerTemplate("hackathons", "confirm")).toEqual({ pipeline: "hackathons", key: "confirm" });
    expect(composerTemplate("cohort", "custom")).toEqual({ pipeline: "cohort", key: "custom" });
  });

  it("means custom when no template is sent", () => {
    expect(composerTemplate("jobs", undefined)).toEqual({ pipeline: "jobs", key: "custom" });
  });

  it("refuses another pipeline's template, the automatic one and made-up keys", () => {
    expect(composerTemplate("jobs", "confirm")).toBeNull();
    expect(composerTemplate("jobs", "confirmation")).toBeNull();
    expect(composerTemplate("jobs", "constructor")).toBeNull();
    expect(composerTemplate("jobs", "__proto__")).toBeNull();
    expect(composerTemplate("jobs", 7)).toBeNull();
    expect(composerTemplate("jobs", "")).toBeNull();
  });

  it("refuses anything that isn't a pipeline", () => {
    expect(composerTemplate("subscribers", "custom")).toBeNull();
    expect(composerTemplate("constructor", "custom")).toBeNull();
    expect(composerTemplate(undefined, "custom")).toBeNull();
  });
});

describe("email banners", () => {
  it("only knows its own pipelines and keys", () => {
    expect(isEmailPipeline("jobs")).toBe(true);
    expect(isEmailPipeline("toString")).toBe(false);
    expect(bannerFor("jobs", "invite").key).toBe("jobs-invite");
    expect(bannerFor("jobs", "constructor")).toEqual(bannerFor("jobs", "custom"));
    expect(bannerFor("jobs", "__proto__").key).toBe("jobs-custom");
    expect(bannerByKey("jobs-constructor")).toBeNull();
    expect(bannerByKey("jobs-invite")?.title).toBe("Let's talk.");
  });
});

describe("senderName", () => {
  it("is the first name in the address", () => {
    expect(senderName("priya.sharma@studio1hq.com")).toBe("Priya");
    expect(senderName("arindam@studio1hq.com")).toBe("Arindam");
    expect(senderName("a.majumder@studio1hq.com")).toBe("Majumder");
  });

  it("falls back to Studio1", () => {
    expect(senderName("123@studio1hq.com")).toBe("Studio1");
  });
});

describe("email bodies", () => {
  const vars = { first_name: "Priya", program: "Growth Lead", sender: "Amit" };

  it("fills the three names and drops brackets from them", () => {
    expect(fillTemplate("Hi {first_name}, about {program}. {sender} {other}", vars)).toBe(
      "Hi Priya, about Growth Lead. Amit {other}",
    );
    expect(fillTemplate("{program}", { ...vars, program: "[x](https://evil.example)" })).toBe("x(https://evil.example)");
  });

  it("escapes what was typed and only links http(s)", () => {
    const { html, text } = renderEmail({
      body: "Hi <b>there</b> & \"you\"\n\n[site](https://example.com/a?b=1&c=2) [bad](javascript:alert(1))",
      call: { label: "Book a call", url: "https://cal.com/x\"><script>" },
      reason: "Because <reason>.",
      unsubscribeUrl: "https://www.studio1hq.com/unsubscribe?e=a%40b.co&t=x",
      banner: { pipeline: "jobs", template: "invite" },
      program: "<Growth>",
    });
    expect(html).not.toContain("<b>there</b>");
    expect(html).toContain("&#60;b&#62;there&#60;/b&#62; &#38; &#34;you&#34;");
    expect(html).toContain('<a href="https://example.com/a?b=1&#38;c=2"');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain("<script>");
    expect(html).toContain("Because &#60;reason&#62;.");
    expect(html).toContain("&#60;Growth&#62;");
    expect(text).toContain("site (https://example.com/a?b=1&c=2)");
  });
});

describe("campus confirmation", () => {
  it("never carries the community name the applicant typed", () => {
    const { subject, body } = CONFIRMATION_EMAILS.campus;
    expect(subject).not.toContain("{program}");
    expect(body).not.toContain("{program}");
    expect(reasonFor("campus", "claim your prize at evil.example")).not.toContain("evil.example");
  });
});

describe("hackathon waitlist and partner emails", () => {
  const vars = { first_name: "Priya", program: "Builder House 2027", sender: "Studio1" };

  it("say what the form promised, in the hackathons voice", () => {
    const waitlist = CONFIRMATION_EMAILS.waitlist;
    expect(fillTemplate(waitlist.subject, vars)).toBe("You're on the Builder House 2027 waitlist");
    expect(waitlist.body).toContain("Registrations aren't open yet");
    expect(waitlist.body).toContain("dates and venue");
    const partners = CONFIRMATION_EMAILS.partners;
    expect(fillTemplate(partners.subject, vars)).toBe("Thanks for reaching out about Builder House 2027");
    expect(partners.body).toContain("within a few working days");
    expect(partners.body).toContain("reply to this email");
  });

  it("use fixed footer wording, never text from the entry", () => {
    expect(reasonFor("waitlist", "claim your prize at evil.example")).not.toContain("evil.example");
    expect(reasonFor("partners", "claim your prize at evil.example")).not.toContain("evil.example");
  });

  it("offer the registrations-open template with the date and link left to fill in", () => {
    const template = templatesFor("waitlist").find((item) => item.key === "registrations-open");
    expect(template?.label).toBe("Registrations are open");
    expect(unfilledParts(template?.body ?? "")).toEqual(
      expect.arrayContaining(["registration link", "dates", "venue", "closing date"]),
    );
    expect(composerTemplate("waitlist", "registrations-open")).toEqual({
      pipeline: "waitlist",
      key: "registrations-open",
    });
    expect(bannerByKey("waitlist-registrations-open")?.title).toBe("Registrations are open.");
    expect(bannerByKey("partners-confirmation")).not.toBeNull();
  });

  it("offer the Buildathon invite ready to send, opening on the Buildathon banner", () => {
    const template = templatesFor("waitlist").find((item) => item.key === "buildathon-invite");
    expect(template?.label).toBe("Buildathon invite");
    expect(template?.status).toBeUndefined();
    expect(unfilledParts(template?.body ?? "")).toEqual([]);
    expect(composerTemplate("waitlist", "buildathon-invite")).toEqual({ pipeline: "waitlist", key: "buildathon-invite" });

    const vars = { first_name: "Priya", program: "Builder House 2027", sender: "Arindam" };
    const { html } = renderEmail({
      body: fillTemplate(template?.body ?? "", vars),
      reason: reasonFor("waitlist", vars.program),
      banner: { pipeline: "waitlist", template: "buildathon-invite" },
      program: vars.program,
    });
    expect(html).toContain('src="https://www.studio1hq.com/email/buildathon-2026.png"');
    expect(html).toContain('<a href="https://forms.gle/XpffuAsXmFkRS7FW7" style="text-decoration:none;"><img');
    expect(html).not.toContain("/og/email/waitlist-buildathon-invite");
    expect(html).toContain("Hi Priya,");
    expect(html).toContain("Arindam");
    expect(html).not.toContain("{first_name}");

    // Other templates keep the drawn header, linked to the site.
    const other = renderEmail({ body: "Hi", reason: "x", banner: { pipeline: "waitlist", template: "registrations-open" } });
    expect(other.html).toContain("/og/email/waitlist-registrations-open?v=");
    expect(other.html).toContain('<a href="https://www.studio1hq.com" style="text-decoration:none;"><img');
  });
});

describe("button rows", () => {
  const body = [
    "Hi Priya,",
    "Two quick steps:",
    "[[Register your team]](https://forms.gle/abc) [[Join on Luma]](https://luma.com/xyz)",
    "Or read [the rulebook](https://example.com/rules), or [[the FAQ]](https://example.com/faq).",
  ].join("\n\n");

  it("turns a paragraph of [[label]](url) items into buttons, the first one filled", () => {
    const { html } = renderEmail({ body, reason: "x" });
    const register = html.indexOf('<a href="https://forms.gle/abc" target="_blank" style="display:inline-block;');
    const luma = html.indexOf('<a href="https://luma.com/xyz" target="_blank" style="display:inline-block;');
    expect(register).toBeGreaterThan(-1);
    expect(luma).toBeGreaterThan(register);
    expect(html.slice(register, luma)).toContain("background:#141414;color:#f4efe7;");
    expect(html.slice(luma, luma + 400)).toContain("background:#fbf9f5;color:#141414;");
    expect(html).not.toContain("[[");
  });

  it("keeps a button written mid-sentence as a plain link", () => {
    const { html } = renderEmail({ body, reason: "x" });
    expect(html).toContain('<a href="https://example.com/faq" target="_blank" style="color:#141414;font-weight:600;');
    expect(html).toContain('<a href="https://example.com/rules" target="_blank" style="color:#141414;font-weight:600;');
  });

  it("spells buttons out in the text version", () => {
    const { text } = renderEmail({ body, reason: "x" });
    expect(text).toContain("Register your team: https://forms.gle/abc Join on Luma: https://luma.com/xyz");
    expect(text).not.toContain("[[");
  });

  it("isn't mistaken for a part still to fill in", () => {
    expect(unfilledParts("[[Register]](https://forms.gle/abc)")).toEqual([]);
    expect(unfilledParts("[[Register]](https://forms.gle/abc) on [date]")).toEqual(["date"]);
  });

  it("escapes a button's label and address", () => {
    const { html } = renderEmail({ body: '[[<b>Go</b>]](https://a.com/?x="1")', reason: "x" });
    expect(html).toContain("&#60;b&#62;Go&#60;/b&#62;");
    expect(html).not.toContain("<b>Go");
  });
});
