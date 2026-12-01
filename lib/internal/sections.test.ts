import { describe, expect, it } from "vitest";
import { communityAccess, hiringLevel, type RoleKey } from "@/lib/internal/roles";
import { isOverdue } from "@/lib/internal/query";
import { FORM_SECTION, SECTIONS, canExportSection, readableSections, sectionAccess } from "@/lib/internal/sections";

/** What the session derives from a set of roles. */
function viewer(...roles: RoleKey[]) {
  return { role: hiringLevel(roles), community: communityAccess(roles) };
}

describe("section access", () => {
  it("puts hackathon registrations under the community roles, not hiring", () => {
    expect(sectionAccess(viewer("community_manager"), SECTIONS.hackathons)).toBe("edit");
    expect(sectionAccess(viewer("community_viewer"), SECTIONS.hackathons)).toBe("read");
    expect(sectionAccess(viewer("hiring_reviewer"), SECTIONS.hackathons)).toBeNull();
    expect(sectionAccess(viewer("hiring_viewer"), SECTIONS.hackathons)).toBeNull();
    expect(sectionAccess(viewer("blog_writer"), SECTIONS.hackathons)).toBeNull();
  });

  it("puts campus applications with the community team, not hiring", () => {
    expect(sectionAccess(viewer("community_manager"), SECTIONS.campus)).toBe("edit");
    expect(sectionAccess(viewer("community_viewer"), SECTIONS.campus)).toBe("read");
    expect(sectionAccess(viewer("hiring_reviewer"), SECTIONS.campus)).toBeNull();
    expect(canExportSection(viewer("community_manager"), SECTIONS.campus)).toBe(true);
  });

  it("puts the hackathon waitlist and partner applications with the community team", () => {
    for (const key of ["waitlist", "partners"] as const) {
      expect(sectionAccess(viewer("community_manager"), SECTIONS[key])).toBe("edit");
      expect(sectionAccess(viewer("community_viewer"), SECTIONS[key])).toBe("read");
      expect(sectionAccess(viewer("hiring_reviewer"), SECTIONS[key])).toBeNull();
      expect(sectionAccess(viewer("blog_writer"), SECTIONS[key])).toBeNull();
      expect(sectionAccess(viewer("admin"), SECTIONS[key])).toBe("edit");
      expect(canExportSection(viewer("community_manager"), SECTIONS[key])).toBe(true);
      expect(canExportSection(viewer("community_viewer"), SECTIONS[key])).toBe(false);
    }
  });

  it("never counts a waitlist entry as waiting too long", () => {
    const old = { review_status: "new", created_at: "2020-01-01T00:00:00Z" };
    expect(isOverdue(old, SECTIONS.waitlist)).toBe(false);
    expect(isOverdue(old, SECTIONS.partners)).toBe(true);
  });

  it("maps each hackathon form to its section", () => {
    expect(FORM_SECTION.hackathon_waitlist).toBe("waitlist");
    expect(FORM_SECTION.hackathon_partner).toBe("partners");
    expect(SECTIONS.waitlist.statuses).toEqual(["new", "notified", "registered", "removed"]);
    expect(SECTIONS.partners.statuses).toEqual(["new", "contacted", "in_talks", "won", "declined"]);
  });

  it("keeps the hiring pipelines away from community staff", () => {
    for (const key of ["jobs", "cohort"] as const) {
      expect(sectionAccess(viewer("community_manager"), SECTIONS[key])).toBeNull();
      expect(sectionAccess(viewer("hiring_reviewer"), SECTIONS[key])).toBe("edit");
      expect(sectionAccess(viewer("hiring_viewer"), SECTIONS[key])).toBe("read");
    }
  });

  it("lets admins into everything, and only admins into the audiences", () => {
    expect(readableSections(viewer("admin"))).toEqual(["jobs", "hackathons", "cohort", "campus", "waitlist", "partners", "subscribers", "partner-pool"]);
    expect(readableSections(viewer("hiring_reviewer"))).toEqual(["jobs", "cohort"]);
    expect(readableSections(viewer("community_manager"))).toEqual(["hackathons", "campus", "waitlist", "partners"]);
    expect(readableSections(viewer("community_viewer", "hiring_viewer"))).toEqual(["jobs", "hackathons", "cohort", "campus", "waitlist", "partners"]);
    expect(sectionAccess(viewer("hiring_reviewer"), SECTIONS.subscribers)).toBeNull();
  });

  it("lets community managers export hackathon lists, and nothing else", () => {
    expect(canExportSection(viewer("community_manager"), SECTIONS.hackathons)).toBe(true);
    expect(canExportSection(viewer("community_viewer"), SECTIONS.hackathons)).toBe(false);
    expect(canExportSection(viewer("community_manager"), SECTIONS.jobs)).toBe(false);
    expect(canExportSection(viewer("hiring_reviewer"), SECTIONS.jobs)).toBe(false);
    expect(canExportSection(viewer("admin"), SECTIONS.jobs)).toBe(true);
    expect(canExportSection(viewer("admin"), SECTIONS.hackathons)).toBe(true);
  });
});
