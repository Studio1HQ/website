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
  it("gives the 12 December posts their own art", () => {
    expect(autoCoverArt("Developer Relations (DevRel): The Complete Guide for 2027")).toBe("pillars");
    expect(autoCoverArt("How to Become a Developer Advocate: Skills, Portfolio, Salary and Interviews")).toBe("role-card");
    expect(autoCoverArt("The Developer Journey: From First Search to Production")).toBe("journey");
    expect(autoCoverArt("How AI Startups Get Developers to Adopt Their Product: A Go-to-Market Plan")).toBe("api-adoption");
    expect(autoCoverArt("Free AI API Credits and Startup Credits: How to Get and Stack Them (2026)")).toBe("credits");
    expect(autoCoverArt("How Much Does Technical Content Cost? Rates for Tutorials, Agencies and DevRel Hires")).toBe("rate-card");
    expect(autoCoverArt("How to Choose a DevRel or Developer Marketing Agency: Questions to Ask and Red Flags")).toBe("shortlist");
    expect(autoCoverArt("SEO for Developer Tools: Keyword Research, Docs and Pages That Rank")).toBe("search-results");
    expect(autoCoverArt("Sample Apps and Demo Projects: How Devtools Get Developers to Try Their API")).toBe("template");
    expect(autoCoverArt("Hiring an India-Based DevRel or Developer Marketing Team: A Guide for US Startups")).toBe("time-zones");
    expect(autoCoverArt("Integration Marketing for Developer Tools: Partner Tutorials, Integration Pages and Marketplaces")).toBe("integrations");
    expect(autoCoverArt("Paid Ads for Developer Tools: What Works on Reddit, X, Google and Developer Ad Networks")).toBe("ad-slot");
    expect(autoCoverArt("How to Turn Open-Source Users Into Paying Customers (2026 Guide)")).toBe("open-core");
    expect(autoCoverArt("Reddit Marketing for Developer Tools: How to Post Without Getting Removed (A Playbook)")).toBe("thread");
    expect(autoCoverArt("What 3.13 Quadrillion Tokens and 3 Million Models Say About Selling AI Devtools in 2027")).toBe("token-share");
    expect(autoCoverArt("AI Agents Now Read Your Docs More Than Developers Do: What the 2026 Data Says")).toBe("llms-txt");
  });

  it("gives the AI graveyard posts their own art", () => {
    expect(autoCoverArt("Why AI Startups Are Shutting Down: Lessons From 43 That Didn't Make It")).toBe("graveyard");
    expect(autoCoverArt("B2A Marketing: How to Sell a Devtool When Your Buyer Is an AI Agent")).toBe("agent-pick");
    expect(autoCoverArt("How to Price an AI Devtool in 2027: Tokens, Credits and Gross vs Net Revenue")).toBe("ai-pricing");
  });

  it("gives the GTM and marketing engineering posts their own art", () => {
    expect(autoCoverArt("GTM Engineering in 2027: 10 Real Examples Every Head of GTM Should Study")).toBe("gtm-pipeline");
    expect(autoCoverArt("Marketing Engineering in 2027: 11 Real Examples Every Head of Marketing Should Study")).toBe("growth-loop");
    expect(autoCoverArt("System Design in 2027: 11 Real Case Studies Every Engineering Leader Should Study")).toBe("system-diagram");
    expect(autoCoverArt("10 GTM Strategy Examples From Today's Fastest-Growing Startups")).toBe("gtm-plays");
  });

  it("leaves older posts that share those words alone", () => {
    expect(autoCoverArt("How to Distribute Technical Content to Developers on Reddit, X and YouTube (A Channel-by-Channel Playbook)")).toBe("content");
    expect(autoCoverArt("Fractional DevRel: What It Is, What It Costs, and Who It's For")).toBe("pricing");
    expect(autoCoverArt("How to Get More GitHub Stars for Your Open-Source Launch (A Playbook From 0 to 12,000+)")).toBe("star-history");
    expect(autoCoverArt("DevRel for Startups: A Stage-by-Stage Plan and When to Make Your First DevRel Hire")).toBe("devrel");
  });
});
