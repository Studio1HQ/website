import { describe, expect, it } from "vitest";
import {
  checkFrom,
  clientGroup,
  dayRange,
  daysAgo,
  guessPiece,
  isOneOff,
  lastWork,
  linkIn,
  pauseState,
  readySteps,
  reminderText,
  toCheck,
  untickRepeats,
} from "@/lib/internal/clients/overview";
import type { Engagement } from "@/lib/internal/clients/schema";

const TODAY = "2026-12-28";
const active = { status: "active" as const, archived_at: null };
const work = (
  starts_on: string | null,
  ends_on: string | null,
  status: Engagement["status"] = "active",
) => ({ status, starts_on, ends_on });

describe("which group a client is in", () => {
  it("reads the dates, not just the status someone last picked", () => {
    expect(clientGroup(active, [work(null, null)], TODAY)).toBe("running");
    expect(clientGroup(active, [work("2026-12-05", "2027-01-10")], TODAY)).toBe(
      "running",
    );
    expect(clientGroup(active, [work("2027-01-01", "2027-01-31")], TODAY)).toBe(
      "starting",
    );
    expect(clientGroup(active, [work("2026-12-02", "2026-12-20")], TODAY)).toBe(
      "wrapUp",
    );
    // Its last day still counts.
    expect(clientGroup(active, [work("2026-12-02", TODAY)], TODAY)).toBe(
      "running",
    );
    // One ended, one going: still running.
    expect(
      clientGroup(
        active,
        [work("2026-11-25", "2026-12-07"), work("2026-12-20", null)],
        TODAY,
      ),
    ).toBe("running");
  });

  it("lets a pause, an end or a first talk decide", () => {
    expect(
      clientGroup(
        { status: "paused", archived_at: null },
        [work(null, null)],
        TODAY,
      ),
    ).toBe("paused");
    expect(
      clientGroup(
        { status: "ended", archived_at: null },
        [work(null, null)],
        TODAY,
      ),
    ).toBe("past");
    expect(
      clientGroup(
        { status: "active", archived_at: "2026-12-01" },
        [work(null, null)],
        TODAY,
      ),
    ).toBe("past");
    expect(
      clientGroup({ status: "prospect", archived_at: null }, [], TODAY),
    ).toBe("talking");
    expect(clientGroup(active, [], TODAY)).toBe("starting");
  });

  it("knows a one-off from a month that repeats", () => {
    expect(isOneOff([{ type: "campaign" }])).toBe(true);
    expect(isOneOff([{ type: "campaign" }, { type: "devrel_retainer" }])).toBe(
      false,
    );
    expect(isOneOff([])).toBe(false);
  });
});

describe("finished tasks as pieces", () => {
  it("ticks what the client gets", () => {
    const kinds = Object.fromEntries(
      [
        "Published the Software Factory article on X",
        "Posted on X about choosing a post-training method with Token Factory",
        "Sent the hot-loading post for the Token Factory account",
        "Record Prompt Caching Demo Clip + X Post",
        "Opened the cookbook PR for the Deep Agents software factory recipe",
        "Build a Software Factory Project with LangChain",
        "Write X post+ Video for GLM 5.4",
        "Posted the MCP Gateways video on LinkedIn",
        "Published the MCP Gateways video on YouTube",
        "Drafted the Geniffy case study",
        "Trina HN launch",
        "Showed the Token Factory demo at DevFest Nepal",
      ].map((title) => {
        const guess = guessPiece(title);
        expect(guess.tick, title).toBe(true);
        return [title.slice(0, 24), guess.kind];
      }),
    );
    expect(kinds).toEqual({
      "Published the Software F": "blog",
      "Posted on X about choosi": "social_post",
      "Sent the hot-loading pos": "social_post",
      "Record Prompt Caching De": "video",
      "Opened the cookbook PR f": "cookbook_pr",
      "Build a Software Factory": "demo",
      "Write X post+ Video for ": "social_post",
      "Posted the MCP Gateways ": "social_post",
      "Published the MCP Gatewa": "video",
      "Drafted the Geniffy case": "case_study",
      "Trina HN launch": "launch_post",
      "Showed the Token Factory": "talk",
    });
  });

  it("leaves talking, planning and chasing unticked", () => {
    for (const title of [
      "Planned the week's Nebius content with Shivam",
      "Measure Sync with GD",
      "Geniffy payment reminder",
      "Reviewed Shivam's PolyAI blog and followed up with the PolyAI team",
      "Followed up on the cookbook PR and upcoming models with the Nebius team",
      "Went through the campaign gaps with Indrajit and planned the next push",
      "Jozu new invoice and blog check",
      "MCP Gateways video: pinned the comment, invited Studio1 as collaborator and answered 3 LinkedIn comments",
      "Taku Wrap up and Review (David)",
      "Test GLM 5.4 on real task",
      "BD remaining Release",
      "Recorded the MCP Gateways video and sent it for editing",
    ])
      expect(guessPiece(title).tick, title).toBe(false);
  });

  it("spots what the client already has", () => {
    expect(guessPiece("Sent the final MCP Gateways video for review")).toEqual({
      kind: "video",
      tick: true,
      withClient: true,
    });
    expect(
      guessPiece("Published the MCP Gateways video on YouTube").withClient,
    ).toBe(false);
  });

  it("offers this month's and last month's, never ones already dealt with", () => {
    expect(checkFrom(TODAY)).toBe("2026-12-01");
    expect(checkFrom("2027-01-05")).toBe("2026-12-01");
    expect(checkFrom("2027-02-05")).toBe("2027-01-01");
    const task = (
      done_on: string,
      deliverable_id: string | null = null,
      checked = false,
    ) => ({ done_on, deliverable_id, checked });
    expect(
      toCheck(
        [
          task("2026-12-10"),
          task("2026-11-30"),
          task("2026-12-11", "piece"),
          task("2026-12-12", null, true),
        ],
        TODAY,
      ),
    ).toHaveLength(1);
  });

  it("ticks one post once, however many worked on it", () => {
    const item = (link: string | null, tick = true) => ({ link, tick });
    const ticks = untickRepeats([
      item("https://x.com/a/status/1"),
      item("https://x.com/a/status/1?s=20"),
      item(null),
      item(null),
      item("https://www.youtube.com/watch?v=aaa"),
      item("https://www.youtube.com/watch?v=bbb"),
    ]).map((entry) => entry.tick);
    expect(ticks).toEqual([true, false, true, true, true, true]);
  });

  it("finds the link in the notes", () => {
    expect(linkIn("Live: https://x.com/a/status/1.")).toBe(
      "https://x.com/a/status/1",
    );
    expect(linkIn("no link")).toBeNull();
  });
});

describe("how it's going", () => {
  it("takes the last day anything was finished", () => {
    expect(
      lastWork(
        [{ done_on: "2026-12-15" }],
        [{ published_at: "2026-12-17T06:30:00Z" }, { published_at: null }],
      ),
    ).toBe("2026-12-17");
    expect(lastWork([], [])).toBeNull();
    expect(daysAgo("2026-12-28", TODAY).text).toBe("today");
    expect(daysAgo("2026-12-27", TODAY).text).toBe("yesterday");
    expect(daysAgo("2026-12-15", TODAY)).toEqual({
      days: 13,
      text: "13 days ago",
      quiet: true,
    });
  });

  it("writes a range once", () => {
    const day = (value: string) => value;
    expect(dayRange("2027-01-01", "2027-01-31", day)).toBe("1 to 2027-01-31");
    expect(dayRange("2026-12-05", "2027-01-10", day)).toBe(
      "2026-12-05 to 2027-01-10",
    );
  });

  it("says when a pause is over", () => {
    expect(pauseState({ paused_until: "2027-01-28" }, TODAY)).toEqual({
      until: "2027-01-28",
      due: false,
    });
    expect(pauseState({ paused_until: TODAY }, TODAY).due).toBe(true);
    expect(pauseState({}, TODAY)).toEqual({ until: null, due: false });
  });

  it("writes the reminder", () => {
    const text = reminderText({
      contact: "Abdul Raja",
      from: "Arindam",
      today: TODAY,
      day: (value) => value.slice(5),
      pieces: [
        {
          title: "SWE-bench write-up",
          since: "2026-11-20",
          link: "https://docs.google.com/x",
        },
        { title: "Codetrail launch post", since: "2026-11-22", link: null },
      ],
    });
    expect(text).toContain("Hi Abdul,");
    expect(text).toContain("2 pieces are waiting on you:");
    expect(text).toContain(
      "- SWE-bench write-up, since 11-20: https://docs.google.com/x",
    );
    expect(text).toContain("- Codetrail launch post, since 11-22\n");
    expect(text).toContain("by 12-31?");
  });

  it("asks for stars only on growth work", () => {
    const input = {
      client: { contact_name: "Julien", contact_email: null },
      planned: false,
      month: "January",
      stars: false,
      links: 0,
    };
    const growth = readySteps({
      ...input,
      engagement: {
        type: "github_growth",
        starts_on: "2027-01-01",
        ends_on: "2027-01-31",
        owner: "a@b.c",
      },
    });
    expect(growth.map((step) => [step.key, step.done])).toEqual([
      ["dates", true],
      ["contact", true],
      ["owner", true],
      ["plan", false],
      ["stars", false],
      ["links", false],
    ]);
    expect(
      readySteps({ ...input, engagement: null }).some(
        (step) => step.key === "stars",
      ),
    ).toBe(false);
  });
});
