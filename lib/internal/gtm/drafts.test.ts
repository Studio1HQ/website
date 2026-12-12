import { beforeEach, describe, expect, it, vi } from "vitest";

// The drafts' reads and decisions with the database in memory: who may
// decide, what each decision writes, and what each page may read. A table
// named in `missing` answers the way PostgREST does before the migration.
const missing = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/supabase-server", async () => {
  const { fakeSupabase } = await import("@/lib/internal/team/test-db");
  const gone = (table: string) => ({
    ok: false as const,
    message: `404 {"code":"PGRST205","message":"Could not find the table 'public.${table}'"}`,
  });
  return {
    ...fakeSupabase,
    selectRows: async (table: string, query: URLSearchParams) =>
      missing.has(table) ? gone(table) : fakeSupabase.selectRows(table, query),
    updateRows: async (
      table: string,
      query: URLSearchParams,
      patch: Record<string, unknown>,
    ) =>
      missing.has(table)
        ? gone(table)
        : fakeSupabase.updateRows(table, query, patch),
  };
});
vi.mock("@/lib/internal/team/audit", () => ({ audit: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
  revalidateTag: vi.fn(),
}));

const { db } = await import("@/lib/internal/team/test-db");
const { audit } = await import("@/lib/internal/team/audit");
const {
  decideDraft,
  listDrafts,
  listFilesToApprove,
  listOrgDrafts,
  waitingDraftCount,
} = await import("@/lib/internal/gtm/drafts");

const LEAD = "11111111-1111-4111-8111-111111111111";
const PROSPECT = "22222222-2222-4222-8222-222222222222";
const DRAFT = "33333333-3333-4333-8333-333333333333";
const FOUNDER = { email: "arindam@studio1hq.com" };
const TEAM = { email: "priya@studio1hq.com" };
const INBOUND_ONLY = { roles: ["inbound_manager" as const] };
const OUTREACH_ONLY = { roles: ["outreach_manager" as const] };

function seed(status = "waiting", orgId = LEAD) {
  db.add(
    "outreach_orgs",
    {
      id: LEAD,
      name: "Acme Cloud",
      source: "inbound_call",
      stage: "proposal",
      kind: "client",
    },
    {
      id: PROSPECT,
      name: "Orbit CLI",
      source: "outbound",
      stage: "lead",
      kind: "client",
    },
  );
  db.add("outreach_contacts", {
    org_id: LEAD,
    email: "priya@acme.dev",
    is_primary: true,
  });
  db.add("outreach_contacts", {
    org_id: PROSPECT,
    email: "Sam <sam@orbit.dev>",
    is_primary: true,
  });
  db.add("agent_drafts", {
    id: DRAFT,
    org_id: orgId,
    name: "draft-follow-up.md",
    kind: "follow_up",
    channel: "email",
    subject: "Following up",
    body: "Hi Priya,\n\nChecking in.",
    status,
    final_subject: null,
    final_body: null,
    decided_by: null,
    decided_at: null,
  });
}

const row = () => db.rows("agent_drafts")[0];

beforeEach(() => {
  db.reset();
  missing.clear();
  vi.mocked(audit).mockClear();
});

describe("deciding a draft", () => {
  it("is for the founders only, checked here too", async () => {
    seed();
    expect(await decideDraft(DRAFT, "approve", TEAM)).toEqual({
      ok: false,
      message: "Only the founders can do that.",
    });
    expect(row().status).toBe("waiting");
    expect(audit).not.toHaveBeenCalled();
  });

  it("approves a waiting draft once, on the audit trail", async () => {
    seed();
    const result = await decideDraft(DRAFT, "approve", FOUNDER);
    expect(result).toMatchObject({
      ok: true,
      draft: { status: "approved", decided_by: "arindam@studio1hq.com" },
    });
    expect(row()).toMatchObject({
      status: "approved",
      decided_by: "arindam@studio1hq.com",
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "arindam@studio1hq.com",
        area: "inbound",
        action: "approved draft",
        subject: LEAD,
        detail: expect.objectContaining({
          draft_id: DRAFT,
          company: "lead",
          status_after: "approved",
        }),
      }),
    );
    // Approved is final: no second approval, no edit, no drop.
    for (const action of ["approve", "edit", "drop", "restore"] as const)
      expect(
        await decideDraft(DRAFT, action, FOUNDER, { subject: "x", body: "y" }),
      ).toMatchObject({ ok: false });
  });

  it("keeps the agent's words when a founder edits, and marks a prospect's draft", async () => {
    seed("waiting", PROSPECT);
    const result = await decideDraft(DRAFT, "edit", FOUNDER, {
      subject: "Following up",
      body: "Hi Sam, short note.",
    });
    expect(result).toMatchObject({
      ok: true,
      draft: {
        status: "waiting",
        final_subject: null,
        final_body: "Hi Sam, short note.",
      },
    });
    expect(row()).toMatchObject({
      subject: "Following up",
      body: "Hi Priya,\n\nChecking in.",
      final_body: "Hi Sam, short note.",
    });
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "edited draft",
        detail: expect.objectContaining({
          company: "prospect",
          body_edited: true,
        }),
      }),
    );
    expect(
      await decideDraft(DRAFT, "edit", FOUNDER, { subject: "", body: "  " }),
    ).toMatchObject({ ok: false });
  });

  it("drops a draft and can bring it back to waiting", async () => {
    seed();
    expect(await decideDraft(DRAFT, "drop", FOUNDER)).toMatchObject({
      ok: true,
    });
    expect(row().status).toBe("dropped");
    expect(await decideDraft(DRAFT, "approve", FOUNDER)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Bring it back/),
    });
    expect(await decideDraft(DRAFT, "restore", FOUNDER)).toMatchObject({
      ok: true,
    });
    expect(row()).toMatchObject({
      status: "waiting",
      decided_by: null,
      decided_at: null,
    });
  });

  it("refuses a draft that changed in between, and a missing one", async () => {
    seed();
    // The other founder drops it after it was read, before this approval saves.
    db.failUpdates((table) => {
      if (table === "agent_drafts") row().status = "dropped";
      return false;
    });
    expect(await decideDraft(DRAFT, "approve", FOUNDER)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/changed this draft/),
    });
    expect(row().status).toBe("dropped");
    expect(audit).not.toHaveBeenCalled();
    db.failUpdates(null);
    expect(await decideDraft("not-an-id", "approve", FOUNDER)).toMatchObject({
      ok: false,
    });
    expect(
      await decideDraft(
        "44444444-4444-4444-8444-444444444444",
        "approve",
        FOUNDER,
      ),
    ).toMatchObject({
      ok: false,
      message: expect.stringMatching(/isn't there/),
    });
  });

  it("says to run the migration before it has run", async () => {
    missing.add("agent_drafts");
    expect(await decideDraft(DRAFT, "approve", FOUNDER)).toMatchObject({
      ok: false,
      message: expect.stringMatching(/20261201100000_agent_gtm\.sql/),
    });
  });
});

describe("reading drafts", () => {
  it("lists drafts with their company and a plain contact address", async () => {
    seed();
    db.add("agent_drafts", {
      org_id: PROSPECT,
      name: "draft-first-message.md",
      kind: "first_message",
      channel: "linkedin",
      subject: "",
      body: "Hi Sam",
      status: "waiting",
    });
    const result = await listDrafts({
      kind: "",
      channel: "",
      status: "waiting",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const byOrg = Object.fromEntries(
      result.value.map((draft) => [draft.org_id, draft.company]),
    );
    expect(byOrg[LEAD]).toEqual({
      id: LEAD,
      name: "Acme Cloud",
      area: "inbound",
      href: `/inbound/${LEAD}`,
      contactEmail: "priya@acme.dev",
    });
    // Not a plain address: no Open in mail for it.
    expect(byOrg[PROSPECT]).toMatchObject({
      area: "outreach",
      href: `/outreach/${PROSPECT}`,
      contactEmail: null,
    });
    const linkedin = await listDrafts({
      kind: "",
      channel: "linkedin",
      status: "waiting",
    });
    expect(linkedin.ok && linkedin.value.map((draft) => draft.org_id)).toEqual([
      PROSPECT,
    ]);
  });

  it("shows a company's drafts only to people with its area", async () => {
    seed();
    expect(await listOrgDrafts(LEAD, INBOUND_ONLY)).toMatchObject({
      company: { area: "inbound" },
      drafts: [{ id: DRAFT }],
    });
    expect(await listOrgDrafts(LEAD, OUTREACH_ONLY)).toBeNull();
    expect(await listOrgDrafts(PROSPECT, OUTREACH_ONLY)).toBeNull();
  });

  it("shows nothing at all before the migration, and counts 0", async () => {
    seed();
    missing.add("agent_drafts");
    expect(await listOrgDrafts(LEAD, INBOUND_ONLY)).toBeNull();
    expect(
      await listDrafts({ kind: "", channel: "", status: "waiting" }),
    ).toMatchObject({ ok: false, missing: true });
    expect(await waitingDraftCount()).toBe(0);
  });

  it("counts the drafts waiting", async () => {
    seed();
    db.add("agent_drafts", {
      org_id: LEAD,
      name: "b",
      status: "approved",
      body: "x",
    });
    expect(await waitingDraftCount()).toBe(1);
  });
});

describe("files waiting for approval", () => {
  it("lists the newest version of each sendable file not yet approved, for open companies", async () => {
    seed();
    const old = "2026-11-01T10:00:00Z";
    const now = "2026-12-01T10:00:00Z";
    db.add(
      "agent_files",
      // A deck whose newest version is approved: nothing waits.
      {
        org_id: LEAD,
        name: "deck.pdf",
        kind: "deck_pdf",
        approved_to_send: false,
        created_at: old,
      },
      {
        org_id: LEAD,
        name: "deck.pdf",
        kind: "deck_pdf",
        approved_to_send: true,
        created_at: now,
      },
      // A proposal with a new version waiting.
      {
        org_id: LEAD,
        name: "proposal.pdf",
        kind: "proposal",
        approved_to_send: true,
        created_at: old,
      },
      {
        id: "55555555-5555-4555-8555-555555555555",
        org_id: LEAD,
        name: "proposal.pdf",
        kind: "proposal",
        approved_to_send: false,
        created_at: now,
      },
      // A one-pager for a prospect.
      {
        org_id: PROSPECT,
        name: "one-pager.pdf",
        kind: "one_pager",
        approved_to_send: false,
        created_at: now,
      },
      // Not sendable: a brief.
      {
        org_id: LEAD,
        name: "brief.md",
        kind: "brief",
        approved_to_send: false,
        created_at: now,
      },
    );
    db.add("outreach_orgs", {
      id: "66666666-6666-4666-8666-666666666666",
      name: "Won Co",
      source: "inbound_call",
      stage: "won",
    });
    db.add("agent_files", {
      org_id: "66666666-6666-4666-8666-666666666666",
      name: "deck.pdf",
      kind: "deck_pdf",
      approved_to_send: false,
    });
    const result = await listFilesToApprove();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value.map((file) => [file.company.name, file.name]).sort(),
    ).toEqual([
      ["Acme Cloud", "proposal.pdf"],
      ["Orbit CLI", "one-pager.pdf"],
    ]);
  });
});

describe("a draft's area, by the event that made it", () => {
  const KIT = "77777777-7777-4777-8777-777777777777";
  const FOLLOW = "88888888-8888-4888-8888-888888888888";

  it("keeps a lead's draft with Inbound after the company looks like a prospect", async () => {
    seed("waiting", PROSPECT);
    db.add("agent_events", {
      id: FOLLOW,
      org_id: PROSPECT,
      kind: "follow_up_due",
      status: "done",
    });
    row().event_id = FOLLOW;
    expect(await listOrgDrafts(PROSPECT, OUTREACH_ONLY)).toBeNull();
    expect(await listOrgDrafts(PROSPECT, INBOUND_ONLY)).toMatchObject({
      drafts: [{ id: DRAFT }],
    });
    await decideDraft(DRAFT, "drop", FOUNDER);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ company: "lead" }),
      }),
    );
  });

  it("keeps a prospect kit's draft with Outreach after the company moves to Inbound", async () => {
    seed("waiting", LEAD);
    db.add("agent_events", {
      id: KIT,
      org_id: LEAD,
      kind: "prospect_kit",
      status: "done",
    });
    row().event_id = KIT;
    expect(await listOrgDrafts(LEAD, INBOUND_ONLY)).toBeNull();
    expect(await listOrgDrafts(LEAD, OUTREACH_ONLY)).toMatchObject({
      drafts: [{ id: DRAFT }],
    });
    await decideDraft(DRAFT, "drop", FOUNDER);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({ company: "prospect" }),
      }),
    );
  });

  it("goes by the company once the event is gone", async () => {
    seed("waiting", LEAD);
    row().event_id = KIT; // no such event any more
    expect(await listOrgDrafts(LEAD, INBOUND_ONLY)).toMatchObject({
      drafts: [{ id: DRAFT }],
    });
    expect(await listOrgDrafts(LEAD, OUTREACH_ONLY)).toBeNull();
  });

  it("shows each person only the drafts of their area on a mixed company", async () => {
    seed("waiting", LEAD);
    db.add("agent_events", {
      id: KIT,
      org_id: LEAD,
      kind: "prospect_kit",
      status: "done",
    });
    db.add("agent_drafts", {
      org_id: LEAD,
      event_id: KIT,
      name: "draft-first-message.md",
      status: "waiting",
      body: "Hi",
    });
    const inbound = await listOrgDrafts(LEAD, INBOUND_ONLY);
    expect(
      inbound && inbound !== "error" && inbound.drafts.map((draft) => draft.id),
    ).toEqual([DRAFT]);
  });
});

describe("whom Open in mail goes to", () => {
  it("is never a contact marked do not contact, and nobody when only they are left", async () => {
    seed();
    db.rows("outreach_contacts")[0].do_not_contact = true;
    db.add("outreach_contacts", {
      org_id: LEAD,
      email: "dev@acme.dev",
      is_primary: false,
      created_at: "2026-11-02T00:00:00Z",
      do_not_contact: false,
    });
    const listed = await listDrafts({
      kind: "",
      channel: "",
      status: "waiting",
    });
    expect(listed.ok && listed.value[0].company.contactEmail).toBe(
      "dev@acme.dev",
    );
    db.rows("outreach_contacts")[2].do_not_contact = true;
    const none = await listDrafts({ kind: "", channel: "", status: "waiting" });
    expect(none.ok && none.value[0].company.contactEmail).toBeNull();
    const panel = await listOrgDrafts(LEAD, INBOUND_ONLY);
    expect(panel && panel !== "error" && panel.company.contactEmail).toBeNull();
  });
});

describe("a draft the agent wrote again", () => {
  const NEWER = "99999999-9999-4999-8999-999999999999";
  function rewrite() {
    seed();
    row().created_at = "2026-12-01T10:00:00Z";
    db.add("agent_drafts", {
      id: NEWER,
      org_id: LEAD,
      name: "draft-follow-up.md",
      kind: "follow_up",
      channel: "email",
      subject: "Following up",
      body: "Hi Priya, corrected.",
      status: "waiting",
      created_at: "2026-12-02T10:00:00Z",
    });
  }

  it("waits only once: the newest, in the list and in every count", async () => {
    rewrite();
    const waiting = await listDrafts({
      kind: "",
      channel: "",
      status: "waiting",
    });
    expect(waiting.ok && waiting.value.map((draft) => draft.id)).toEqual([
      NEWER,
    ]);
    expect(await waitingDraftCount()).toBe(1);
    const dropped = await listDrafts({
      kind: "",
      channel: "",
      status: "dropped",
    });
    expect(
      dropped.ok && dropped.value.map((draft) => [draft.id, draft.replaced]),
    ).toEqual([[DRAFT, true]]);
    const panel = await listOrgDrafts(LEAD, INBOUND_ONLY);
    expect(
      panel &&
        panel !== "error" &&
        panel.drafts.map((draft) => [draft.id, draft.replaced]),
    ).toEqual([
      [NEWER, false],
      [DRAFT, true],
    ]);
  });

  it("can't approve, edit or drop the older one", async () => {
    rewrite();
    for (const action of ["approve", "edit", "drop"] as const)
      expect(
        await decideDraft(DRAFT, action, FOUNDER, { subject: "x", body: "y" }),
      ).toMatchObject({
        ok: false,
        message: expect.stringMatching(/newer version/),
      });
    expect(row().status).toBe("waiting");
    expect(await decideDraft(NEWER, "approve", FOUNDER)).toMatchObject({
      ok: true,
    });
    // Approved and dropped drafts are never replaced.
    expect(await waitingDraftCount()).toBe(0);
  });
});
