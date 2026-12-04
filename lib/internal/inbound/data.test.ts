import { beforeEach, describe, expect, it, vi } from "vitest";

// upsertLeadFromBooking with the database in memory: exactly which rows a
// booking is allowed to write, for a new company, an inbound one, and one
// that is not inbound.
vi.mock(
  "@/lib/supabase-server",
  async () => (await import("@/lib/internal/team/test-db")).fakeSupabase,
);
vi.mock("@/lib/internal/team/audit", () => ({ audit: vi.fn(async () => {}) }));

const { db } = await import("@/lib/internal/team/test-db");
const {
  agentActivity,
  agentSpend,
  createInboundLead,
  listInboundLeads,
  getInboundFile,
  heldMailCount,
  moveOrgToInbound,
  queueDueFollowUps,
  queueEvent,
  resolveHeldMail,
  setFileApproval,
  setLeadFollowUp,
  upsertLeadFromBooking,
} = await import("@/lib/internal/inbound/data");
const { audit } = await import("@/lib/internal/team/audit");
const { addDays, todayKey } = await import("@/lib/internal/community/schema");

const ORG = "11111111-1111-4111-8111-111111111111";
const booking = {
  trigger: "BOOKING_CREATED" as const,
  bookingUid: "u1",
  endTime: "2026-11-30T10:30:00Z",
  startTime: "2026-11-30T10:00:00Z",
  attendeeName: "Mallory",
  attendeeEmail: "mallory@prospect.example",
  companyName: "",
  answers: "hello",
};

const snapshot = (table: string) => structuredClone(db.rows(table));
const everything = () => ({
  orgs: snapshot("outreach_orgs"),
  contacts: snapshot("outreach_contacts"),
  events: snapshot("agent_events"),
});

beforeEach(() => db.reset());

describe("a booking and the company it names", () => {
  it("makes a new company, its contact and one lead_created event", async () => {
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({ ok: true, created: true, queued: true });
    const [org] = db.rows("outreach_orgs");
    expect(org).toMatchObject({
      domain: "prospect.example",
      stage: "call_booked",
      source: "inbound_call",
    });
    expect(db.rows("outreach_contacts")).toHaveLength(1);
    expect(db.rows("outreach_contacts")[0]).toMatchObject({
      org_id: org.id,
      email: "mallory@prospect.example",
      is_primary: true,
    });
    expect(db.rows("agent_events")).toHaveLength(1);
    expect(db.rows("agent_events")[0]).toMatchObject({
      org_id: org.id,
      kind: "lead_created",
    });
  });

  it("only moves the stage of an inbound company, and adds no contact", async () => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Prospect",
      domain: "prospect.example",
      stage: "lead",
      source: "inbound_email",
      kind: "client",
    });
    db.add("outreach_contacts", {
      org_id: ORG,
      email: "someone@prospect.example",
      name: "Someone",
    });
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({ ok: true, created: false, queued: true });
    expect(result).not.toHaveProperty("needsPerson");
    const after = everything();
    // The org changed in the stage and the audit columns, never the source.
    expect(after.orgs[0]).toMatchObject({
      stage: "call_booked",
      source: "inbound_email",
      name: "Prospect",
      domain: "prospect.example",
    });
    const {
      stage: _s,
      updated_by: _u,
      updated_at: _a,
      ...rest
    } = after.orgs[0];
    const { stage: _s0, ...restBefore } = before.orgs[0];
    expect(rest).toEqual(restBefore);
    expect(after.contacts).toEqual(before.contacts);
    expect(after.events).toHaveLength(1);
    expect(after.events[0]).toMatchObject({
      org_id: ORG,
      kind: "lead_created",
    });
  });

  it("queues lead_created once for an inbound company", async () => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Prospect",
      domain: "prospect.example",
      stage: "call_booked",
      source: "inbound_call",
    });
    await upsertLeadFromBooking(booking);
    const second = await upsertLeadFromBooking(booking);
    expect(second).toMatchObject({ ok: true, queued: false });
    expect(db.rows("agent_events")).toHaveLength(1);
  });

  it("adds no contact to an inbound company even for a new email at it", async () => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Prospect",
      domain: "prospect.example",
      stage: "replied",
      source: "inbound_email",
    });
    await upsertLeadFromBooking(booking);
    expect(db.rows("outreach_contacts")).toEqual([]);
  });

  for (const source of ["outbound", "client", "manual", null]) {
    it(`changes nothing for a company whose source is ${String(source)}, matched by its domain only`, async () => {
      db.add("outreach_orgs", {
        id: ORG,
        name: "Prospect",
        domain: "prospect.example",
        stage: "contacted",
        kind: "client",
        source,
      });
      const before = everything();
      const result = await upsertLeadFromBooking(booking);
      expect(result).toEqual({
        ok: true,
        orgId: ORG,
        created: false,
        queued: false,
        needsPerson: { orgId: ORG, orgName: "Prospect", movable: true },
      });
      // No org write (stage, source, anything), no contact, no event.
      expect(everything()).toEqual(before);
    });
  }

  it("treats a contact match on a company that isn't a client prospect the same way", async () => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Other Co",
      domain: "other.example",
      stage: "contacted",
      source: "outbound",
    });
    db.add("outreach_contacts", {
      org_id: ORG,
      email: "mallory@prospect.example",
      name: "Known",
    });
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({
      ok: true,
      queued: false,
      needsPerson: { orgId: ORG, orgName: "Other Co" },
    });
    expect(everything()).toEqual(before);
  });
});

const FOUNDER = { email: "arindam@studio1hq.com" };
const lead = {
  name: "Acme",
  website: "acme.example",
  source: "inbound_email",
  contactName: "Sam",
  contactEmail: "sam@acme.example",
  message: "We want a launch video",
  startAgent: true,
};

describe("adding a lead by hand", () => {
  it("adds the company, its contact and one lead_created event, and audits it", async () => {
    const result = await createInboundLead(lead, FOUNDER);
    expect(result).toMatchObject({ ok: true });
    const [org] = db.rows("outreach_orgs");
    expect(org).toMatchObject({
      name: "Acme",
      domain: "acme.example",
      website: "https://acme.example",
      source: "inbound_email",
      stage: "lead",
    });
    expect(org).not.toHaveProperty("est_value");
    expect(db.rows("outreach_contacts")[0]).toMatchObject({
      org_id: org.id,
      email: "sam@acme.example",
      is_primary: true,
    });
    expect(db.rows("agent_events")).toHaveLength(1);
    expect(db.rows("agent_events")[0]).toMatchObject({
      kind: "lead_created",
      created_by: "arindam@studio1hq.com",
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ area: "inbound", action: "added lead" }),
    );
  });

  it("does not queue the agent unless asked", async () => {
    await createInboundLead({ ...lead, startAgent: false }, FOUNDER);
    expect(db.rows("agent_events")).toEqual([]);
  });

  for (const source of ["outbound", "inbound_call"]) {
    it(`refuses a website whose domain belongs to a ${source} company, and names it`, async () => {
      db.add("outreach_orgs", {
        id: ORG,
        name: "Existing Co",
        domain: "acme.example",
        stage: "lead",
        source,
      });
      const before = everything();
      const result = await createInboundLead(
        { ...lead, website: "https://www.acme.example/about" },
        FOUNDER,
      );
      expect(result.ok).toBe(false);
      expect(result.message).toContain("Existing Co");
      expect(everything()).toEqual(before);
    });
  }

  it("refuses a missing name, a bad source, a bad website and a bad email", async () => {
    for (const bad of [
      { name: " " },
      { source: "outbound" },
      { website: "javascript:alert(1)" },
      { website: "ftp://acme.example" },
      { contactEmail: "not an email" },
    ]) {
      const result = await createInboundLead({ ...lead, ...bad }, FOUNDER);
      expect(result.ok).toBe(false);
    }
    expect(db.rows("outreach_orgs")).toEqual([]);
  });
});

describe("file approval", () => {
  const FILE = "22222222-2222-4222-8222-222222222222";
  beforeEach(() => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "A",
      source: "inbound_call",
      stage: "lead",
    });
    db.add("agent_files", {
      id: FILE,
      org_id: ORG,
      name: "brief.pdf",
      kind: "brief",
      approved_to_send: false,
    });
  });

  it("is refused for anyone but a founder", async () => {
    const result = await setFileApproval(FILE, true, {
      email: "intern@studio1hq.com",
    });
    expect(result.ok).toBe(false);
    expect(db.rows("agent_files")[0].approved_to_send).toBe(false);
  });

  it("approves, records who, and audits", async () => {
    expect(await setFileApproval(FILE, true, FOUNDER)).toMatchObject({
      ok: true,
    });
    expect(db.rows("agent_files")[0]).toMatchObject({
      approved_to_send: true,
      approved_by: "arindam@studio1hq.com",
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "approved file" }),
    );
    await setFileApproval(FILE, false, FOUNDER);
    expect(db.rows("agent_files")[0]).toMatchObject({
      approved_to_send: false,
      approved_by: null,
    });
  });

  it("does not reach a file of a lead that is not inbound", async () => {
    db.rows("outreach_orgs")[0].source = "outbound";
    expect(await getInboundFile(FILE)).toBeNull();
    expect((await setFileApproval(FILE, true, FOUNDER)).ok).toBe(false);
  });
});

describe("counts", () => {
  it("counts the last 7 days of queued, running and failed events", async () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const at = (days: number) =>
      new Date(now.getTime() - days * 86_400_000).toISOString();
    db.add("outreach_orgs", {
      id: ORG,
      name: "Acme",
      stage: "lead",
      source: "inbound_call",
      kind: "client",
    });
    const lead = { org_id: ORG, kind: "lead_created" };
    db.add(
      "agent_events",
      { ...lead, status: "queued", created_at: at(1) },
      { ...lead, status: "running", created_at: at(2) },
      { ...lead, status: "failed", created_at: at(3) },
      { ...lead, status: "failed", created_at: at(10) },
      { ...lead, status: "done", created_at: at(1) },
    );
    expect(await agentActivity(now)).toEqual({
      ok: true,
      value: { queued: 1, running: 1, failed: 1 },
    });
  });

  it("leaves the agent's work on Outreach prospects out of the status line", async () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const PROSPECT = "33333333-3333-4333-8333-333333333333";
    db.add(
      "outreach_orgs",
      {
        id: ORG,
        name: "Acme",
        stage: "lead",
        source: "inbound_call",
        kind: "client",
      },
      {
        id: PROSPECT,
        name: "Kestrel",
        stage: "contacted",
        source: "outbound",
        kind: "client",
        client_id: null,
      },
    );
    const at = new Date(now.getTime() - 86_400_000).toISOString();
    db.add(
      "agent_events",
      { org_id: ORG, kind: "ask", status: "running", created_at: at },
      // A prospect's own kinds, and anything on a company that isn't a lead.
      {
        org_id: PROSPECT,
        kind: "prospect_kit",
        status: "running",
        created_at: at,
      },
      {
        org_id: PROSPECT,
        kind: "signal_check",
        status: "queued",
        created_at: at,
      },
      {
        org_id: PROSPECT,
        kind: "signal_check",
        status: "failed",
        created_at: at,
      },
      {
        org_id: PROSPECT,
        kind: "lead_created",
        status: "failed",
        created_at: at,
      },
      // A prospect_kit left on a company that later moved to Inbound.
      { org_id: ORG, kind: "prospect_kit", status: "queued", created_at: at },
    );
    expect(await agentActivity(now)).toEqual({
      ok: true,
      value: { queued: 0, running: 1, failed: 0 },
    });
  });

  it("counts held mail waiting for a decision", async () => {
    db.add(
      "inbound_mail",
      { held: true, correction: "" },
      { held: true, correction: "lead" },
      { held: false, correction: "" },
    );
    expect(await heldMailCount()).toBe(1);
  });
});

describe("a person's decision on sorted mail", () => {
  const MAIL = "22222222-2222-4222-8222-222222222222";
  const PERSON = { email: "Arindam@studio1hq.com" };
  const held = {
    id: MAIL,
    from_address: "Sam@Acme.example",
    from_name: "Sam Rivera",
    subject: "Launch content",
    excerpt: "We want help with our launch.",
    sender_verified: true,
    status: "sorted",
    held: true,
    org_id: null,
    correction: "",
  };

  it("makes the lead and its contact from a held mail, ties the mail to it and starts nothing by default", async () => {
    db.add("inbound_mail", held);
    const result = await resolveHeldMail(MAIL, "lead", PERSON);
    expect(result).toMatchObject({ ok: true });
    const [org] = db.rows("outreach_orgs");
    expect(org).toMatchObject({
      domain: "acme.example",
      website: "https://acme.example",
      source: "inbound_email",
      stage: "lead",
      created_by: "arindam@studio1hq.com",
    });
    expect(db.rows("outreach_contacts")[0]).toMatchObject({
      org_id: org.id,
      name: "Sam Rivera",
      email: "sam@acme.example",
      is_primary: true,
    });
    expect(db.rows("inbound_mail")[0]).toMatchObject({
      held: false,
      correction: "lead",
      org_id: org.id,
      resolved_by: "arindam@studio1hq.com",
    });
    expect(db.rows("agent_events")).toEqual([]);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ area: "inbound", action: "resolved mail" }),
    );
  });

  it("starts the agent when the founders switched that on for mail", async () => {
    db.add("inbound_mail", held);
    db.add("agent_settings", {
      key: "auto_start",
      value: { booking: true, mail: true },
    });
    await resolveHeldMail(MAIL, "lead", PERSON);
    expect(db.rows("agent_events")).toHaveLength(1);
    expect(db.rows("agent_events")[0]).toMatchObject({
      kind: "lead_created",
      created_by: "arindam@studio1hq.com",
    });
  });

  it("never keeps the domain of a sender nobody verified", async () => {
    db.add("inbound_mail", { ...held, sender_verified: false });
    await resolveHeldMail(MAIL, "lead", PERSON);
    expect(db.rows("outreach_orgs")[0]).toMatchObject({
      name: "Sam Rivera",
      domain: null,
      website: null,
    });
  });

  it("ties the mail to an inbound lead that already has that domain, and changes nothing about it", async () => {
    db.add("inbound_mail", held);
    db.add("outreach_orgs", {
      id: ORG,
      name: "Acme",
      domain: "acme.example",
      stage: "call_booked",
      source: "inbound_call",
    });
    const before = snapshot("outreach_orgs");
    const result = await resolveHeldMail(MAIL, "lead", PERSON);
    expect(result).toMatchObject({ ok: true, id: ORG });
    expect(db.rows("outreach_orgs")).toEqual(before);
    expect(db.rows("outreach_contacts")).toEqual([]);
    expect(db.rows("agent_events")).toEqual([]);
    expect(db.rows("inbound_mail")[0]).toMatchObject({ org_id: ORG });
  });

  it("refuses a sender who belongs to an outreach prospect or a client, and writes nothing", async () => {
    db.add("inbound_mail", held);
    db.add("outreach_orgs", {
      id: ORG,
      name: "Acme",
      domain: "acme.example",
      stage: "lead",
      source: "outbound",
    });
    const before = { ...everything(), mail: snapshot("inbound_mail") };
    const result = await resolveHeldMail(MAIL, "lead", PERSON);
    expect(result.ok).toBe(false);
    expect({ ...everything(), mail: snapshot("inbound_mail") }).toEqual(before);
  });

  it("marks a held mail as not a lead without making anything", async () => {
    db.add("inbound_mail", held);
    expect(await resolveHeldMail(MAIL, "not_lead", PERSON)).toMatchObject({
      ok: true,
    });
    expect(db.rows("outreach_orgs")).toEqual([]);
    expect(db.rows("inbound_mail")[0]).toMatchObject({
      held: false,
      correction: "not_lead",
      org_id: null,
    });
  });

  it("lets a skipped mail be turned into a lead, and nothing else", async () => {
    db.add("inbound_mail", { ...held, held: false });
    expect((await resolveHeldMail(MAIL, "not_lead", PERSON)).ok).toBe(false);
    expect(db.rows("inbound_mail")[0]).toMatchObject({ correction: "" });
    expect((await resolveHeldMail(MAIL, "lead", PERSON)).ok).toBe(true);
    expect(db.rows("outreach_orgs")).toHaveLength(1);
    // A second click finds the mail already tied to its lead.
    expect((await resolveHeldMail(MAIL, "lead", PERSON)).ok).toBe(false);
    expect(db.rows("outreach_orgs")).toHaveLength(1);
  });

  describe("for the company a person named", () => {
    const gmail = {
      ...held,
      from_address: "sam.rivera@gmail.com",
      sender_verified: true,
    };

    it("makes that company the lead, with the sender as its contact", async () => {
      db.add("inbound_mail", gmail);
      const result = await resolveHeldMail(MAIL, "lead", PERSON, {
        name: " Orbit Labs ",
        website: "https://www.orbit.example/pricing",
      });
      expect(result).toMatchObject({ ok: true });
      const [org] = db.rows("outreach_orgs");
      expect(org).toMatchObject({
        name: "Orbit Labs",
        domain: "orbit.example",
        website: "https://orbit.example",
        source: "inbound_email",
        stage: "lead",
      });
      expect(db.rows("outreach_contacts")[0]).toMatchObject({
        org_id: org.id,
        email: "sam.rivera@gmail.com",
      });
      expect(db.rows("inbound_mail")[0]).toMatchObject({
        correction: "lead",
        org_id: org.id,
      });
    });

    it("names the company after its website when no name is given", async () => {
      db.add("inbound_mail", gmail);
      await resolveHeldMail(MAIL, "lead", PERSON, {
        name: "",
        website: "orbit-cloud.example",
      });
      expect(db.rows("outreach_orgs")[0]).toMatchObject({
        name: "Orbit Cloud",
        domain: "orbit-cloud.example",
      });
    });

    it("uses the named company even when the sender's own domain is another", async () => {
      db.add("inbound_mail", held);
      await resolveHeldMail(MAIL, "lead", PERSON, {
        name: "Orbit",
        website: "orbit.example",
      });
      expect(db.rows("outreach_orgs")[0]).toMatchObject({
        name: "Orbit",
        domain: "orbit.example",
      });
    });

    it("ties the mail to the inbound lead already using that website", async () => {
      db.add("inbound_mail", gmail);
      db.add("outreach_orgs", {
        id: ORG,
        name: "Orbit",
        domain: "orbit.example",
        stage: "lead",
        source: "inbound_email",
      });
      const result = await resolveHeldMail(MAIL, "lead", PERSON, {
        name: "Orbit",
        website: "orbit.example",
      });
      expect(result).toMatchObject({ ok: true, id: ORG });
      expect(db.rows("outreach_orgs")).toHaveLength(1);
      expect(db.rows("inbound_mail")[0]).toMatchObject({ org_id: ORG });
    });

    it("refuses a website that belongs to an outreach prospect or a client, and writes nothing", async () => {
      db.add("inbound_mail", gmail);
      db.add("outreach_orgs", {
        id: ORG,
        name: "Orbit",
        domain: "orbit.example",
        stage: "lead",
        source: "outbound",
      });
      const before = { ...everything(), mail: snapshot("inbound_mail") };
      const result = await resolveHeldMail(MAIL, "lead", PERSON, {
        name: "Orbit",
        website: "orbit.example",
      });
      expect(result.ok).toBe(false);
      expect({ ...everything(), mail: snapshot("inbound_mail") }).toEqual(
        before,
      );
    });

    for (const [website, why] of [
      ["gmail.com", "a mail provider"],
      ["not a website", "no host"],
      ["javascript://orbit.example", "another scheme"],
    ]) {
      it(`refuses ${why} as the website, and writes nothing`, async () => {
        db.add("inbound_mail", gmail);
        const before = { ...everything(), mail: snapshot("inbound_mail") };
        const result = await resolveHeldMail(MAIL, "lead", PERSON, {
          name: "Orbit",
          website,
        });
        expect(result.ok).toBe(false);
        expect({ ...everything(), mail: snapshot("inbound_mail") }).toEqual(
          before,
        );
      });
    }

    it("asks for a name or a website when both are empty", async () => {
      db.add("inbound_mail", gmail);
      const result = await resolveHeldMail(MAIL, "lead", PERSON, {
        name: " ",
        website: "",
      });
      expect(result).toMatchObject({ ok: false });
      expect(db.rows("outreach_orgs")).toEqual([]);
    });
  });

  it("leaves mail that isn't sorted yet alone", async () => {
    db.add("inbound_mail", { ...held, held: false, status: "new" });
    expect((await resolveHeldMail(MAIL, "lead", PERSON)).ok).toBe(false);
    expect(db.rows("outreach_orgs")).toEqual([]);
  });
});

describe("a person asking the agent for something", () => {
  const add = (source: string, stage = "call_booked") =>
    db.add("outreach_orgs", { id: ORG, name: "Acme", stage, source });

  for (const source of ["outbound", "referral", ""]) {
    it(`refuses a company that is not an inbound lead (source "${source}") and writes nothing`, async () => {
      add(source);
      const before = everything();
      for (const kind of ["lead_created", "proposal_sent", "lost"] as const) {
        const result = await queueEvent(
          ORG,
          kind,
          kind === "lost" ? { reason: "no budget" } : {},
          "sam@studio1hq.com",
        );
        expect(result.ok).toBe(false);
      }
      expect(everything()).toEqual(before);
    });
  }

  it("queues the event for an inbound lead and moves its stage", async () => {
    add("inbound_call");
    const result = await queueEvent(
      ORG,
      "proposal_sent",
      {},
      "sam@studio1hq.com",
    );
    expect(result.ok).toBe(true);
    expect(db.rows("agent_events")).toHaveLength(1);
    expect(db.rows("outreach_orgs")[0]).toMatchObject({ stage: "proposal" });
  });
});

/* ----------------------------------------- follow-ups, hand-off and spend */

const STAFF = { email: "sam@studio1hq.com" };

describe("the follow-up date on Proposal sent", () => {
  const add = (over: Record<string, unknown> = {}) =>
    db.add("outreach_orgs", {
      id: ORG,
      name: "Acme",
      stage: "call_booked",
      source: "inbound_call",
      follow_up_on: null,
      ...over,
    });

  it("is saved on the lead with the stage, and carried in the payload", async () => {
    add();
    const day = addDays(todayKey(), 5);
    const result = await queueEvent(
      ORG,
      "proposal_sent",
      { follow_up_on: day },
      STAFF.email,
    );
    expect(result.ok).toBe(true);
    expect(db.rows("outreach_orgs")[0]).toMatchObject({
      stage: "proposal",
      follow_up_on: day,
    });
    expect(db.rows("agent_events")[0].payload).toEqual({ follow_up_on: day });
  });

  it("clears an older date when left empty, and refuses a past one", async () => {
    add({ stage: "proposal", follow_up_on: "2026-01-01" });
    expect(
      (
        await queueEvent(
          ORG,
          "proposal_sent",
          { follow_up_on: addDays(todayKey(), -1) },
          STAFF.email,
        )
      ).ok,
    ).toBe(false);
    expect(db.rows("agent_events")).toHaveLength(0);
    await queueEvent(ORG, "proposal_sent", {}, STAFF.email);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
  });

  for (const kind of ["won", "lost"] as const) {
    it(`goes when the lead is marked ${kind}`, async () => {
      add({ stage: "proposal", follow_up_on: addDays(todayKey(), 3) });
      await queueEvent(
        ORG,
        kind,
        kind === "lost" ? { reason: "no budget" } : {},
        STAFF.email,
      );
      expect(db.rows("outreach_orgs")[0]).toMatchObject({
        stage: kind,
        follow_up_on: null,
      });
    });
  }

  it("goes when a reply is queued", async () => {
    add({ stage: "proposal", follow_up_on: addDays(todayKey(), 3) });
    await queueEvent(ORG, "reply_received", { message: "Thanks" }, "sorter");
    expect(db.rows("outreach_orgs")[0]).toMatchObject({
      stage: "proposal",
      follow_up_on: null,
    });
  });

  it("can be changed or cleared at Proposal only, and is audited", async () => {
    add({ stage: "proposal", follow_up_on: addDays(todayKey(), 3) });
    vi.mocked(audit).mockClear();
    const day = addDays(todayKey(), 10);
    expect((await setLeadFollowUp(ORG, day, STAFF)).ok).toBe(true);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBe(day);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        area: "inbound",
        action: "set follow-up",
        subject: ORG,
      }),
    );
    expect((await setLeadFollowUp(ORG, "", STAFF)).ok).toBe(true);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
    expect((await setLeadFollowUp(ORG, "2020-01-01", STAFF)).ok).toBe(false);
    db.rows("outreach_orgs")[0].stage = "call_booked";
    expect((await setLeadFollowUp(ORG, day, STAFF)).ok).toBe(false);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
  });

  it("is never set on a company that isn't inbound", async () => {
    add({ stage: "proposal", source: "outbound" });
    const result = await setLeadFollowUp(ORG, addDays(todayKey(), 2), STAFF);
    expect(result.ok).toBe(false);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
  });
});

describe("the daily follow-up job", () => {
  const NOW = new Date("2026-11-30T05:00:00Z");
  const TODAY = "2026-11-30";
  const due = (id: string, over: Record<string, unknown> = {}) =>
    db.add("outreach_orgs", {
      id,
      name: `Lead ${id.slice(0, 4)}`,
      stage: "proposal",
      source: "inbound_email",
      follow_up_on: TODAY,
      ...over,
    });
  const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

  const sent = (org_id: string, created_at = "2026-11-25T10:00:00Z") =>
    db.add("agent_events", {
      org_id,
      kind: "proposal_sent",
      status: "done",
      created_at,
    });

  it("queues one follow-up per due lead, clears its date, and does nothing the second time", async () => {
    due(A);
    due(B, { follow_up_on: "2026-12-01" });
    sent(A);
    sent(B);
    const first = await queueDueFollowUps(NOW);
    expect(first).toMatchObject({ ok: true, cleared: 0, failed: 0 });
    expect(first.ok && first.queued).toEqual([{ id: A, name: "Lead aaaa" }]);
    const queued = () =>
      db.rows("agent_events").filter((row) => row.kind === "follow_up_due");
    expect(queued()).toHaveLength(1);
    expect(queued()[0]).toMatchObject({
      org_id: A,
      kind: "follow_up_due",
      status: "queued",
      created_by: "cron:follow-up",
      payload: { due_on: TODAY },
    });
    const [a, b] = db.rows("outreach_orgs");
    expect(a.follow_up_on).toBeNull();
    expect(a.stage).toBe("proposal");
    expect(b.follow_up_on).toBe("2026-12-01");

    const second = await queueDueFollowUps(NOW);
    expect(second.ok && second.queued).toEqual([]);
    expect(queued()).toHaveLength(1);
  });

  it("clears the date without a follow-up when they replied by mail the sorter only filed", async () => {
    due(A);
    sent(A);
    db.add(
      "inbound_mail",
      {
        org_id: A,
        received_at: "2026-11-20T10:00:00Z",
        label: "lead",
      },
      {
        org_id: A,
        received_at: "2026-11-26T10:00:00Z",
        label: "auto_reply",
      },
    );
    // Only mail before the proposal and an auto-reply: still due.
    const first = await queueDueFollowUps(NOW);
    expect(first.ok && first.queued.map((lead) => lead.id)).toEqual([A]);

    db.reset();
    due(A);
    sent(A);
    db.add("inbound_mail", {
      org_id: A,
      received_at: "2026-11-27T10:00:00Z",
      label: "existing_lead",
    });
    const run = await queueDueFollowUps(NOW);
    expect(run).toMatchObject({ ok: true, queued: [], cleared: 1 });
    expect(
      db.rows("agent_events").filter((row) => row.kind === "follow_up_due"),
    ).toHaveLength(0);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
  });

  it("leaves a date with no proposal behind it alone, and queues nothing", async () => {
    due(A, { follow_up_on: "2026-11-01" });
    const run = await queueDueFollowUps(NOW);
    expect(run).toMatchObject({ ok: true, queued: [], skipped: 1 });
    expect(db.rows("agent_events")).toHaveLength(0);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBe("2026-11-01");
  });

  it("queues a date a person set at Proposal even with no proposal on file", async () => {
    due(A);
    db.add("team_audit", {
      area: "inbound",
      action: "set follow-up",
      subject: A,
      created_at: "2026-11-28T09:00:00Z",
    });
    const run = await queueDueFollowUps(NOW);
    expect(run.ok && run.queued.map((lead) => lead.id)).toEqual([A]);
  });

  it("leaves a lead whose follow-up is already queued or running, date and all", async () => {
    due(A, { follow_up_on: "2026-11-28" });
    sent(A);
    db.add("agent_events", {
      org_id: A,
      kind: "follow_up_due",
      status: "running",
      created_at: "2026-11-29T22:00:00Z",
    });
    const run = await queueDueFollowUps(NOW);
    expect(run).toMatchObject({ ok: true, queued: [], skipped: 1 });
    expect(db.rows("agent_events")).toHaveLength(2);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBe("2026-11-28");
  });

  it("clears the date without a follow-up when they replied after the proposal", async () => {
    due(A);
    db.add(
      "agent_events",
      {
        org_id: A,
        kind: "proposal_sent",
        status: "done",
        created_at: "2026-11-25T10:00:00Z",
      },
      {
        org_id: A,
        kind: "reply_received",
        status: "done",
        created_at: "2026-11-27T10:00:00Z",
      },
    );
    const run = await queueDueFollowUps(NOW);
    expect(run).toMatchObject({ ok: true, queued: [], cleared: 1 });
    expect(db.rows("agent_events")).toHaveLength(2);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBeNull();
  });

  it("still queues it when a person set the date again after the reply", async () => {
    due(A);
    db.add(
      "agent_events",
      {
        org_id: A,
        kind: "proposal_sent",
        status: "done",
        created_at: "2026-11-25T10:00:00Z",
      },
      {
        org_id: A,
        kind: "reply_received",
        status: "done",
        created_at: "2026-11-27T10:00:00Z",
      },
    );
    db.add("team_audit", {
      area: "inbound",
      action: "set follow-up",
      subject: A,
      created_at: "2026-11-28T09:00:00Z",
    });
    const run = await queueDueFollowUps(NOW);
    expect(run.ok && run.queued.map((lead) => lead.id)).toEqual([A]);
  });

  it("never touches a company that isn't inbound or isn't at Proposal", async () => {
    due(A, { source: "outbound" });
    due(B, { stage: "call_booked" });
    const before = structuredClone(db.rows("outreach_orgs"));
    const run = await queueDueFollowUps(NOW);
    expect(run.ok && run.queued).toEqual([]);
    expect(db.rows("agent_events")).toHaveLength(0);
    expect(db.rows("outreach_orgs")).toEqual(before);
  });

  it("fails as a whole, changing nothing, when the leads can't be read", async () => {
    due(A);
    db.fail("outreach_orgs");
    expect((await queueDueFollowUps(NOW)).ok).toBe(false);
    db.fail("outreach_orgs", false);
    expect(db.rows("outreach_orgs")[0].follow_up_on).toBe(TODAY);
    expect(db.rows("agent_events")).toHaveLength(0);
  });
});

describe("an Outreach prospect booking a call", () => {
  const prospect = (over: Record<string, unknown> = {}) => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Prospect",
      domain: "prospect.example",
      website: "https://prospect.example",
      kind: "client",
      stage: "contacted",
      source: "outbound",
      owner: "amitesh@studio1hq.com",
      client_id: null,
      tags: ["devtools"],
      follow_up_on: "2026-11-01",
      ...over,
    });
    db.add("outreach_contacts", {
      org_id: ORG,
      email: "mallory@prospect.example",
      name: "Mallory",
    });
  };

  /** The founders' switch: a booking moves a prospect only while it is on. */
  const moveSwitch = (on: boolean, booking = true) =>
    db.add("agent_settings", {
      key: "auto_start",
      value: { booking, mail: false, outreach_move: on },
    });

  beforeEach(() => {
    vi.mocked(audit).mockClear();
    moveSwitch(true);
  });

  it("moves nothing while the founders' switch is off, and asks who it is", async () => {
    db.rows("agent_settings").length = 0;
    for (const stored of [false, null]) {
      if (stored === false) moveSwitch(false);
      prospect();
      const before = everything();
      const result = await upsertLeadFromBooking(booking);
      expect(result).toEqual({
        ok: true,
        orgId: ORG,
        created: false,
        queued: false,
        needsPerson: { orgId: ORG, orgName: "Prospect", movable: true },
      });
      expect(everything()).toEqual(before);
      expect(audit).not.toHaveBeenCalled();
      db.reset();
    }
  });

  it("moves nothing when the settings can't be read", async () => {
    prospect();
    db.fail("agent_settings");
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    db.fail("agent_settings", false);
    expect(result).toMatchObject({
      ok: true,
      queued: false,
      needsPerson: { orgId: ORG, movable: true },
    });
    expect(result).not.toHaveProperty("movedFromOutreach");
    expect(everything()).toEqual(before);
    expect(audit).not.toHaveBeenCalled();
  });

  it("moves into Inbound when the booker is exactly one of its contacts", async () => {
    prospect();
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    expect(result).toEqual({
      ok: true,
      orgId: ORG,
      created: false,
      queued: true,
      movedFromOutreach: { orgId: ORG, orgName: "Prospect" },
    });
    const after = everything();
    expect(after.orgs[0]).toMatchObject({
      source: "inbound_call",
      stage: "call_booked",
      tags: ["devtools", "from-outreach"],
      // Outreach's own reminder date goes: it isn't a proposal's follow-up.
      follow_up_on: null,
      updated_by: "webhook:cal",
    });
    // Nothing else about the company changes, and no contact is added.
    const {
      source: _s,
      stage: _st,
      tags: _t,
      follow_up_on: _f,
      updated_by: _u,
      updated_at: _a,
      ...rest
    } = after.orgs[0];
    const {
      source: _s0,
      stage: _st0,
      tags: _t0,
      follow_up_on: _f0,
      ...restBefore
    } = before.orgs[0];
    expect(rest).toEqual(restBefore);
    expect(after.contacts).toEqual(before.contacts);
    expect(after.events).toHaveLength(1);
    expect(after.events[0]).toMatchObject({
      org_id: ORG,
      kind: "lead_created",
      created_by: "webhook:cal",
      payload: expect.objectContaining({
        source: "inbound_call",
        call_at: booking.startTime,
      }),
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "webhook:cal",
        area: "inbound",
        action: "moved from outreach",
        subject: ORG,
        detail: expect.objectContaining({
          from_source: "outbound",
          from_stage: "contacted",
        }),
      }),
    );
  });

  it("moves but waits for a person when bookings don't start the agent", async () => {
    prospect({ stage: "not_now" });
    db.rows("agent_settings").length = 0;
    moveSwitch(true, false);
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({ ok: true, queued: false });
    expect(result.ok && result.movedFromOutreach).toBeTruthy();
    expect(db.rows("agent_events")).toHaveLength(0);
    expect(db.rows("outreach_orgs")[0].stage).toBe("call_booked");
  });

  it("changes nothing when the address is a contact on two companies", async () => {
    prospect();
    const OTHER = "33333333-3333-4333-8333-333333333333";
    db.add("outreach_orgs", {
      id: OTHER,
      name: "Other Co",
      domain: "other.example",
      kind: "client",
      stage: "lead",
      source: "outbound",
      client_id: null,
    });
    db.add("outreach_contacts", {
      org_id: OTHER,
      email: "mallory@prospect.example",
      name: "Mallory again",
      created_at: "2099-01-01T00:00:00Z",
    });
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({
      ok: true,
      queued: false,
      needsPerson: { orgId: ORG, movable: true },
    });
    expect(everything()).toEqual(before);
  });

  it("still moves when the address is on the same company twice", async () => {
    prospect();
    db.add("outreach_contacts", {
      org_id: ORG,
      email: "mallory@prospect.example",
      name: "Mallory (copy)",
    });
    const result = await upsertLeadFromBooking(booking);
    expect(result.ok && result.movedFromOutreach).toEqual({
      orgId: ORG,
      orgName: "Prospect",
    });
  });

  it("keeps the move and its notice when starting the agent fails afterwards", async () => {
    prospect();
    db.fail("agent_events");
    const result = await upsertLeadFromBooking(booking);
    db.fail("agent_events", false);
    expect(result).toEqual({
      ok: true,
      orgId: ORG,
      created: false,
      queued: false,
      movedFromOutreach: { orgId: ORG, orgName: "Prospect" },
    });
    expect(db.rows("outreach_orgs")[0]).toMatchObject({
      source: "inbound_call",
      stage: "call_booked",
    });
  });

  it("changes nothing when only the domain matched", async () => {
    prospect();
    db.rows("outreach_contacts")[0].email = "someone-else@prospect.example";
    const before = everything();
    const result = await upsertLeadFromBooking(booking);
    expect(result).toMatchObject({
      ok: true,
      queued: false,
      needsPerson: { orgId: ORG, orgName: "Prospect", movable: true },
    });
    expect(result).not.toHaveProperty("movedFromOutreach");
    expect(everything()).toEqual(before);
    expect(audit).not.toHaveBeenCalled();
  });

  const unmoved: [string, Record<string, unknown>, boolean][] = [
    ["a client", { client_id: "c1" }, false],
    ["won", { stage: "won" }, false],
    ["lost", { stage: "lost" }, false],
    ["at call booked in Outreach", { stage: "call_booked" }, true],
    ["at proposal in Outreach", { stage: "proposal" }, true],
    ["an influencer, not a client prospect", { kind: "influencer" }, false],
  ];
  for (const [what, over, movable] of unmoved) {
    it(`changes nothing for a contact's booking when the company is ${what}`, async () => {
      prospect(over);
      const before = everything();
      const result = await upsertLeadFromBooking(booking);
      expect(result).toMatchObject({
        ok: true,
        queued: false,
        needsPerson: { orgId: ORG, movable },
      });
      expect(everything()).toEqual(before);
    });
  }
});

describe("moving a company into Inbound by hand", () => {
  const add = (over: Record<string, unknown> = {}) =>
    db.add("outreach_orgs", {
      id: ORG,
      name: "Prospect",
      kind: "client",
      stage: "contacted",
      source: "referral",
      client_id: null,
      tags: [],
      follow_up_on: "2026-11-01",
      ...over,
    });

  beforeEach(() => vi.mocked(audit).mockClear());

  it("moves an open prospect in as a lead, tags it and audits it", async () => {
    add();
    const result = await moveOrgToInbound(ORG, STAFF);
    expect(result).toMatchObject({ ok: true, id: ORG });
    expect(db.rows("outreach_orgs")[0]).toMatchObject({
      source: "inbound_call",
      stage: "lead",
      tags: ["from-outreach"],
      follow_up_on: null,
      updated_by: STAFF.email,
    });
    expect(db.rows("agent_events")).toHaveLength(0);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: STAFF.email,
        area: "inbound",
        action: "moved to inbound",
        subject: ORG,
        detail: {
          from_source: "referral",
          from_stage: "contacted",
          stage_after: "lead",
        },
      }),
    );
  });

  it("keeps a stage Inbound has", async () => {
    add({ stage: "proposal" });
    await moveOrgToInbound(ORG, STAFF);
    expect(db.rows("outreach_orgs")[0].stage).toBe("proposal");
  });

  const refused: [string, Record<string, unknown>][] = [
    ["a client", { client_id: "c1" }],
    ["won", { stage: "won" }],
    ["lost", { stage: "lost" }],
    ["already inbound", { source: "inbound_email", stage: "lead" }],
    ["an influencer", { kind: "influencer" }],
    ["a partner", { kind: "partner" }],
    ["of no kind", { kind: null }],
  ];
  for (const [what, over] of refused) {
    it(`refuses a company that is ${what}, and changes nothing`, async () => {
      add(over);
      const before = structuredClone(db.rows("outreach_orgs"));
      expect((await moveOrgToInbound(ORG, STAFF)).ok).toBe(false);
      expect(db.rows("outreach_orgs")).toEqual(before);
      expect(audit).not.toHaveBeenCalled();
    });
  }

  it("refuses an id that isn't there", async () => {
    expect((await moveOrgToInbound(ORG, STAFF)).ok).toBe(false);
    expect((await moveOrgToInbound("nope", STAFF)).ok).toBe(false);
  });
});

describe("what the agent spent", () => {
  const OTHER = "22222222-2222-4222-8222-222222222222";
  const NOW = new Date("2026-11-30T05:00:00Z");

  it("adds this month's known dollars, counts search calls, and one lead's all time", async () => {
    db.add(
      "agent_usage",
      {
        org_id: ORG,
        source: "model",
        provider: "",
        calls: 3,
        usd: 0.8,
        created_at: "2026-11-10T00:00:00Z",
      },
      {
        org_id: ORG,
        source: "search",
        provider: "olostep",
        calls: 12,
        usd: null,
        created_at: "2026-11-10T00:00:00Z",
      },
      {
        org_id: ORG,
        source: "model",
        provider: "",
        calls: 3,
        usd: 1.5,
        created_at: "2026-10-20T00:00:00Z",
      },
      {
        org_id: OTHER,
        source: "model",
        provider: "",
        calls: 1,
        usd: "0.25",
        created_at: "2026-11-29T00:00:00Z",
      },
    );
    expect(await agentSpend({ orgId: ORG, now: NOW })).toEqual({
      monthUsd: 1.05,
      searchCalls: [{ provider: "olostep", calls: 12 }],
      leadUsd: 2.3,
      monthPartial: false,
      leadPartial: false,
    });
  });

  it("reads every page, and says when it stopped short", async () => {
    for (let n = 0; n < 5; n += 1)
      db.add("agent_usage", {
        id: `00000000-0000-4000-8000-00000000000${n}`,
        org_id: ORG,
        source: "model",
        provider: "",
        calls: 1,
        usd: 1,
        created_at: "2026-11-10T00:00:00Z",
      });
    // Pages of 2: three pages hold all five.
    expect(
      await agentSpend({ orgId: ORG, now: NOW, pageSize: 2, maxPages: 3 }),
    ).toMatchObject({
      monthUsd: 5,
      leadUsd: 5,
      monthPartial: false,
      leadPartial: false,
    });
    // Two pages of 2: four rows read, and the totals say so.
    expect(
      await agentSpend({ orgId: ORG, now: NOW, pageSize: 2, maxPages: 2 }),
    ).toMatchObject({
      monthUsd: 4,
      leadUsd: 4,
      monthPartial: true,
      leadPartial: true,
    });
  });

  it("says nothing is recorded, not zero, before anything is", async () => {
    expect(await agentSpend({ orgId: ORG, now: NOW })).toEqual({
      monthUsd: null,
      searchCalls: [],
      leadUsd: null,
      monthPartial: false,
      leadPartial: false,
    });
  });

  it("is null when it can't be read", async () => {
    db.fail("agent_usage");
    expect(await agentSpend({ now: NOW })).toBeNull();
  });
});

describe("the board's status for a lead", () => {
  it("never comes from a lookup of the company", async () => {
    db.add("outreach_orgs", {
      id: ORG,
      name: "Acme",
      stage: "call_booked",
      source: "inbound_call",
    });
    db.add(
      "agent_events",
      {
        org_id: ORG,
        kind: "lead_created",
        status: "done",
        created_at: "2026-11-27T10:00:00Z",
        waiting_items: ["Pilot price"],
      },
      {
        org_id: ORG,
        kind: "refresh_profile",
        status: "failed",
        error: "enrichment is switched off",
        created_at: "2026-11-28T10:00:00Z",
      },
    );
    const cards = await listInboundLeads();
    expect(cards.ok && cards.value[0].latest).toMatchObject({
      kind: "lead_created",
      status: "done",
      waiting: 1,
    });
  });
});

/* The GTM layer: the agent works on Outreach prospects too. None of that
   may show on the Inbound board, its status line, My day or a lead. */

describe("prospect events stay out of Inbound", () => {
  const PROSPECT = "44444444-4444-4444-8444-444444444444";
  beforeEach(() => {
    db.add(
      "outreach_orgs",
      {
        id: ORG,
        name: "Acme",
        stage: "lead",
        source: "inbound_call",
        kind: "client",
      },
      {
        id: PROSPECT,
        name: "Kestrel",
        stage: "lead",
        source: "outbound",
        kind: "client",
        client_id: null,
      },
    );
  });

  it("never lists a prospect, and never takes a prospect event for a lead's status", async () => {
    db.add(
      "agent_events",
      {
        org_id: ORG,
        kind: "lead_created",
        status: "done",
        created_at: "2026-11-27T10:00:00Z",
        waiting_items: ["Pilot price"],
      },
      // Newer, but a prospect's kind: left on the company from its Outreach days.
      {
        org_id: ORG,
        kind: "prospect_kit",
        status: "failed",
        error: "boom",
        created_at: "2026-11-29T10:00:00Z",
      },
      {
        org_id: PROSPECT,
        kind: "prospect_kit",
        status: "done",
        created_at: "2026-11-28T10:00:00Z",
        waiting_items: ["Who to write to"],
      },
    );
    const cards = await listInboundLeads();
    expect(cards.ok).toBe(true);
    if (!cards.ok) return;
    expect(cards.value.map((card) => card.org.id)).toEqual([ORG]);
    expect(cards.value[0].latest).toMatchObject({
      kind: "lead_created",
      waiting: 1,
    });
  });

  it("keeps a prospect's kinds off a lead's own page", async () => {
    const { getInboundLead } = await import("@/lib/internal/inbound/data");
    db.add(
      "agent_events",
      { org_id: ORG, kind: "lead_created", status: "done" },
      { org_id: ORG, kind: "prospect_kit", status: "done" },
      { org_id: ORG, kind: "signal_check", status: "queued" },
    );
    const lead = await getInboundLead(ORG);
    expect(
      lead && lead !== "error" && lead.events.map((event) => event.kind),
    ).toEqual(["lead_created"]);
    expect(await getInboundLead(PROSPECT)).toBeNull();
  });

  it("keeps My day's waiting leads to leads", async () => {
    const { waitingLeads } = await import("@/lib/internal/inbound/my-day");
    db.add("agent_events", {
      org_id: PROSPECT,
      kind: "prospect_kit",
      status: "done",
      created_at: "2026-11-28T10:00:00Z",
      waiting_items: ["Who to write to"],
    });
    expect(await waitingLeads()).toBeNull();
  });

  it("puts the worker's fit on a lead's card, and a missing fit table changes nothing else", async () => {
    db.add("agent_fit", {
      org_id: ORG,
      level: "strong",
      reasons: ["Raised a seed in October", 7],
      checked_at: "2026-11-30T10:00:00Z",
    });
    const cards = await listInboundLeads();
    expect(cards.ok && cards.value[0].fit).toEqual({
      level: "strong",
      reasons: ["Raised a seed in October"],
      checked_at: "2026-11-30T10:00:00Z",
    });
    db.fail("agent_fit");
    const again = await listInboundLeads();
    expect(again.ok && again.value[0].fit).toBeNull();
  });

  it("refuses a prospect's kinds, and any lead kind for a prospect, whoever asks", async () => {
    for (const kind of ["prospect_kit", "signal_check"] as const) {
      const result = await queueEvent(ORG, kind, {}, FOUNDER.email);
      expect(result.ok).toBe(false);
    }
    for (const by of [FOUNDER.email, "webhook:cal", "cron:follow-up"]) {
      const result = await queueEvent(PROSPECT, "lead_created", {}, by);
      expect(result.ok).toBe(false);
    }
    expect(db.rows("agent_events")).toEqual([]);
  });

  it("opens and approves a prospect's one-pager, and only a lead's file through Inbound", async () => {
    const { getProspectFile } = await import("@/lib/internal/inbound/data");
    const FILE = "55555555-5555-4555-8555-555555555555";
    const KIT = "66666666-6666-4666-8666-666666666666";
    db.add("agent_events", {
      id: KIT,
      org_id: PROSPECT,
      kind: "prospect_kit",
      status: "done",
    });
    db.add("agent_files", {
      id: FILE,
      org_id: PROSPECT,
      event_id: KIT,
      name: "one-pager.pdf",
      kind: "one_pager",
      approved_to_send: false,
    });
    expect(await getInboundFile(FILE)).toBeNull();
    expect(await getProspectFile(FILE)).toMatchObject({
      id: FILE,
      kind: "one_pager",
    });
    expect(await setFileApproval(FILE, true, FOUNDER)).toMatchObject({
      ok: true,
    });
    expect(db.rows("agent_files")[0].approved_to_send).toBe(true);
    // A partner or a client is neither a lead nor a prospect.
    db.rows("outreach_orgs")[1].kind = "partner";
    expect(await getProspectFile(FILE)).toBeNull();
    expect((await setFileApproval(FILE, false, FOUNDER)).ok).toBe(false);
  });

  it("never opens a file a prospect's own runs didn't make, whatever its row says now", async () => {
    const { getProspectFile, prospectFileIds } =
      await import("@/lib/internal/inbound/data");
    const LEAD_RUN = "77777777-7777-4777-8777-777777777777";
    const OTHER_KIT = "88888888-8888-4888-8888-888888888888";
    db.add(
      "agent_events",
      // A lead's run on this company (say its source was changed by hand).
      { id: LEAD_RUN, org_id: PROSPECT, kind: "follow_up_due", status: "done" },
      // Another company's prospect kit.
      { id: OTHER_KIT, org_id: ORG, kind: "prospect_kit", status: "done" },
    );
    const files = [
      { id: "aaaaaaaa-0000-4000-8000-000000000001", event_id: LEAD_RUN },
      { id: "aaaaaaaa-0000-4000-8000-000000000002", event_id: null },
      { id: "aaaaaaaa-0000-4000-8000-000000000003", event_id: OTHER_KIT },
    ];
    for (const file of files)
      db.add("agent_files", {
        ...file,
        org_id: PROSPECT,
        name: "proposal.pdf",
        kind: "proposal",
      });
    for (const file of files) {
      expect(await getProspectFile(file.id)).toBeNull();
      expect((await setFileApproval(file.id, true, FOUNDER)).ok).toBe(false);
    }
    expect([
      ...((await prospectFileIds(PROSPECT, files)) ?? ["error"]),
    ]).toEqual([]);
  });

  it("takes a company moved to Inbound off the watch list", async () => {
    db.rows("outreach_orgs")[1].watch = true;
    const result = await moveOrgToInbound(PROSPECT, FOUNDER);
    expect(result).toMatchObject({ ok: true });
    expect(db.rows("outreach_orgs")[1]).toMatchObject({
      source: "inbound_call",
      watch: false,
    });
  });

  it("counts a lead's events past the first 1,000 companies", async () => {
    const now = new Date("2026-11-27T12:00:00Z");
    for (let n = 0; n < 1000; n += 1)
      db.add("outreach_orgs", {
        id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
        name: `Filler ${n}`,
        stage: "lead",
        source: "inbound_email",
        kind: "client",
      });
    const LAST = "ffffffff-ffff-4fff-8fff-ffffffffffff";
    db.add("outreach_orgs", {
      id: LAST,
      name: "Last",
      stage: "lead",
      source: "inbound_call",
      kind: "client",
    });
    db.add("agent_events", {
      org_id: LAST,
      kind: "ask",
      status: "running",
      created_at: new Date(now.getTime() - 3_600_000).toISOString(),
    });
    expect(await agentActivity(now)).toEqual({
      ok: true,
      value: { queued: 0, running: 1, failed: 0 },
    });
  });
});
