import { describe, expect, it } from "vitest";
import { jobPostingJsonLd } from "@/lib/seo";

const JOB = {
  title: "Developer Relations Engineer",
  description: "Build demos and write about them.",
  content: "",
  location: "Remote (India)",
  type: "Full-time",
  status: "Open",
  postedDate: "2026-11-19",
  id: "devrel-engineer",
  isRemote: true,
  applyUrl: "https://www.studio1hq.com/careers/devrel-engineer#apply",
};
const NOW = new Date("2026-12-05T10:00:00Z");

describe("a role's JobPosting", () => {
  it("is there for an open role, with no end date unless the brief has one", () => {
    const schema = jobPostingJsonLd(JOB, NOW);
    expect(schema).toMatchObject({ "@type": "JobPosting", directApply: true });
    expect(schema).not.toHaveProperty("validThrough");
  });

  it("ends on the brief's closing day, in India", () => {
    expect(
      jobPostingJsonLd({ ...JOB, closesOn: "2027-01-31" }, NOW),
    ).toMatchObject({
      validThrough: "2027-01-31T23:59:59+05:30",
    });
  });

  it("is left out once the role closes, or before it opens", () => {
    expect(jobPostingJsonLd({ ...JOB, status: "Closed" }, NOW)).toBeNull();
    expect(
      jobPostingJsonLd({ ...JOB, status: "Opening soon" }, NOW),
    ).toBeNull();
    expect(
      jobPostingJsonLd({ ...JOB, closesOn: "2026-12-01" }, NOW),
    ).toBeNull();
  });

  it("names India only when the role is limited to it", () => {
    expect(jobPostingJsonLd(JOB, NOW)).toHaveProperty(
      "applicantLocationRequirements",
    );
    expect(
      jobPostingJsonLd({ ...JOB, location: "Remote (worldwide)" }, NOW),
    ).not.toHaveProperty("applicantLocationRequirements");
  });

  it("ignores a closing date it can't read", () => {
    expect(
      jobPostingJsonLd({ ...JOB, closesOn: "end of Jan" }, NOW),
    ).not.toHaveProperty("validThrough");
  });
});
