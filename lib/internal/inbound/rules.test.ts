import { describe, expect, it } from "vitest";
import {
  FROM_OUTREACH_TAG,
  bookingHandsOff,
  boardColumn,
  bookingMovesStage,
  canMoveToInbound,
  canQueue,
  checkFollowUpDate,
  cleanMail,
  clearsFollowUp,
  companyDomainFromEmail,
  defaultFollowUp,
  followUpSince,
  guessFromReason,
  headerValue,
  inboundStageFor,
  isFollowUpDue,
  isInboundLead,
  isSideRun,
  keptHeaders,
  mailReplies,
  mailCutoff,
  nameFromDomain,
  oneLineText,
  planFollowUps,
  plainText,
  queueableEvents,
  repliedSince,
  threadIdFor,
  validatePayload,
  stageAfter,
  withAsker,
  withTag,
  validateSetting,
  visibleColumns,
  type FollowUpEvent,
  type FollowUpLead,
} from "@/lib/internal/inbound/rules";
import {
  DEFAULT_SETTINGS,
  toAgentSettings,
  toLeadOrg,
} from "@/lib/internal/inbound/schema";

const at = (n: number) => `2026-11-2${n}T10:00:00Z`;

describe("which leads are inbound", () => {
  it("needs an inbound source and an inbound stage", () => {
    expect(
      isInboundLead({ source: "inbound_call", stage: "call_booked" }),
    ).toBe(true);
    expect(isInboundLead({ source: "inbound_email", stage: "lead" })).toBe(
      true,
    );
    expect(isInboundLead({ source: "outbound", stage: "call_booked" })).toBe(
      false,
    );
    expect(isInboundLead({ source: "inbound_call", stage: "not_now" })).toBe(
      false,
    );
  });

  it("moves to call booked only from early stages", () => {
    expect(bookingMovesStage("lead")).toBe(true);
    expect(bookingMovesStage("call_booked")).toBe(true);
    expect(bookingMovesStage("proposal")).toBe(false);
    expect(bookingMovesStage("won")).toBe(false);
    expect(bookingMovesStage("lost")).toBe(false);
  });
});

describe("boardColumn", () => {
  it("follows the stage for proposal, won and lost", () => {
    expect(boardColumn("proposal", [])).toBe("proposal");
    expect(
      boardColumn("won", [
        { kind: "lead_created", status: "done", created_at: at(1) },
      ]),
    ).toBe("won");
    expect(boardColumn("lost", [])).toBe("lost");
  });

  it("is New until the first brief is done", () => {
    expect(boardColumn("call_booked", [])).toBe("new");
    expect(
      boardColumn("call_booked", [
        { kind: "lead_created", status: "queued", created_at: at(1) },
      ]),
    ).toBe("new");
    expect(
      boardColumn("call_booked", [
        { kind: "lead_created", status: "running", created_at: at(1) },
      ]),
    ).toBe("new");
    expect(
      boardColumn("call_booked", [
        { kind: "lead_created", status: "failed", created_at: at(1) },
      ]),
    ).toBe("new");
  });

  it("is Brief ready once the first brief is done", () => {
    expect(
      boardColumn("call_booked", [
        { kind: "lead_created", status: "done", created_at: at(1) },
      ]),
    ).toBe("brief_ready");
  });

  it("is Call done once notes or answers are in, whatever the agent has finished", () => {
    const events = [
      {
        kind: "lead_created" as const,
        status: "done" as const,
        created_at: at(1),
      },
      {
        kind: "call_notes_added" as const,
        status: "queued" as const,
        created_at: at(2),
      },
    ];
    expect(boardColumn("call_booked", events)).toBe("call_done");
    expect(
      boardColumn("replied", [
        ...events,
        { kind: "founder_answers", status: "done", created_at: at(3) },
      ]),
    ).toBe("call_done");
  });

  it("is not moved by replies, and uses the newest step", () => {
    const events = [
      {
        kind: "lead_created" as const,
        status: "done" as const,
        created_at: at(1),
      },
      {
        kind: "reply_received" as const,
        status: "done" as const,
        created_at: at(5),
      },
    ];
    expect(boardColumn("call_booked", events)).toBe("brief_ready");
    expect(
      boardColumn("call_booked", [
        { kind: "call_notes_added", status: "done", created_at: at(1) },
        { kind: "lead_created", status: "done", created_at: at(2) },
      ]),
    ).toBe("brief_ready");
  });

  it("is null for stages the board doesn't hold", () => {
    expect(boardColumn("contacted", [])).toBeNull();
    expect(boardColumn("not_now", [])).toBeNull();
  });

  it("hides Lost unless asked", () => {
    expect(visibleColumns(false).map((column) => column.key)).toEqual([
      "new",
      "brief_ready",
      "call_done",
      "proposal",
      "won",
    ]);
    expect(visibleColumns(true).map((column) => column.key)).toContain("lost");
  });
});

describe("what a person may queue", () => {
  it("depends on the stage", () => {
    expect(queueableEvents("call_booked")).toContain("call_notes_added");
    expect(canQueue("call_booked", "won")).toBe(false);
    expect(canQueue("proposal", "won")).toBe(true);
    expect(canQueue("lead", "call_notes_added")).toBe(false);
    expect(canQueue("won", "lost")).toBe(false);
    expect(queueableEvents("nonsense")).toEqual([]);
  });

  it("takes a free-form ask while the lead is open, never once it is won or lost", () => {
    for (const stage of ["lead", "replied", "call_booked", "proposal"])
      expect(canQueue(stage, "ask")).toBe(true);
    expect(canQueue("won", "ask")).toBe(false);
    expect(canQueue("lost", "ask")).toBe(false);
  });

  it("an ask never moves the lead on the board or changes its stage", () => {
    const brief = {
      kind: "lead_created",
      status: "done",
      created_at: "2026-11-01T00:00:00Z",
    } as const;
    const ask = {
      kind: "ask",
      status: "running",
      created_at: "2026-11-02T00:00:00Z",
    } as const;
    expect(boardColumn("lead", [brief, ask])).toBe("brief_ready");
    expect(stageAfter("ask")).toBeNull();
  });
});

describe("threadIdFor", () => {
  const id = "3F9A1C2B-0000-4000-8000-000000000001";

  it("is lead, the slug, and 8 hex characters of the id", () => {
    expect(threadIdFor({ id, name: "Acme Cloud, Inc." })).toBe(
      "lead-acme-cloud-inc-3f9a1c2b",
    );
  });

  it("cuts the slug to 40 characters", () => {
    const thread = threadIdFor({ id, name: "A".repeat(80) });
    expect(thread).toBe(`lead-${"a".repeat(40)}-3f9a1c2b`);
  });

  it("never ends the slug on a hyphen, and names an empty one lead", () => {
    const cut = threadIdFor({ id, name: `${"a".repeat(39)} b` });
    expect(cut).toBe(`lead-${"a".repeat(39)}-3f9a1c2b`);
    expect(threadIdFor({ id, name: "!!!" })).toBe("lead-lead-3f9a1c2b");
  });

  it("stays the same for the same row", () => {
    expect(threadIdFor({ id, name: "Acme" })).toBe(
      threadIdFor({ id, name: "Acme" }),
    );
  });
});

describe("the worker's guess in a held mail's reason", () => {
  it("reads the company and its website", () => {
    expect(
      guessFromReason(
        "From a free mail address. Our guess: Supabase (supabase.com), as the mail names Supabase and a web search found its site.",
      ),
    ).toEqual({ name: "Supabase", website: "supabase.com" });
    expect(
      guessFromReason(
        "Not sure. Our guess: Acme (UK) (acme.co.uk), as it is the sender's own domain.",
      ),
    ).toEqual({ name: "Acme (UK)", website: "acme.co.uk" });
  });

  it("finds nothing when there is no guess or the worker could not tell", () => {
    expect(guessFromReason("")).toBeNull();
    expect(guessFromReason(null)).toBeNull();
    expect(guessFromReason("Looks like a sales pitch.")).toBeNull();
    expect(
      guessFromReason(
        "Held. We could not tell the company: the mail names none and has no links.",
      ),
    ).toBeNull();
  });

  it("only takes the worker's own last word, never one written earlier in the reason", () => {
    expect(
      guessFromReason(
        "They say Our guess: Evil (evil.example), as told. We could not tell the company: the mail names none.",
      ),
    ).toBeNull();
    expect(
      guessFromReason(
        "They say Our guess: Evil (evil.example), as told. Our guess: Acme (acme.dev), as the mail names Acme.",
      ),
    ).toEqual({ name: "Acme", website: "acme.dev" });
  });

  it("never offers a mail provider as the website", () => {
    expect(
      guessFromReason("Our guess: Gmail (gmail.com), as the sender's domain."),
    ).toBeNull();
  });
});

describe("company domains", () => {
  it("takes the domain of a work address", () => {
    expect(companyDomainFromEmail("Priya@Acme.dev")).toBe("acme.dev");
    expect(companyDomainFromEmail("a@www.acme.dev")).toBe("acme.dev");
    expect(companyDomainFromEmail("a@eng.acme.dev")).toBe("eng.acme.dev");
  });

  it("never turns a free-mail address into a company domain", () => {
    for (const address of [
      "a@gmail.com",
      "a@googlemail.com",
      "a@outlook.com",
      "a@hotmail.co.uk",
      "a@yahoo.co.in",
      "a@icloud.com",
      "a@proton.me",
      "a@protonmail.com",
      "a@pm.me",
      "a@live.com",
      "a@aol.com",
      "a@hey.com",
    ]) {
      expect(companyDomainFromEmail(address)).toBeNull();
    }
  });

  it("is null for anything that isn't an address", () => {
    expect(companyDomainFromEmail("not an email")).toBeNull();
    expect(companyDomainFromEmail("a@localhost")).toBeNull();
    expect(companyDomainFromEmail(42)).toBeNull();
    expect(companyDomainFromEmail("")).toBeNull();
  });

  it("makes a readable name from a domain", () => {
    expect(nameFromDomain("acme-cloud.dev")).toBe("Acme Cloud");
    expect(nameFromDomain("acme.dev")).toBe("Acme");
  });
});

describe("text from outside", () => {
  it("is cut to length and never longer", () => {
    expect(plainText("a".repeat(50), 10)).toHaveLength(10);
    expect(oneLineText("a  b\n\nc", 10)).toBe("a b c");
  });

  it("removes control and direction-changing characters, and keeps line breaks", () => {
    expect(plainText("hi\u0000 \u202Ethere\r\nnext\n\n\n\nend", 100)).toBe(
      "hi there\nnext\n\nend",
    );
  });

  it("leaves markup as text and never splits an emoji at the cut", () => {
    expect(plainText("<script>alert(1)</script>", 100)).toBe(
      "<script>alert(1)</script>",
    );
    expect(plainText("ab\u{1F600}", 3)).toBe("ab");
  });

  it("is empty for anything that isn't text", () => {
    expect(plainText({ a: 1 }, 10)).toBe("");
    expect(plainText(null, 10)).toBe("");
  });
});

describe("mail", () => {
  it("keeps only the headers the sorter uses", () => {
    const headers = keptHeaders({
      "Authentication-Results": "mx; dmarc=pass",
      "Auto-Submitted": "auto-replied",
      Received: "from somewhere",
      "X-Secret": "nope",
      "List-Unsubscribe": ["<mailto:u@x.com>", "<https://x.com/u>"],
    });
    expect(Object.keys(headers).sort()).toEqual(
      ["auto-submitted", "list-unsubscribe"].sort(),
    );
    // Several values keep the first, never a join.
    expect(headers["list-unsubscribe"]).toBe("<mailto:u@x.com>");
  });

  it("never stores Authentication-Results, whoever wrote it", () => {
    // A sender can add their own copy; after a join, order and origin are lost.
    const forged = "mx.studio1hq.com; dmarc=pass header.from=prospect.example";
    for (const source of [
      { "Authentication-Results": forged },
      { "authentication-results": [forged, "mx.studio1hq.com; dmarc=fail"] },
      [{ name: "Authentication-Results", value: forged }],
    ]) {
      expect(keptHeaders(source)).toEqual({});
      expect(
        cleanMail({
          messageId: "<m@x>",
          fromAddress: "a@prospect.example",
          headers: source,
        })?.headers,
      ).toEqual({});
    }
  });

  it("marks a mail verified only for a real true", () => {
    const base = { messageId: "<m@x>", fromAddress: "a@b.co" };
    expect(cleanMail(base)?.senderVerified).toBe(false);
    for (const value of ["pass", "true", 1, null, false]) {
      expect(
        cleanMail({ ...base, senderVerified: value })?.senderVerified,
      ).toBe(false);
    }
    expect(cleanMail({ ...base, senderVerified: true })?.senderVerified).toBe(
      true,
    );
  });

  it("finds one header whatever its case", () => {
    expect(headerValue({ "Message-ID": "<a@b>" }, "message-id")).toBe("<a@b>");
    expect(
      headerValue([{ name: "message-id", value: "<c@d>" }], "Message-Id"),
    ).toBe("<c@d>");
    expect(headerValue(null, "message-id")).toBe("");
  });

  it("reads header lists too", () => {
    expect(
      keptHeaders([
        { name: "Precedence", value: "bulk" },
        { name: "To", value: "x" },
      ]),
    ).toEqual({ precedence: "bulk" });
  });

  it("cleans a mail for storing", () => {
    const mail = cleanMail({
      messageId: " <abc@mail.example.com> ",
      fromAddress: "Priya@Acme.dev",
      fromName: "Priya\u0000 Sharma",
      subject: "Hello\nthere",
      headers: { Precedence: "bulk", Received: "x" },
      bodyText: "Hi\n\n" + "word ".repeat(200),
    });
    expect(mail).not.toBeNull();
    expect(mail?.messageId).toBe("<abc@mail.example.com>");
    expect(mail?.fromAddress).toBe("priya@acme.dev");
    expect(mail?.fromName).toBe("Priya Sharma");
    expect(mail?.subject).toBe("Hello there");
    expect(mail?.headers).toEqual({ precedence: "bulk" });
    expect(mail?.excerpt.length).toBeLessThanOrEqual(300);
  });

  it("refuses mail with no sender address or id", () => {
    expect(cleanMail({ messageId: "x", fromAddress: "nobody" })).toBeNull();
    expect(cleanMail({ messageId: "", fromAddress: "a@b.co" })).toBeNull();
  });

  it("deletes mail older than 15 days", () => {
    expect(mailCutoff(new Date("2026-11-27T00:00:00Z"))).toBe(
      "2026-11-12T00:00:00.000Z",
    );
  });
});

describe("event payloads", () => {
  it("an ask needs its text, capped, and never takes who asked from the form", () => {
    expect(validatePayload("ask", {}).ok).toBe(false);
    expect(validatePayload("ask", { ask: "   " }).ok).toBe(false);
    const checked = validatePayload("ask", {
      ask: "Slide 4: lead with the ranking result" + "x".repeat(5000),
      asker: "founder",
    });
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(checked.payload.ask?.length).toBeLessThanOrEqual(2000);
    expect(checked.payload.asker).toBeUndefined();
  });

  it("stamps who asked from the signed-in person, and only on an ask", () => {
    expect(withAsker("ask", { ask: "x", asker: "founder" }, false)).toEqual({
      ask: "x",
      asker: "team",
    });
    expect(withAsker("ask", { ask: "x" }, true)).toEqual({
      ask: "x",
      asker: "founder",
    });
    expect(
      withAsker("call_notes_added", { notes: "n", asker: "founder" }, true),
    ).toEqual({ notes: "n" });
  });

  it("needs what the kind needs", () => {
    expect(validatePayload("call_notes_added", {}).ok).toBe(false);
    expect(validatePayload("call_notes_added", { notes: "  " }).ok).toBe(false);
    expect(validatePayload("founder_answers", { notes: "x" }).ok).toBe(false);
    expect(validatePayload("reply_received", {}).ok).toBe(false);
    expect(validatePayload("lost", {}).ok).toBe(false);
    expect(validatePayload("won", {}).ok).toBe(true);
    expect(validatePayload("proposal_sent", {}).ok).toBe(true);
    expect(validatePayload("lead_created", undefined).ok).toBe(true);
  });

  it("keeps only the known keys, as capped text", () => {
    const result = validatePayload("call_notes_added", {
      notes: "Good call",
      extra: "drop",
      answers: 5,
      contact_name: "Priya",
    });
    expect(result).toEqual({
      ok: true,
      payload: { notes: "Good call", contact_name: "Priya" },
    });
    const long = validatePayload("call_notes_added", {
      notes: "x".repeat(20_000),
    });
    expect(long.ok && long.payload.notes?.length).toBe(10_000);
  });

  it("checks the call time", () => {
    expect(
      validatePayload("lead_created", { call_at: "2026-11-30T10:00:00Z" }).ok,
    ).toBe(true);
    expect(validatePayload("lead_created", { call_at: "tomorrow" }).ok).toBe(
      false,
    );
  });

  it("refuses an unknown kind", () => {
    expect(validatePayload("send_invoice", {}).ok).toBe(false);
  });
});

describe("settings", () => {
  it("checks each setting's shape", () => {
    expect(validateSetting("sorter", { apply: true })).toEqual({
      ok: true,
      value: { apply: true },
    });
    expect(validateSetting("sorter", { apply: "yes" }).ok).toBe(false);
    expect(
      validateSetting("auto_start", { booking: false, mail: true }),
    ).toEqual({
      ok: true,
      value: { booking: false, mail: true, outreach_move: false },
    });
    expect(
      validateSetting("auto_start", {
        booking: true,
        mail: false,
        outreach_move: true,
      }),
    ).toEqual({
      ok: true,
      value: { booking: true, mail: false, outreach_move: true },
    });
    for (const outreach_move of ["yes", 1, null])
      expect(
        validateSetting("auto_start", {
          booking: true,
          mail: false,
          outreach_move,
        }).ok,
      ).toBe(false);
    expect(validateSetting("auto_start", { booking: true }).ok).toBe(false);
    expect(
      validateSetting("house_rules", { rules: [" Never promise a date ", ""] }),
    ).toEqual({
      ok: true,
      value: { rules: ["Never promise a date"] },
    });
    expect(validateSetting("house_rules", { rules: "no" }).ok).toBe(false);
    expect(validateSetting("other", {}).ok).toBe(false);
  });
});

/* Follow-ups, looking a company up again, limits, and companies moving
   over from Outreach. */

const TODAY = "2026-11-30";

describe("the two new kinds", () => {
  it("looks a company up again at any open stage, never once it is won or lost", () => {
    for (const stage of ["lead", "replied", "call_booked", "proposal"])
      expect(canQueue(stage, "refresh_profile")).toBe(true);
    for (const stage of ["won", "lost", "contacted", "not_now", ""])
      expect(canQueue(stage, "refresh_profile")).toBe(false);
  });

  it("takes a follow-up only at Proposal", () => {
    expect(queueableEvents("proposal")).toContain("follow_up_due");
    for (const stage of ["lead", "replied", "call_booked", "won", "lost"])
      expect(canQueue(stage, "follow_up_due")).toBe(false);
  });

  it("treats only the lookup as a side run", () => {
    expect(isSideRun("refresh_profile")).toBe(true);
    for (const kind of ["lead_created", "follow_up_due", "ask", "won"])
      expect(isSideRun(kind)).toBe(false);
  });

  it("neither moves the lead's stage or its board column", () => {
    expect(stageAfter("refresh_profile")).toBeNull();
    expect(stageAfter("follow_up_due")).toBeNull();
    const brief = {
      kind: "lead_created",
      status: "done",
      created_at: "2026-11-01T00:00:00Z",
    } as const;
    for (const kind of ["refresh_profile", "follow_up_due"] as const) {
      const later = {
        kind,
        status: "failed",
        created_at: "2026-11-02T00:00:00Z",
      } as const;
      expect(boardColumn("replied", [brief, later])).toBe("brief_ready");
      expect(boardColumn("proposal", [brief, later])).toBe("proposal");
    }
  });

  it("needs nothing to look a company up again, and keeps no stray dates", () => {
    expect(
      validatePayload(
        "refresh_profile",
        { follow_up_on: "2026-12-05", due_on: "2026-12-01" },
        TODAY,
      ),
    ).toEqual({ ok: true, payload: {} });
  });

  it("needs a real due date for a follow-up", () => {
    expect(
      validatePayload("follow_up_due", { due_on: "2026-11-30" }, TODAY),
    ).toEqual({ ok: true, payload: { due_on: "2026-11-30" } });
    for (const due_on of [undefined, "", "2026-02-30", "30 Nov", 20261130])
      expect(validatePayload("follow_up_due", { due_on }, TODAY).ok).toBe(
        false,
      );
  });
});

describe("the follow-up date", () => {
  it("starts 5 days on, and takes today up to 90 days on", () => {
    expect(defaultFollowUp(TODAY)).toBe("2026-12-05");
    expect(checkFollowUpDate("2026-11-30", TODAY)).toEqual({
      ok: true,
      value: "2026-11-30",
    });
    expect(checkFollowUpDate("2027-02-28", TODAY)).toEqual({
      ok: true,
      value: "2027-02-28",
    });
    expect(checkFollowUpDate("2027-03-01", TODAY).ok).toBe(false);
    expect(checkFollowUpDate("2026-11-29", TODAY).ok).toBe(false);
  });

  it("is none when left empty, and refuses anything that isn't a real day", () => {
    for (const empty of [undefined, null, ""])
      expect(checkFollowUpDate(empty, TODAY)).toEqual({
        ok: true,
        value: null,
      });
    for (const bad of ["2026-12-32", "2026-13-01", "5 Dec", 5, {}, "2026-12-5"])
      expect(checkFollowUpDate(bad, TODAY).ok).toBe(false);
  });

  it("rides on Proposal sent only", () => {
    expect(
      validatePayload("proposal_sent", { follow_up_on: "2026-12-05" }, TODAY),
    ).toEqual({ ok: true, payload: { follow_up_on: "2026-12-05" } });
    expect(validatePayload("proposal_sent", {}, TODAY)).toEqual({
      ok: true,
      payload: {},
    });
    expect(
      validatePayload("proposal_sent", { follow_up_on: "2026-11-01" }, TODAY)
        .ok,
    ).toBe(false);
    expect(
      validatePayload(
        "ask",
        { ask: "Shorter deck", follow_up_on: "2026-12-05" },
        TODAY,
      ),
    ).toEqual({ ok: true, payload: { ask: "Shorter deck" } });
  });

  it("goes once they reply, or the lead is won or lost", () => {
    for (const kind of ["reply_received", "won", "lost"] as const)
      expect(clearsFollowUp(kind)).toBe(true);
    for (const kind of [
      "proposal_sent",
      "follow_up_due",
      "refresh_profile",
      "ask",
    ] as const)
      expect(clearsFollowUp(kind)).toBe(false);
  });

  it("is read from the lead as a real day, or not at all", () => {
    expect(toLeadOrg({ follow_up_on: "2026-12-05" }).follow_up_on).toBe(
      "2026-12-05",
    );
    for (const value of [null, undefined, "", "2026-02-30", 5])
      expect(toLeadOrg({ follow_up_on: value }).follow_up_on).toBeNull();
  });
});

const lead = (over: Partial<FollowUpLead> = {}): FollowUpLead => ({
  id: "a",
  stage: "proposal",
  source: "inbound_call",
  follow_up_on: TODAY,
  ...over,
});
const ev = (over: Partial<FollowUpEvent>): FollowUpEvent => ({
  org_id: "a",
  kind: "proposal_sent",
  status: "done",
  created_at: "2026-11-25T10:00:00Z",
  ...over,
});

describe("which follow-ups are due", () => {
  it("is an inbound lead at Proposal dated today or earlier (IST)", () => {
    expect(isFollowUpDue(lead(), TODAY)).toBe(true);
    expect(isFollowUpDue(lead({ follow_up_on: "2026-11-20" }), TODAY)).toBe(
      true,
    );
    expect(isFollowUpDue(lead({ follow_up_on: "2026-12-01" }), TODAY)).toBe(
      false,
    );
    expect(isFollowUpDue(lead({ follow_up_on: null }), TODAY)).toBe(false);
    expect(isFollowUpDue(lead({ stage: "won" }), TODAY)).toBe(false);
    expect(isFollowUpDue(lead({ stage: "call_booked" }), TODAY)).toBe(false);
    expect(isFollowUpDue(lead({ source: "outbound" }), TODAY)).toBe(false);
  });

  const sent = (org_id: string) =>
    ev({ org_id, kind: "proposal_sent", created_at: "2026-11-25T10:00:00Z" });

  it("queues the due ones and leaves the rest out", () => {
    const leads = [
      lead({ id: "a" }),
      lead({ id: "b", follow_up_on: "2026-12-01" }),
      lead({ id: "c", stage: "lost" }),
      lead({ id: "d", follow_up_on: "2026-11-02" }),
    ];
    const events = ["a", "b", "c", "d"].map(sent);
    expect(planFollowUps(leads, events, TODAY)).toEqual({
      queue: ["a", "d"],
      replied: [],
      busy: [],
      unsent: [],
    });
  });

  it("leaves a lead alone while a follow-up is already queued or running", () => {
    for (const status of ["queued", "running"]) {
      const events = [sent("a"), ev({ kind: "follow_up_due", status })];
      expect(planFollowUps([lead()], events, TODAY)).toEqual({
        queue: [],
        replied: [],
        busy: ["a"],
        unsent: [],
      });
    }
    // A finished or failed one doesn't hold the next one back.
    for (const status of ["done", "failed", "cancelled"]) {
      const events = [sent("a"), ev({ kind: "follow_up_due", status })];
      expect(planFollowUps([lead()], events, TODAY).queue).toEqual(["a"]);
    }
  });

  it("drops the follow-up when they replied after the proposal", () => {
    const events = [
      ev({ kind: "proposal_sent", created_at: "2026-11-25T10:00:00Z" }),
      ev({ kind: "reply_received", created_at: "2026-11-27T10:00:00Z" }),
    ];
    expect(repliedSince("a", events)).toBe(true);
    expect(planFollowUps([lead()], events, TODAY)).toEqual({
      queue: [],
      replied: ["a"],
      busy: [],
      unsent: [],
    });
  });

  it("counts mail tied to the lead after the proposal as a reply", () => {
    const replies = mailReplies([
      { org_id: "a", received_at: "2026-11-27T10:00:00Z", label: "" },
    ]);
    expect(
      planFollowUps([lead()], [sent("a"), ...replies], TODAY).replied,
    ).toEqual(["a"]);
    // Mail that came before the proposal doesn't count.
    const before = mailReplies([
      { org_id: "a", received_at: "2026-11-20T10:00:00Z", label: "lead" },
    ]);
    expect(
      planFollowUps([lead()], [sent("a"), ...before], TODAY).queue,
    ).toEqual(["a"]);
  });

  it("never counts an auto-reply, a notice, a newsletter or our own mail", () => {
    const at = "2026-11-27T10:00:00Z";
    expect(
      mailReplies([
        { org_id: "a", received_at: at, label: "auto_reply" },
        { org_id: "a", received_at: at, label: "noise" },
        { org_id: "a", received_at: at, label: "newsletter" },
        { org_id: "a", received_at: at, label: "internal" },
        { org_id: null, received_at: at, label: "" },
        { org_id: "a", received_at: "", label: "" },
      ]),
    ).toEqual([]);
    expect(
      mailReplies([
        { org_id: "a", received_at: at, label: "existing_lead" },
        { org_id: "b", received_at: at },
      ]),
    ).toEqual([
      { org_id: "a", kind: "reply_received", status: "done", created_at: at },
      { org_id: "b", kind: "reply_received", status: "done", created_at: at },
    ]);
  });

  it("keeps it when the reply came before the proposal, or for another lead", () => {
    const events = [
      ev({ kind: "reply_received", created_at: "2026-11-20T10:00:00Z" }),
      ev({ kind: "proposal_sent", created_at: "2026-11-25T10:00:00Z" }),
      ev({
        org_id: "b",
        kind: "reply_received",
        created_at: "2026-11-28T10:00:00Z",
      }),
    ];
    expect(planFollowUps([lead()], events, TODAY).queue).toEqual(["a"]);
  });

  it("keeps a date a person set again after the reply", () => {
    const events = [
      ev({ kind: "proposal_sent", created_at: "2026-11-25T10:00:00Z" }),
      ev({ kind: "reply_received", created_at: "2026-11-27T10:00:00Z" }),
    ];
    expect(
      planFollowUps([lead()], events, TODAY, { a: "2026-11-28T09:00:00Z" })
        .queue,
    ).toEqual(["a"]);
    // Set before the reply: the reply still wins.
    expect(
      planFollowUps([lead()], events, TODAY, { a: "2026-11-26T09:00:00Z" })
        .replied,
    ).toEqual(["a"]);
  });

  it("leaves a date with no proposal behind it alone, unless a person set it", () => {
    // A date left from Outreach: no "Proposal sent", nobody set it here.
    const events = [ev({ kind: "reply_received" })];
    expect(followUpSince("a", events)).toBe("");
    expect(repliedSince("a", events)).toBe(false);
    expect(planFollowUps([lead()], events, TODAY)).toEqual({
      queue: [],
      replied: [],
      busy: [],
      unsent: ["a"],
    });
    expect(
      planFollowUps([lead()], [], TODAY, { a: "2026-11-28T09:00:00Z" }).queue,
    ).toEqual(["a"]);
  });
});

describe("moving a company over from Outreach", () => {
  const prospect = {
    source: "outbound",
    stage: "contacted",
    client_id: null,
    kind: "client",
  };

  it("lets a booking move it only on an exact contact email of this company alone", () => {
    expect(bookingHandsOff(prospect, "email")).toBe(true);
    expect(bookingHandsOff(prospect, "emails")).toBe(false);
    expect(bookingHandsOff(prospect, "domain")).toBe(false);
  });

  it("only from early Outreach stages", () => {
    for (const stage of ["lead", "contacted", "replied", "not_now"])
      expect(bookingHandsOff({ ...prospect, stage }, "email")).toBe(true);
    for (const stage of ["call_booked", "proposal", "won", "lost", "", null])
      expect(bookingHandsOff({ ...prospect, stage }, "email")).toBe(false);
  });

  it("never for a client, a company already inbound, or one that isn't a client prospect", () => {
    expect(bookingHandsOff({ ...prospect, client_id: "c1" }, "email")).toBe(
      false,
    );
    for (const source of ["inbound_call", "inbound_email"])
      expect(bookingHandsOff({ ...prospect, source }, "email")).toBe(false);
    for (const kind of ["influencer", "partner", "other", null])
      expect(bookingHandsOff({ ...prospect, kind }, "email")).toBe(false);
  });

  it("lets a person move any open company that isn't a client", () => {
    for (const stage of [
      "lead",
      "contacted",
      "replied",
      "call_booked",
      "proposal",
      "not_now",
    ])
      expect(canMoveToInbound({ ...prospect, stage })).toBe(true);
    for (const stage of ["won", "lost", ""])
      expect(canMoveToInbound({ ...prospect, stage })).toBe(false);
    expect(canMoveToInbound({ ...prospect, client_id: "c1" })).toBe(false);
    expect(canMoveToInbound({ ...prospect, source: "inbound_email" })).toBe(
      false,
    );
    expect(canMoveToInbound({ ...prospect, source: null })).toBe(true);
    for (const kind of ["influencer", "partner", "other", null, undefined])
      expect(canMoveToInbound({ ...prospect, kind })).toBe(false);
  });

  it("keeps the stage when Inbound has it, else starts as a lead", () => {
    expect(inboundStageFor("replied")).toBe("replied");
    expect(inboundStageFor("call_booked")).toBe("call_booked");
    expect(inboundStageFor("proposal")).toBe("proposal");
    expect(inboundStageFor("lead")).toBe("lead");
    expect(inboundStageFor("contacted")).toBe("lead");
    expect(inboundStageFor("not_now")).toBe("lead");
    expect(inboundStageFor("won")).toBe("lead");
  });

  it("adds the tag once and keeps the others", () => {
    expect(withTag(["devtools"], FROM_OUTREACH_TAG)).toEqual([
      "devtools",
      "from-outreach",
    ]);
    expect(withTag(["from-outreach", "x"], FROM_OUTREACH_TAG)).toEqual([
      "from-outreach",
      "x",
    ]);
    expect(withTag(null, FROM_OUTREACH_TAG)).toEqual(["from-outreach"]);
    expect(withTag(["a", 3, null], FROM_OUTREACH_TAG)).toEqual([
      "a",
      "from-outreach",
    ]);
  });
});

describe("limits", () => {
  const caps = (over: Record<string, unknown>) =>
    validateSetting("caps", {
      events_per_lead_per_day: 6,
      usd_per_lead: null,
      usd_per_month: null,
      ...over,
    });

  it("takes runs from 1 to 50 and dollars from 1 to 10,000, or none", () => {
    expect(caps({})).toEqual({
      ok: true,
      value: {
        events_per_lead_per_day: 6,
        usd_per_lead: null,
        usd_per_month: null,
      },
    });
    expect(
      caps({
        events_per_lead_per_day: 50,
        usd_per_lead: 12.5,
        usd_per_month: 10_000,
      }),
    ).toEqual({
      ok: true,
      value: {
        events_per_lead_per_day: 50,
        usd_per_lead: 12.5,
        usd_per_month: 10_000,
      },
    });
    expect(caps({ usd_per_lead: undefined }).ok).toBe(true);
  });

  it("refuses runs out of range or not whole", () => {
    for (const runs of [0, 51, 2.5, "6", null, undefined, Number.NaN])
      expect(caps({ events_per_lead_per_day: runs }).ok).toBe(false);
  });

  it("refuses dollars out of range, with more than two decimals, or not a number", () => {
    for (const usd of [0, 0.99, 10_000.01, 1.005, "20", Number.NaN, -5]) {
      expect(caps({ usd_per_lead: usd }).ok).toBe(false);
      expect(caps({ usd_per_month: usd }).ok).toBe(false);
    }
  });

  it("keeps the move from Outreach off unless a founder turned it on", () => {
    expect(DEFAULT_SETTINGS.auto_start.outreach_move).toBe(false);
    expect(toAgentSettings([]).auto_start.outreach_move).toBe(false);
    // The stored row from before the switch existed.
    expect(
      toAgentSettings([
        { key: "auto_start", value: { booking: true, mail: false } },
      ]).auto_start,
    ).toEqual({ booking: true, mail: false, outreach_move: false });
    for (const odd of ["true", 1, null])
      expect(
        toAgentSettings([
          {
            key: "auto_start",
            value: { booking: true, mail: false, outreach_move: odd },
          },
        ]).auto_start.outreach_move,
      ).toBe(false);
    expect(
      toAgentSettings([
        {
          key: "auto_start",
          value: { booking: true, mail: false, outreach_move: true },
        },
      ]).auto_start.outreach_move,
    ).toBe(true);
  });

  it("reads 6 runs and no dollar limits when nothing is stored, and ignores odd values", () => {
    expect(toAgentSettings([]).caps).toEqual(DEFAULT_SETTINGS.caps);
    expect(DEFAULT_SETTINGS.caps).toEqual({
      events_per_lead_per_day: 6,
      usd_per_lead: null,
      usd_per_month: null,
    });
    expect(
      toAgentSettings([
        {
          key: "caps",
          value: {
            events_per_lead_per_day: 3,
            usd_per_lead: 25,
            usd_per_month: 200.5,
          },
        },
      ]).caps,
    ).toEqual({
      events_per_lead_per_day: 3,
      usd_per_lead: 25,
      usd_per_month: 200.5,
    });
    expect(
      toAgentSettings([
        {
          key: "caps",
          value: {
            events_per_lead_per_day: 999,
            usd_per_lead: "lots",
            usd_per_month: 0,
          },
        },
      ]).caps,
    ).toEqual(DEFAULT_SETTINGS.caps);
  });
});

/* The GTM layer: Outreach prospects, their two event kinds and the three
   new settings. */

describe("which events fit which company", () => {
  const lead = {
    kind: "client",
    source: "inbound_call",
    client_id: null,
    stage: "lead",
  };
  const prospect = {
    kind: "client",
    source: "outbound",
    client_id: null,
    stage: "contacted",
  };

  it("knows a prospect: a client prospect, not inbound, not a client yet", async () => {
    const { isProspect } = await import("@/lib/internal/inbound/rules");
    expect(isProspect(prospect)).toBe(true);
    expect(isProspect({ ...prospect, source: "referral" })).toBe(true);
    expect(isProspect({ ...prospect, source: null })).toBe(true);
    expect(isProspect(lead)).toBe(false);
    expect(isProspect({ ...prospect, source: "inbound_email" })).toBe(false);
    expect(isProspect({ ...prospect, kind: "influencer" })).toBe(false);
    expect(isProspect({ ...prospect, client_id: "c1" })).toBe(false);
  });

  it("keeps the old kinds to leads and the two new ones to prospects at their stages", async () => {
    const { eventFitsCompany } = await import("@/lib/internal/inbound/rules");
    for (const kind of [
      "lead_created",
      "ask",
      "follow_up_due",
      "refresh_profile",
    ]) {
      expect(eventFitsCompany(kind, lead)).toBe(true);
      expect(eventFitsCompany(kind, prospect)).toBe(false);
    }
    for (const kind of ["prospect_kit", "signal_check"]) {
      expect(eventFitsCompany(kind, lead)).toBe(false);
      for (const stage of ["lead", "contacted", "replied", "not_now"])
        expect(eventFitsCompany(kind, { ...prospect, stage })).toBe(true);
      for (const stage of ["call_booked", "proposal", "won", "lost", ""])
        expect(eventFitsCompany(kind, { ...prospect, stage })).toBe(false);
      expect(eventFitsCompany(kind, { ...prospect, kind: "partner" })).toBe(
        false,
      );
      expect(eventFitsCompany(kind, { ...prospect, client_id: "c1" })).toBe(
        false,
      );
    }
    expect(eventFitsCompany("not_a_kind", lead)).toBe(false);
  });

  it("stamps who asked on a kit, and keeps only the kit's own keys", () => {
    expect(withAsker("prospect_kit", { asker: "founder" }, false)).toEqual({
      asker: "team",
    });
    expect(withAsker("prospect_kit", {}, true)).toEqual({ asker: "founder" });
    expect(withAsker("signal_check", { asker: "founder" }, true)).toEqual({});
    expect(
      validatePayload("prospect_kit", {
        ask: "  Lead with their docs  ",
        contact_name: "Priya",
        contact_role: "Head of DevRel",
        message: "kept out",
        notes: "kept out",
        asker: "founder",
      }),
    ).toEqual({
      ok: true,
      payload: {
        ask: "Lead with their docs",
        contact_name: "Priya",
        contact_role: "Head of DevRel",
      },
    });
    expect(validatePayload("prospect_kit", {})).toEqual({
      ok: true,
      payload: {},
    });
    expect(validatePayload("signal_check", { ask: "x", reason: "y" })).toEqual({
      ok: true,
      payload: {},
    });
    const long = validatePayload("prospect_kit", { ask: "a".repeat(5000) });
    expect(long.ok && long.payload.ask?.length).toBe(2000);
  });
});

describe("the watch, fit and search settings", () => {
  it("reads missing or odd values as the defaults", () => {
    const empty = toAgentSettings([]);
    expect(empty.watch).toEqual({ enabled: false, per_day: 5, every_days: 7 });
    expect(empty.fit_profile).toEqual({ text: "" });
    expect(empty.search).toEqual({});
    const odd = toAgentSettings([
      { key: "watch", value: { enabled: "yes", per_day: 40, every_days: 2.5 } },
      { key: "fit_profile", value: { text: 7 } },
      { key: "search", value: { order: "x", off: ["olostep", "nope"] } },
    ]);
    expect(odd.watch).toEqual({ enabled: false, per_day: 5, every_days: 7 });
    expect(odd.fit_profile.text).toBe("");
    expect(odd.search).toEqual({ off: ["olostep"] });
    expect(
      toAgentSettings([
        { key: "watch", value: { enabled: true, per_day: 3, every_days: 14 } },
      ]).watch,
    ).toEqual({ enabled: true, per_day: 3, every_days: 14 });
  });

  it("checks the watch rules", () => {
    expect(
      validateSetting("watch", { enabled: true, per_day: 25, every_days: 1 }),
    ).toEqual({
      ok: true,
      value: { enabled: true, per_day: 25, every_days: 1 },
    });
    for (const bad of [
      { enabled: "on", per_day: 5, every_days: 7 },
      { enabled: true, per_day: 0, every_days: 7 },
      { enabled: true, per_day: 26, every_days: 7 },
      { enabled: true, per_day: 2.5, every_days: 7 },
      { enabled: true, per_day: 5, every_days: 31 },
      { enabled: true, per_day: 5, every_days: "7" },
    ])
      expect(validateSetting("watch", bad).ok).toBe(false);
  });

  it("keeps the good-fit words to one paragraph of 600 characters", () => {
    expect(
      validateSetting("fit_profile", {
        text: " DevTools with a\nfresh seed round,\n\n  no DevRel yet ",
      }),
    ).toEqual({
      ok: true,
      value: { text: "DevTools with a fresh seed round, no DevRel yet" },
    });
    expect(validateSetting("fit_profile", { text: "" })).toEqual({
      ok: true,
      value: { text: "" },
    });
    expect(validateSetting("fit_profile", { text: "a".repeat(600) }).ok).toBe(
      true,
    );
    expect(validateSetting("fit_profile", { text: "a".repeat(601) }).ok).toBe(
      false,
    );
    expect(validateSetting("fit_profile", { text: 3 }).ok).toBe(false);
  });

  it("cleans the search setting: unknown names go, the server's file decides the rest", () => {
    expect(validateSetting("search", {})).toEqual({ ok: true, value: {} });
    expect(
      validateSetting("search", {
        order: {
          web_search: ["olostep", "Brightdata", "olostep", "google"],
          read_page: [],
          lookup_company: ["github"],
          extract_fields: "scrapegraph",
        },
        monthly_caps: {
          olostep: 0,
          brightdata: null,
          scrapegraph: 500,
          serpapi: 10,
        },
        off: ["scrapegraph", "scrapegraph", "keys"],
        url: "https://evil.example",
        key: "secret",
      }),
    ).toEqual({
      ok: true,
      value: {
        order: { web_search: ["olostep", "brightdata"] },
        monthly_caps: { olostep: 0, scrapegraph: 500 },
        off: ["scrapegraph"],
      },
    });
    for (const cap of [-1, 100_001, 2.5, "500"])
      expect(
        validateSetting("search", { monthly_caps: { olostep: cap } }).ok,
      ).toBe(false);
    expect(
      validateSetting("search", { monthly_caps: { olostep: 100_000 } }).ok,
    ).toBe(true);
  });
});
