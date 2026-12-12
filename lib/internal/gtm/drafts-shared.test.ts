import { describe, expect, it } from "vitest";
import {
  DRAFT_KIND_LABELS,
  DRAFT_STATUS_LABELS,
  addresseeEmail,
  canDo,
  companyArea,
  countWaiting,
  draftArea,
  inStatusList,
  replacedIds,
  withReplaced,
  checkDraftEdit,
  copyText,
  draftFiltersHref,
  draftLine,
  draftMailto,
  draftText,
  finalFields,
  panelOrder,
  parseDraftFilters,
  refusal,
  strictEmail,
  toDraft,
  type Draft,
} from "@/lib/internal/gtm/drafts-shared";

const base: Draft = toDraft({
  id: "d1",
  created_at: "2026-12-01T10:00:00Z",
  org_id: "o1",
  event_id: "e1",
  name: "draft-follow-up.md",
  kind: "follow_up",
  channel: "email",
  subject: "Following up on the proposal",
  body: "Hi Priya,\n\nJust checking in.\n\nArindam",
  status: "approved",
  final_subject: null,
  final_body: null,
});

describe("drafts", () => {
  it("reads a row safely, with the contract's words", () => {
    const odd = toDraft({
      id: 1,
      kind: "poem",
      channel: "fax",
      status: "sent",
      body: null,
    });
    expect(odd).toMatchObject({
      id: "",
      kind: "other",
      channel: "email",
      status: "waiting",
      body: "",
    });
    expect(DRAFT_KIND_LABELS).toEqual({
      first_message: "First message",
      follow_up: "Follow-up",
      reply: "Reply",
      other: "Message",
    });
    expect(DRAFT_STATUS_LABELS).toEqual({
      waiting: "Waiting",
      approved: "Approved",
      dropped: "Dropped",
    });
  });

  it("only decides a waiting draft, and only brings back a dropped one", () => {
    for (const action of ["approve", "drop", "edit"] as const) {
      expect(canDo("waiting", action)).toBe(true);
      expect(canDo("approved", action)).toBe(false);
      expect(canDo("dropped", action)).toBe(false);
    }
    expect(canDo("dropped", "restore")).toBe(true);
    expect(canDo("waiting", "restore")).toBe(false);
    expect(canDo("approved", "restore")).toBe(false);
    expect(refusal("approved", "edit")).toMatch(/copied, not changed/);
    expect(refusal("dropped", "approve")).toMatch(/Bring it back first/);
  });

  it("shows a founder's edit over the agent's words, which stay", () => {
    expect(draftText(base)).toEqual({
      subject: base.subject,
      body: base.body,
      edited: false,
    });
    const edited = { ...base, final_body: "Hi Priya, a shorter note." };
    expect(draftText(edited)).toEqual({
      subject: base.subject,
      body: "Hi Priya, a shorter note.",
      edited: true,
    });
    expect(draftLine(edited)).toBe("Following up on the proposal");
    expect(draftLine({ ...base, subject: "", final_subject: null })).toBe(
      "Hi Priya, Just checking in. Arindam",
    );
  });

  it("cleans an edit, refuses an empty or long one, and drops a non-email subject", () => {
    expect(
      checkDraftEdit(
        {
          subject: " New\nsubject ",
          body: "Line one\r\nLine two\u0000\n\n\n\nEnd",
        },
        "email",
      ),
    ).toEqual({
      ok: true,
      subject: "New subject",
      body: "Line one\nLine two\n\nEnd",
    });
    expect(
      checkDraftEdit({ subject: "Ignored", body: "Hello" }, "linkedin"),
    ).toEqual({
      ok: true,
      subject: "",
      body: "Hello",
    });
    expect(checkDraftEdit({ subject: "", body: "   " }, "email")).toMatchObject(
      { ok: false },
    );
    expect(checkDraftEdit({ subject: "", body: 42 }, "email")).toMatchObject({
      ok: false,
    });
    expect(
      checkDraftEdit({ subject: "x".repeat(201), body: "Hi" }, "email"),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/200/),
    });
    expect(
      checkDraftEdit({ subject: "", body: "y".repeat(6001) }, "email"),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/6,000/),
    });
    expect(
      checkDraftEdit({ subject: "", body: "y".repeat(6000) }, "email"),
    ).toMatchObject({ ok: true });
  });

  it("stores only what really changed", () => {
    expect(
      finalFields(base, { subject: base.subject, body: base.body }),
    ).toEqual({
      final_subject: null,
      final_body: null,
    });
    expect(finalFields(base, { subject: "New", body: base.body })).toEqual({
      final_subject: "New",
      final_body: null,
    });
  });

  it("offers Open in mail only for an approved email to a plain address, encoded", () => {
    const link = draftMailto(
      { ...base, subject: "Hi & bye?", body: "a=1&b=2\nLine" },
      " Priya@Acme.dev ",
    );
    expect(link).toBe(
      "mailto:priya@acme.dev?subject=Hi%20%26%20bye%3F&body=a%3D1%26b%3D2%0ALine",
    );
    expect(
      draftMailto({ ...base, status: "waiting" }, "priya@acme.dev"),
    ).toBeNull();
    expect(
      draftMailto({ ...base, channel: "linkedin" }, "priya@acme.dev"),
    ).toBeNull();
    expect(draftMailto(base, null)).toBeNull();
    for (const bad of [
      "priya@acme.dev?cc=boss@evil.example",
      "priya@acme.dev,boss@evil.example",
      "Priya <priya@acme.dev>",
      "priya@acme.dev&body=hi",
      "javascript:alert(1)@x.dev",
      "pri ya@acme.dev",
      "priya@acme",
    ]) {
      expect(strictEmail(bad)).toBeNull();
      expect(draftMailto(base, bad)).toBeNull();
    }
    // An empty subject leaves the subject out.
    expect(draftMailto({ ...base, subject: "" }, "priya@acme.dev")).toBe(
      `mailto:priya@acme.dev?body=${encodeURIComponent(base.body)}`,
    );
  });

  it("copies the subject first for an email, the body alone otherwise", () => {
    expect(copyText(base)).toBe(`Subject: ${base.subject}\n\n${base.body}`);
    expect(copyText({ ...base, channel: "x", subject: "" })).toBe(base.body);
  });

  it("reads the filters from the address, waiting by default", () => {
    expect(parseDraftFilters({})).toEqual({
      kind: "",
      channel: "",
      status: "waiting",
    });
    expect(
      parseDraftFilters({
        kind: "reply",
        channel: ["linkedin", "x"],
        status: "dropped",
      }),
    ).toEqual({
      kind: "reply",
      channel: "linkedin",
      status: "dropped",
    });
    expect(
      parseDraftFilters({ kind: "spam", channel: "fax", status: "sent" }),
    ).toEqual({
      kind: "",
      channel: "",
      status: "waiting",
    });
    expect(
      draftFiltersHref("/gtm/approvals", {
        kind: "",
        channel: "",
        status: "waiting",
      }),
    ).toBe("/gtm/approvals");
    expect(
      draftFiltersHref("/gtm/approvals", {
        kind: "reply",
        channel: "",
        status: "approved",
      }),
    ).toBe("/gtm/approvals?kind=reply&status=approved");
  });

  it("lists a company's drafts waiting first, newest first within", () => {
    const order = panelOrder([
      { id: "a", status: "dropped", created_at: "2026-12-03" },
      { id: "b", status: "approved", created_at: "2026-12-02" },
      { id: "c", status: "waiting", created_at: "2026-12-01" },
      { id: "d", status: "waiting", created_at: "2026-12-04" },
    ] as const);
    expect(order.map((draft) => draft.id)).toEqual(["d", "c", "b", "a"]);
  });

  it("puts a replaced draft last, with the dropped ones", () => {
    const order = panelOrder([
      {
        id: "old",
        status: "waiting",
        created_at: "2026-12-05",
        replaced: true,
      },
      {
        id: "new",
        status: "waiting",
        created_at: "2026-12-06",
        replaced: false,
      },
      { id: "ok", status: "approved", created_at: "2026-12-01" },
    ] as const);
    expect(order.map((draft) => draft.id)).toEqual(["new", "ok", "old"]);
  });
});

describe("whom a draft goes to", () => {
  const contact = (
    fields: Partial<Parameters<typeof addresseeEmail>[0][number]>,
  ) => ({
    email: null,
    is_primary: false,
    created_at: "2026-11-01T00:00:00Z",
    do_not_contact: false,
    ...fields,
  });

  it("is the primary contact, else the earliest added, as the kit greets them", () => {
    expect(
      addresseeEmail([
        contact({ email: "late@acme.dev", created_at: "2026-11-05T00:00:00Z" }),
        contact({
          email: "Main@Acme.dev",
          is_primary: true,
          created_at: "2026-11-09T00:00:00Z",
        }),
      ]),
    ).toBe("main@acme.dev");
    expect(
      addresseeEmail([
        contact({ email: "late@acme.dev", created_at: "2026-11-05T00:00:00Z" }),
        contact({
          email: "first@acme.dev",
          created_at: "2026-11-02T00:00:00Z",
        }),
      ]),
    ).toBe("first@acme.dev");
  });

  it("is never someone who asked not to be contacted, and null when nobody is left", () => {
    expect(
      addresseeEmail([
        contact({
          email: "boss@acme.dev",
          is_primary: true,
          do_not_contact: true,
        }),
        contact({ email: "dev@acme.dev", created_at: "2026-11-03T00:00:00Z" }),
      ]),
    ).toBe("dev@acme.dev");
    expect(
      addresseeEmail([
        contact({ email: "boss@acme.dev", do_not_contact: true }),
      ]),
    ).toBeNull();
    expect(addresseeEmail([])).toBeNull();
  });

  it("is null when the person greeted has no plain address, never someone else", () => {
    expect(
      addresseeEmail([
        contact({ email: "Priya <priya@acme.dev>", is_primary: true }),
        contact({ email: "other@acme.dev" }),
      ]),
    ).toBeNull();
    expect(
      addresseeEmail([
        contact({ email: null, is_primary: true }),
        contact({ email: "other@acme.dev" }),
      ]),
    ).toBeNull();
  });
});

describe("whose a draft is", () => {
  it("goes by the event that made it, whatever the company is today", () => {
    // A lead's draft stays Inbound's after the company moves to Outreach.
    for (const kind of [
      "follow_up_due",
      "reply_received",
      "ask",
      "lead_created",
    ])
      expect(draftArea(kind, "outreach")).toBe("inbound");
    // A prospect kit's draft stays Outreach's after the company moves to Inbound.
    expect(draftArea("prospect_kit", "inbound")).toBe("outreach");
    expect(draftArea("signal_check", "inbound")).toBe("outreach");
  });

  it("goes by the company only when the event is gone", () => {
    expect(draftArea(null, "inbound")).toBe("inbound");
    expect(draftArea(undefined, "outreach")).toBe("outreach");
    expect(companyArea("inbound_email")).toBe("inbound");
    expect(companyArea("outbound")).toBe("outreach");
    expect(companyArea(null)).toBe("outreach");
  });
});

describe("a draft written again", () => {
  const row = (
    id: string,
    name: string,
    status: Draft["status"],
    created_at: string,
    org_id = "o1",
  ) => ({
    id,
    org_id,
    name,
    status,
    created_at,
  });
  const rows = [
    row("old", "draft-follow-up.md", "waiting", "2026-12-01T10:00:00Z"),
    row("new", "draft-follow-up.md", "waiting", "2026-12-02T10:00:00Z"),
    row("reply", "draft-reply.md", "waiting", "2026-12-01T09:00:00Z"),
    // Another company's file of the same name stands alone.
    row("other", "draft-follow-up.md", "waiting", "2026-11-01T10:00:00Z", "o2"),
    // Approved and dropped drafts are never replaced, and still replace an older waiting one.
    row("kept", "draft-first-message.md", "approved", "2026-11-20T10:00:00Z"),
    row("older", "draft-first-message.md", "waiting", "2026-11-19T10:00:00Z"),
    row("gone", "draft-x.md", "dropped", "2026-11-01T10:00:00Z"),
    row("gone2", "draft-x.md", "dropped", "2026-11-02T10:00:00Z"),
  ];

  it("leaves only the newest of a company's drafts of one name waiting", () => {
    expect([...replacedIds(rows)].sort()).toEqual(["old", "older"]);
    expect(countWaiting(rows)).toBe(3);
    expect(countWaiting(rows.filter((draft) => draft.id !== "new"))).toBe(3);
  });

  it("can't decide a replaced draft, and says why", () => {
    for (const action of ["approve", "drop", "edit", "restore"] as const)
      expect(canDo("waiting", action, true)).toBe(false);
    expect(refusal("waiting", "approve", true)).toMatch(/newer version/);
  });

  it("shows a replaced draft under Dropped, never under Waiting", () => {
    const marked = withReplaced(rows);
    expect(
      inStatusList(marked, "waiting")
        .map((draft) => draft.id)
        .sort(),
    ).toEqual(["new", "other", "reply"]);
    expect(
      inStatusList(marked, "dropped")
        .map((draft) => draft.id)
        .sort(),
    ).toEqual(["gone", "gone2", "old", "older"]);
    expect(inStatusList(marked, "approved").map((draft) => draft.id)).toEqual([
      "kept",
    ]);
  });
});
