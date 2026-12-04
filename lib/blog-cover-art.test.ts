import { describe, expect, it } from "vitest";
import { autoCoverArt } from "@/lib/blog-cover-art";

describe("autoCoverArt", () => {
  it("gives the December posts their own art", () => {
    expect(autoCoverArt("How to Market an MCP Server: Get Developers (and AI Agents) to Install It")).toBe("mcp-server");
    expect(autoCoverArt("Agent Experience (AX): How to Get AI Coding Agents to Pick Your Developer Tool")).toBe("agent-pick");
    expect(autoCoverArt("How to Run a Launch Week for a Developer Tool: A Day-by-Day Plan")).toBe("launch-week");
    expect(autoCoverArt("Developer Newsletter Sponsorships: What They Cost and Which Ones Work")).toBe("newsletter");
    expect(autoCoverArt("How to Run a Hackathon for Your Developer Tool")).toBe("hackathon");
  });

  it("keeps older posts on the art they already had", () => {
    expect(autoCoverArt("Developer Event Marketing: Hackathon and Conference Sponsorship Costs and ROI")).toBe("funnel");
    expect(autoCoverArt("How to Launch a Developer Tool: A Launch Strategy From Prelaunch to Week Two")).toBe("launch-plan");
    expect(autoCoverArt("Product Launch Video: The 3 Videos Every AI and Developer Tool Launch Needs")).toBe("launch-video");
  });
});
