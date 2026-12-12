import { describe, expect, it } from "vitest";
import {
  ASKABLE_KINDS,
  RETRYABLE_KINDS,
  askedFor,
  cameInBy,
  canRetry,
  columnName,
  aboutParts,
  fitParts,
  githubShort,
  hostOf,
  leadWhyFit,
  groupFiles,
  inFlight,
  isLongReport,
  latestDone,
  mailtoHref,
  newestEvent,
  nextStep,
  pendingFollowUp,
  pickFile,
  researchFiles,
  runState,
  runSummary,
  sortedFiles,
  waitingItems,
  wasResearched,
} from "@/lib/internal/inbound/lead-page";
import { mailReplies } from "@/lib/internal/inbound/rules";
import type { AgentEvent, AgentFile } from "@/lib/internal/inbound/schema";

const event = (over: Partial<AgentEvent>): AgentEvent => ({
  id: "e",
  created_at: "2026-11-27T10:00:00Z",
  created_by: null,
  org_id: "o",
  kind: "lead_created",
  payload: {},
  status: "done",
  attempts: 1,
  claimed_at: null,
  finished_at: "2026-11-27T10:05:00Z",
  error: "",
  report: "",
  done_items: [],
  waiting_items: [],
  next_items: [],
  ...over,
});

const file = (over: Partial<AgentFile>): AgentFile => ({
  id: "f",
  created_at: "2026-11-27T10:00:00Z",
  org_id: "o",
  event_id: null,
  name: "deck.pdf",
  storage_path: "p",
  content_type: "application/pdf",
  bytes: 1,
  kind: "deck_pdf",
  open_url: null,
  approved_to_send: false,
  approved_by: null,
  approved_at: null,
  ...over,
});

describe("lead page helpers", () => {
  it("picks the newest finished event, not a failed or queued one", () => {
    const events = [
      event({ id: "q", status: "queued", finished_at: null }),
      event({ id: "x", status: "failed" }),
      event({ id: "b", finished_at: "2026-11-27T12:00:00Z" }),
      event({ id: "a", finished_at: "2026-11-27T09:00:00Z" }),
    ];
    expect(latestDone(events)?.id).toBe("b");
    expect(latestDone([events[0]])).toBeNull();
    expect(inFlight(events)?.id).toBe("q");
  });

  it("offers Try again only for failed, askable, allowed events", () => {
    expect(
      canRetry({ status: "failed", kind: "lead_created" }, "lead", false),
    ).toBe(true);
    expect(
      canRetry({ status: "done", kind: "lead_created" }, "lead", false),
    ).toBe(false);
    expect(
      canRetry({ status: "failed", kind: "reply_received" }, "lead", true),
    ).toBe(false);
    expect(
      canRetry(
        { status: "failed", kind: "founder_answers" },
        "proposal",
        false,
      ),
    ).toBe(false);
    expect(
      canRetry({ status: "failed", kind: "founder_answers" }, "proposal", true),
    ).toBe(true);
    expect(
      canRetry({ status: "failed", kind: "lead_created" }, "won", true),
    ).toBe(false);
  });

  it("collapses long reports", () => {
    expect(isLongReport("short")).toBe(false);
    expect(isLongReport("x".repeat(300))).toBe(true);
    expect(isLongReport("a\nb\nc\nd\ne\nf")).toBe(true);
  });

  it("groups versions of one file name, newest first", () => {
    const groups = groupFiles([
      file({ id: "1", created_at: "2026-11-26T10:00:00Z" }),
      file({ id: "2", name: "brief.md", created_at: "2026-11-27T11:00:00Z" }),
      file({ id: "3", created_at: "2026-11-27T10:00:00Z" }),
    ]);
    expect(groups.map((g) => g.name)).toEqual(["brief.md", "deck.pdf"]);
    expect(groups[1].versions.map((v) => v.id)).toEqual(["3", "1"]);
  });

  it("puts decks first, then briefs, and the outline apart", () => {
    const { main, working } = sortedFiles([
      file({ id: "1", name: "outline.json", kind: "outline" }),
      file({ id: "2", name: "brief.pdf", kind: "brief" }),
      file({ id: "3", name: "deck.pptx", kind: "deck_pptx" }),
      file({ id: "4", name: "notes.txt", kind: "other" }),
      file({ id: "5", name: "deck.pdf", kind: "deck_pdf" }),
      file({
        id: "6",
        name: "deck.pdf",
        kind: "deck_pdf",
        created_at: "2026-11-26T10:00:00Z",
      }),
    ]);
    expect(main.map((g) => g.name)).toEqual([
      "deck.pdf",
      "deck.pptx",
      "brief.pdf",
      "notes.txt",
    ]);
    expect(main[0].versions.map((v) => v.id)).toEqual(["5", "6"]);
    expect(working.map((g) => g.name)).toEqual(["outline.json"]);
    expect(sortedFiles([])).toEqual({ main: [], working: [] });
  });

  it("folds the run notes with the working files", () => {
    const { main, working } = sortedFiles([
      file({ id: "1", name: "run-notes.md", kind: "other" }),
      file({ id: "2", name: "brief.md", kind: "brief" }),
    ]);
    expect(main.map((g) => g.name)).toEqual(["brief.md"]);
    expect(working.map((g) => g.name)).toEqual(["run-notes.md"]);
  });

  it("lists the research page's Markdown: briefs first, run notes apart", () => {
    const files = [
      file({
        id: "a",
        name: "proposal.md",
        kind: "proposal",
        created_at: "2026-12-04T10:00:00Z",
      }),
      file({
        id: "b",
        name: "brief.md",
        kind: "brief",
        created_at: "2026-12-03T10:00:00Z",
      }),
      file({
        id: "c",
        name: "brief.md",
        kind: "brief",
        created_at: "2026-12-04T09:00:00Z",
      }),
      file({
        id: "d",
        name: "run-notes.md",
        kind: "other",
        created_at: "2026-12-03T10:00:00Z",
      }),
      file({
        id: "e",
        name: "run-notes.md",
        kind: "other",
        created_at: "2026-12-04T09:00:00Z",
      }),
      file({ id: "f", name: "deck.pptx", kind: "deck_pptx" }),
      file({ id: "g", name: "brief.pdf", kind: "brief" }),
    ];
    const { documents, runs } = researchFiles(files);
    expect(documents.map((f) => f.id)).toEqual(["c", "b", "a"]);
    expect(runs.map((f) => f.id)).toEqual(["e", "d"]);
    expect(pickFile(documents, "B")?.id).toBe("b");
    expect(pickFile(documents, "missing")?.id).toBe("c");
    expect(pickFile(documents, ["b"])?.id).toBe("c");
    expect(pickFile([], undefined)).toBeNull();
  });
});

describe("what is next", () => {
  const research = event({
    id: "r",
    kind: "lead_created",
    created_at: "2026-11-25T10:00:00Z",
    finished_at: "2026-11-25T10:05:00Z",
  });
  const notes = event({
    id: "n",
    kind: "call_notes_added",
    waiting_items: ["Pilot price"],
    next_items: ["Final proposal"],
  });

  it("waits on the founders while the newest run asks for something", () => {
    expect(waitingItems([notes, research])).toEqual(["Pilot price"]);
    expect(
      nextStep({
        stage: "call_booked",
        column: "call_done",
        events: [notes, research],
        isFounder: true,
      }),
    ).toEqual({ type: "ask", kind: "founder_answers" });
    // Others can't answer, and nothing else is pushed at them instead.
    expect(
      nextStep({
        stage: "call_booked",
        column: "call_done",
        events: [notes, research],
        isFounder: false,
      }),
    ).toBeNull();
  });

  it("stops waiting once the answers are on their way", () => {
    const answers = event({
      id: "a",
      kind: "founder_answers",
      status: "queued",
      created_at: "2026-11-27T11:00:00Z",
      finished_at: null,
    });
    expect(waitingItems([answers, notes, research])).toEqual([]);
    expect(
      nextStep({
        stage: "call_booked",
        column: "call_done",
        events: [answers, notes, research],
        isFounder: true,
      }),
    ).toBeNull();
  });

  it("offers Try again when the newest run failed", () => {
    const failed = event({
      id: "f",
      status: "failed",
      created_at: "2026-11-28T10:00:00Z",
      error: "daily cap",
    });
    expect(
      nextStep({
        stage: "lead",
        column: "new",
        events: [failed],
        isFounder: false,
      }),
    ).toEqual({ type: "retry", event: failed });
    // A failed founders' run can't be tried again by someone else.
    const answers = event({
      ...failed,
      kind: "founder_answers",
    });
    expect(
      nextStep({
        stage: "call_booked",
        column: "call_done",
        events: [answers, research],
        isFounder: false,
      }),
    ).toEqual({ type: "ask", kind: "proposal_sent" });
  });

  it("follows the stage when nothing is waiting", () => {
    expect(
      nextStep({ stage: "lead", column: "new", events: [], isFounder: false }),
    ).toEqual({ type: "ask", kind: "lead_created" });
    expect(
      nextStep({
        stage: "lead",
        column: "brief_ready",
        events: [research],
        isFounder: true,
      }),
    ).toBeNull();
    expect(
      nextStep({
        stage: "call_booked",
        column: "brief_ready",
        events: [research],
        isFounder: true,
      }),
    ).toEqual({ type: "ask", kind: "call_notes_added" });
    const running = event({ status: "running", finished_at: null });
    expect(
      nextStep({
        stage: "call_booked",
        column: "new",
        events: [running],
        isFounder: true,
      }),
    ).toBeNull();
    expect(
      nextStep({ stage: "won", column: "won", events: [], isFounder: true }),
    ).toBeNull();
    expect(
      nextStep({
        stage: "proposal",
        column: "proposal",
        events: [research],
        isFounder: true,
      }),
    ).toBeNull();
  });

  it("knows whether the lead was ever researched", () => {
    expect(wasResearched([research])).toBe(true);
    expect(wasResearched([notes])).toBe(false);
    expect(newestEvent([research, notes])?.id).toBe("n");
    expect(newestEvent([])).toBeNull();
  });
});

describe("lead page words", () => {
  it("names the column the way the board does", () => {
    expect(columnName("call_done")).toBe("Call done");
    expect(columnName("brief_ready")).toBe("Brief ready");
    expect(columnName("new")).toBe("New");
  });

  it("says how the lead reached us", () => {
    expect(cameInBy("inbound_call")).toBe("Reached us by call");
    expect(cameInBy("inbound_email")).toBe("Reached us by mail");
    expect(cameInBy("conference")).toBe("");
  });

  it("links only plain mail addresses", () => {
    expect(mailtoHref("Priya@Kestrel.example")).toBe(
      "mailto:priya@kestrel.example",
    );
    expect(mailtoHref("x?bcc=a%40evil.example@kestrel.example")).toBeNull();
    expect(mailtoHref("not an address")).toBeNull();
    expect(mailtoHref(null)).toBeNull();
  });

  it("splits what they asked for into a subject and the rest", () => {
    expect(
      askedFor("Launch content\n\nWe launch a new SDK.", "inbound_call"),
    ).toEqual({ subject: "Launch content", body: "We launch a new SDK." });
    expect(askedFor("Partnership?", "inbound_email")).toEqual({
      subject: "Partnership?",
      body: "",
    });
    expect(askedFor("Just one paragraph.", "inbound_call")).toEqual({
      subject: "",
      body: "Just one paragraph.",
    });
    expect(askedFor("Line one\nline two", "inbound_email")).toEqual({
      subject: "",
      body: "Line one\nline two",
    });
    expect(askedFor("  ", "inbound_email")).toEqual({ subject: "", body: "" });
  });

  it("drops the machine line from why they fit", () => {
    expect(
      fitParts(
        "Fit: Strong - developer product, Series A\nShips an SDK every month.",
      ),
    ).toEqual({
      fit: {
        level: "strong",
        label: "Strong fit",
        reasons: "Developer product, Series A",
      },
      rest: "Ships an SDK every month.",
    });
    expect(fitParts("Fit: Weak")).toEqual({
      fit: { level: "weak", label: "Weak fit", reasons: "" },
      rest: "",
    });
    expect(fitParts("They ship SDKs.\n")).toEqual({
      fit: null,
      rest: "They ship SDKs.",
    });
  });

  it("splits why they fit the way the worker writes it", () => {
    const parts = leadWhyFit(
      [
        "Fit: Good - developer product",
        "GitHub: boat-dev/boat, 120 stars, last release 2026-11-02. Top repositories: boat (120 stars), x.",
        "Sources: https://boat.dev, https://www.ycombinator.com/companies/boat, https://boat.dev",
        "Written by the enrichment step on 2026-12-04 from public sources, without a model.",
      ].join("\n"),
    );
    expect(parts.fit).toEqual({
      level: "good",
      label: "Good fit",
      reasons: "Developer product",
    });
    expect(parts.github).toMatch(/^boat-dev\/boat, 120 stars/);
    expect(parts.sources).toEqual([
      "https://boat.dev/",
      "https://www.ycombinator.com/companies/boat",
    ]);
    expect(parts.checkedOn).toBe("2026-12-04");
    expect(parts.rest).toBe("");
    expect(githubShort(parts.github)).toBe("boat-dev/boat, 120 stars");
    expect(hostOf("https://www.ycombinator.com/companies/boat")).toBe(
      "ycombinator.com",
    );
  });

  it("copes with no Sources line", () => {
    const parts = leadWhyFit("Fit: Weak - tiny\nGitHub: a/b, 3 stars.");
    expect(parts.sources).toEqual([]);
    expect(parts.checkedOn).toBe("");
    expect(parts.github).toBe("a/b, 3 stars.");
  });

  it("keeps a hand-typed why_fit as plain text", () => {
    const parts = leadWhyFit("They ship SDKs.\nCall them in January.");
    expect(parts.fit).toBeNull();
    expect(parts.rest).toBe("They ship SDKs.\nCall them in January.");
    expect(parts.sources).toEqual([]);
  });

  it("drops a source that is not a web link", () => {
    const parts = leadWhyFit(
      "Fit: Good - x\nSources: javascript:alert(1), not a url, https://ok.dev",
    );
    expect(parts.sources).toEqual(["https://ok.dev/"]);
  });

  it("pulls industry and team size out of about", () => {
    expect(
      aboutParts("Boat provides VMs. Industry: Cloud. Team size: 11-50."),
    ).toEqual({
      text: "Boat provides VMs.",
      industry: "Cloud",
      teamSize: "11-50",
    });
    expect(aboutParts("Just text.")).toEqual({
      text: "Just text.",
      industry: "",
      teamSize: "",
    });
  });

  it("puts each run's state and result in words", () => {
    expect(runState({ id: "a", status: "done" }, "a")).toEqual({
      tone: "waiting",
      label: "Waiting on you",
    });
    expect(runState({ id: "a", status: "done" }, null).label).toBe("Done");
    expect(runState({ id: "a", status: "queued" }, null).label).toBe(
      "Waiting to start",
    );
    expect(runState({ id: "a", status: "failed" }, null).tone).toBe("failed");
    expect(
      runSummary({ report: "Brief ready.", done_items: ["Brief"] }),
    ).toEqual({ line: "Brief ready.", items: [], fold: "" });
    const long = "x".repeat(300);
    expect(
      runSummary({ report: long, done_items: ["Summary", "Draft"] }),
    ).toEqual({
      line: "Summary · Draft",
      items: ["Summary", "Draft"],
      fold: long,
    });
    expect(runSummary({ report: "", done_items: [] })).toEqual({
      line: "",
      items: [],
      fold: "",
    });
  });
});

describe("follow-ups, lookups and proposals on the lead page", () => {
  it("offers looking the company up again, never a follow-up of its own", () => {
    expect(ASKABLE_KINDS).toContain("refresh_profile");
    expect(ASKABLE_KINDS).not.toContain("follow_up_due");
    expect(RETRYABLE_KINDS).toContain("follow_up_due");
  });

  it("tries a failed follow-up again at Proposal only", () => {
    const failed = event({ kind: "follow_up_due", status: "failed" });
    expect(canRetry(failed, "proposal", false)).toBe(true);
    expect(canRetry(failed, "won", true)).toBe(false);
    expect(canRetry(failed, "call_booked", true)).toBe(false);
    expect(
      canRetry(
        event({ kind: "refresh_profile", status: "failed" }),
        "replied",
        false,
      ),
    ).toBe(true);
  });

  it("makes Try again the main button for a failed follow-up", () => {
    const failed = event({
      id: "f",
      kind: "follow_up_due",
      status: "failed",
      created_at: "2026-11-28T10:00:00Z",
    });
    expect(
      nextStep({
        stage: "proposal",
        column: "proposal",
        events: [failed, event({})],
        isFounder: false,
      }),
    ).toEqual({ type: "retry", event: failed });
  });

  it("lists a proposal with the main files, after the decks and before the brief", () => {
    const { main, working } = sortedFiles([
      file({ id: "1", name: "brief.pdf", kind: "brief" }),
      file({ id: "2", name: "proposal.pdf", kind: "proposal" }),
      file({ id: "3", name: "deck.pptx", kind: "deck_pptx" }),
      file({ id: "4", name: "deck.pdf", kind: "deck_pdf" }),
      file({ id: "5", name: "outline.json", kind: "outline" }),
    ]);
    expect(main.map((group) => group.name)).toEqual([
      "deck.pdf",
      "deck.pptx",
      "proposal.pdf",
      "brief.pdf",
    ]);
    expect(working.map((group) => group.name)).toEqual(["outline.json"]);
  });

  it("shows the follow-up date only at Proposal, and not once they replied", () => {
    const org = {
      id: "o",
      stage: "proposal",
      source: "inbound_call",
      follow_up_on: "2026-12-05",
    };
    const sent = event({
      kind: "proposal_sent",
      created_at: "2026-11-25T10:00:00Z",
    });
    const reply = event({
      kind: "reply_received",
      created_at: "2026-11-27T10:00:00Z",
    });
    expect(pendingFollowUp(org, [sent])).toBe("2026-12-05");
    expect(pendingFollowUp(org, [reply, sent])).toBeNull();
    // Set again by a person after the reply: shown.
    expect(pendingFollowUp(org, [reply, sent], "2026-11-28T10:00:00Z")).toBe(
      "2026-12-05",
    );
    expect(pendingFollowUp({ ...org, stage: "won" }, [sent])).toBeNull();
    expect(pendingFollowUp({ ...org, follow_up_on: null }, [sent])).toBeNull();
    expect(pendingFollowUp({ ...org, source: "outbound" }, [sent])).toBeNull();
  });

  it("agrees with the daily job on mail replies and dates with no proposal", () => {
    const org = {
      id: "o",
      stage: "proposal",
      source: "inbound_email",
      follow_up_on: "2026-12-05",
    };
    const sent = event({
      kind: "proposal_sent",
      created_at: "2026-11-25T10:00:00Z",
    });
    const mail = mailReplies([
      { org_id: "o", received_at: "2026-11-26T08:00:00Z", label: "" },
    ]);
    expect(pendingFollowUp(org, [sent, ...mail])).toBeNull();
    // A date left over from Outreach: nothing will fire, so nothing shows.
    expect(pendingFollowUp(org, [])).toBeNull();
    // Unless a person set it here.
    expect(pendingFollowUp(org, [], "2026-11-28T10:00:00Z")).toBe("2026-12-05");
  });
});

describe("a lookup of the company is never the latest result", () => {
  const brief = event({
    id: "brief",
    kind: "lead_created",
    created_at: "2026-11-27T10:00:00Z",
    finished_at: "2026-11-27T10:05:00Z",
    waiting_items: ["Pilot price"],
    next_items: ["Final proposal"],
  });
  const lookup = (over: Partial<AgentEvent>) =>
    event({
      id: "lookup",
      kind: "refresh_profile",
      created_at: "2026-11-28T10:00:00Z",
      finished_at: "2026-11-28T10:01:00Z",
      ...over,
    });

  it("keeps what the agent waits on and what is next after a lookup", () => {
    const events = [lookup({}), brief];
    expect(latestDone(events)?.id).toBe("brief");
    expect(waitingItems(events)).toEqual(["Pilot price"]);
    expect(
      nextStep({
        stage: "call_booked",
        column: "brief_ready",
        events,
        isFounder: true,
      }),
    ).toEqual({ type: "ask", kind: "founder_answers" });
  });

  it("never makes a failed lookup the main button, and a running one holds nothing up", () => {
    for (const status of ["failed", "running", "queued"] as const) {
      expect(
        nextStep({
          stage: "call_booked",
          column: "brief_ready",
          events: [lookup({ status, finished_at: null }), brief],
          isFounder: true,
        }),
      ).toEqual({ type: "ask", kind: "founder_answers" });
    }
    // Its own timeline line still offers Try again.
    expect(canRetry(lookup({ status: "failed" }), "call_booked", false)).toBe(
      true,
    );
  });
});
