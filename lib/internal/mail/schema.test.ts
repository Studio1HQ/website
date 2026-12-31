import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bannerFor } from "@/lib/internal/email-banners";
import { unfilledParts } from "@/lib/internal/email-templates";
import {
  MAIL_STARTERS,
  cleanImportContact,
  cleanMailTag,
  cleanMailTags,
  contactsFromRows,
  guessColumns,
  parseCsv,
  starterFor,
  tagArray,
} from "@/lib/internal/mail/schema";

describe("parseCsv", () => {
  it("reads quoted cells, doubled quotes, line breaks inside quotes and CRLF", () => {
    const rows = parseCsv(
      '﻿Name,Email,Note\r\n"Sharma, Priya",priya@example.com,"said ""hi""\nthen left"\r\n\r\nRavi,ravi@example.com,\n',
    );
    expect(rows).toEqual([
      ["Name", "Email", "Note"],
      ["Sharma, Priya", "priya@example.com", 'said "hi"\nthen left'],
      ["Ravi", "ravi@example.com", ""],
    ]);
  });

  it("uses semicolons or tabs when the header does", () => {
    expect(parseCsv("Email;Name\na@x.com;A")).toEqual([
      ["Email", "Name"],
      ["a@x.com", "A"],
    ]);
    expect(parseCsv("Email\tName\na@x.com\tA")).toEqual([
      ["Email", "Name"],
      ["a@x.com", "A"],
    ]);
  });
});

describe("guessColumns", () => {
  it("finds a Google Form's email and full-name columns", () => {
    expect(
      guessColumns([
        "Timestamp",
        "Email Address",
        "Your Name",
        "Team Name",
        "GitHub ID",
      ]),
    ).toEqual({
      email: 1,
      name: 2,
      firstName: null,
      lastName: null,
    });
  });

  it("takes first and last name columns, and never a team or college name", () => {
    expect(
      guessColumns(["First name", "Last name", "College Name", "E-mail"]),
    ).toEqual({
      email: 3,
      name: null,
      firstName: 0,
      lastName: 1,
    });
  });

  it("falls back to the column that holds addresses", () => {
    const sample = [
      ["Priya", "priya@example.com"],
      ["Ravi", "ravi@example.com"],
    ];
    expect(guessColumns(["Who", "Contact"], sample).email).toBe(1);
  });
});

describe("contactsFromRows", () => {
  const rows = [
    ["Name", "Email", "GitHub"],
    ["Priya Sharma", "Priya@Example.com", "priya"],
    ["Priya again", "priya@example.com", "p2"],
    ["Nobody", "not-an-email", ""],
    ["", "mailto:ravi@example.com", ""],
  ];

  it("keeps one row per address, lowercased, and keeps the other columns as fields", () => {
    const preview = contactsFromRows(rows, {
      email: 1,
      name: 0,
      firstName: null,
      lastName: null,
    });
    expect(preview.contacts).toEqual([
      {
        email: "priya@example.com",
        name: "Priya Sharma",
        fields: { GitHub: "priya" },
      },
      { email: "ravi@example.com", name: "", fields: {} },
    ]);
    expect(preview.duplicates).toBe(1);
    expect(preview.invalid).toEqual([{ row: 4, value: "not-an-email" }]);
  });

  it("joins first and last names", () => {
    const preview = contactsFromRows(
      [
        ["First", "Last", "Email"],
        ["Priya", "Sharma", "p@example.com"],
      ],
      { email: 2, name: null, firstName: 0, lastName: 1 },
    );
    expect(preview.contacts[0].name).toBe("Priya Sharma");
  });
});

describe("tags", () => {
  it("keeps names and marks but drops what would break an array filter", () => {
    expect(cleanMailTag("  BuildX'26 × Corsair ")).toBe("BuildX'26 × Corsair");
    expect(cleanMailTag('Past "hackathon", {x}')).toBe("Past hackathon x");
    expect(cleanMailTag("   ")).toBeNull();
    expect(cleanMailTags(["A", "A", "", 3, "B"])).toEqual(["A", "B"]);
  });

  it("quotes each tag in a PostgREST array literal", () => {
    expect(tagArray(["Past hackathon", "HackSpire'26"])).toBe(
      '{"Past hackathon","HackSpire\'26"}',
    );
  });

  it("checks an imported row again on the server", () => {
    expect(
      cleanImportContact({
        email: " A@X.com ",
        name: "  Ann  Lee ",
        tags: ["x", "{y}"],
        fields: { GitHub: " ann " },
      }),
    ).toEqual({
      email: "a@x.com",
      name: "Ann Lee",
      fields: { GitHub: "ann" },
      tags: ["x", "y"],
    });
    expect(cleanImportContact({ email: "nope" })).toBeNull();
  });
});

describe("starters", () => {
  it("count every Buildathon invite as the same email, so nobody gets two", () => {
    expect(starterFor("buildathon-past-participants").sameAs).toContain(
      "buildathon-invite",
    );
    expect(starterFor("buildathon-invite").sameAs).toContain(
      "campaign:buildathon-past-participants",
    );
    expect(starterFor("unknown").key).toBe("custom");
  });

  it("have no placeholders left to fill in", () => {
    for (const key of [
      "buildathon-past-participants",
      "buildathon-invite",
      "buildathon-final-list",
    ]) {
      const starter = starterFor(key);
      expect(`${starter.subject}\n${starter.body}`).not.toMatch(
        /(?<!\[)\[[^[\]\n]{2,80}\](?![(\]])/,
      );
    }
  });
  it("give every Buildathon email its own banner picture, and the picture is in /public", () => {
    const buildathon = MAIL_STARTERS.filter(
      (starter) => starter.group === "Buildathon",
    );
    expect(buildathon.length).toBe(14);
    const images = new Set<string>();
    for (const starter of buildathon) {
      const image = bannerFor(
        starter.banner!.pipeline,
        starter.banner!.template,
      ).banner.image;
      expect(image, starter.key).toMatch(/^\/email\/buildathon-2026/);
      expect(existsSync(join(process.cwd(), "public", image!)), image).toBe(
        true,
      );
      images.add(image!);
    }
    // The two invites share the invite banner; the other twelve have their own.
    expect(images.size).toBe(13);
  });

  it("never send a later Buildathon email to someone twice, even from two campaigns", () => {
    for (const starter of MAIL_STARTERS.filter(
      (item) => item.group === "Buildathon",
    )) {
      expect(starter.sameAs, starter.key).toContain(`campaign:${starter.key}`);
    }
    expect(new Set(MAIL_STARTERS.map((starter) => starter.key)).size).toBe(
      MAIL_STARTERS.length,
    );
    // starterFor falls back to the last one.
    expect(MAIL_STARTERS[MAIL_STARTERS.length - 1].key).toBe("custom");
  });

  it("for New Year's Hack are ready to send, with their own banner and plain links", () => {
    const hack = MAIL_STARTERS.filter(
      (starter) => starter.group === "New Year's Hack",
    );
    expect(hack.length).toBe(4);
    for (const starter of hack) {
      const all = `${starter.subject}\n${starter.body}`;
      expect(unfilledParts(all), starter.key).toEqual([]);
      expect(all, starter.key).not.toMatch(/utm_|[?&]ref=/);
      expect(starter.sameAs, starter.key).toContain(`campaign:${starter.key}`);
      const { image } = bannerFor(
        starter.banner!.pipeline,
        starter.banner!.template,
      ).banner;
      expect(image, starter.key).toMatch(/^\/email\/new-years-hack-/);
      expect(existsSync(join(process.cwd(), "public", image!)), image).toBe(
        true,
      );
    }
    // The two invites count as one: whoever got one never gets the other.
    expect(starterFor("nyh-invite").sameAs).toEqual(
      starterFor("nyh-past-participants").sameAs,
    );
    // It's the first one offered in "Start from".
    expect(MAIL_STARTERS[0].key).toBe("nyh-invite");
  });

  it("for any event can be used again for the next one, and ask for its name", () => {
    const events = MAIL_STARTERS.filter(
      (starter) => starter.group === "Any event",
    );
    expect(events.length).toBe(8);
    for (const starter of events) {
      expect(starter.sameAs, starter.key).toEqual([]);
      expect(starter.reason.length, starter.key).toBeLessThanOrEqual(300);
      const { pipeline, template } = starter.banner!;
      expect(bannerFor(pipeline, template).key, starter.key).toBe(
        `hackathons-${starter.key}`,
      );
    }
    // A button without its link yet asks for the link, not for its label.
    const invite = starterFor("event-invite");
    const parts = unfilledParts(`${invite.subject}\n${invite.body}`);
    expect(parts).toContain("event name");
    expect(parts).toContain("registration link");
    expect(parts).not.toContain("Register now");
  });

  it("leave the facts we don't know yet as parts to fill in", () => {
    const parts = (key: string) => {
      const starter = starterFor(key);
      return unfilledParts(`${starter.subject}\n${starter.body}`);
    };
    expect(parts("buildathon-online-round")).toEqual([]);
    expect(parts("buildathon-geniffy-feedback")).toEqual([]);
    expect(parts("buildathon-share-progress")).toEqual([]);
    expect(parts("buildathon-last-day")).toEqual([]);
    expect(parts("buildathon-last-call")).toEqual([]);
    expect(parts("buildathon-deadline-extended")).toEqual([]);
    expect(parts("buildathon-submissions-closed")).toEqual([]);
    expect(parts("buildathon-certificates")).toEqual([]);
    expect(parts("buildathon-venue")).toEqual([
      "venue name and address",
      "map link",
      "check-in time",
      "demo time",
    ]);
    expect(parts("buildathon-winners")).toEqual([
      "winning team and project",
      "1st runner-up team and project",
      "2nd runner-up team and project",
    ]);
    // Sign-off: the sender's name right under "Cheers,".
    expect(starterFor("buildathon-submissions-closed").body).toMatch(
      /Cheers,\n\{sender\}\nStudio1$/,
    );
  });
});
