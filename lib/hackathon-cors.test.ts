import { describe, expect, it } from "vitest";
import {
  BUILDER_HOUSE_ORIGIN,
  allowedOrigin,
  corsHeaders,
  preflight,
  withCors,
} from "@/lib/hackathon-cors";

const dev = { NODE_ENV: "development" };
const prod = { NODE_ENV: "production" };

const request = (origin?: string, method = "POST") =>
  new Request("https://www.studio1hq.com/api/hackathons/waitlist", {
    method,
    headers: origin ? { origin } : {},
  });

describe("hackathon form CORS", () => {
  it("allows the Builder House site, in production too", () => {
    expect(allowedOrigin(BUILDER_HOUSE_ORIGIN, prod)).toBe(BUILDER_HOUSE_ORIGIN);
    expect(allowedOrigin("https://builderhouse.studio1hq.com.evil.example", prod)).toBeNull();
    expect(allowedOrigin("http://builderhouse.studio1hq.com", prod)).toBeNull();
    expect(allowedOrigin("https://evil.example", prod)).toBeNull();
    expect(allowedOrigin(null, prod)).toBeNull();
  });

  it("allows localhost on any port only in development", () => {
    expect(allowedOrigin("http://localhost:3010", dev)).toBe("http://localhost:3010");
    expect(allowedOrigin("http://localhost:3010", prod)).toBeNull();
    expect(allowedOrigin("https://localhost:3010", dev)).toBeNull();
    expect(allowedOrigin("http://localhost.evil.example:3010", dev)).toBeNull();
    expect(allowedOrigin("http://localhost", dev)).toBeNull();
  });

  it("allows the extra origins from HACKATHON_FORM_ORIGINS", () => {
    const env = { ...prod, HACKATHON_FORM_ORIGINS: "https://a.example, https://b.example/path, nonsense" };
    expect(allowedOrigin("https://a.example", env)).toBe("https://a.example");
    expect(allowedOrigin("https://b.example", env)).toBe("https://b.example");
    expect(allowedOrigin("https://c.example", env)).toBeNull();
  });

  it("echoes the origin with the methods, headers and max-age", () => {
    const headers = corsHeaders(request(BUILDER_HOUSE_ORIGIN), prod);
    expect(headers).toEqual({
      Vary: "Origin",
      "Access-Control-Allow-Origin": BUILDER_HOUSE_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    });
  });

  it("sends only Vary for an origin that isn't allowed", () => {
    expect(corsHeaders(request("https://evil.example"), prod)).toEqual({ Vary: "Origin" });
    expect(corsHeaders(request(), prod)).toEqual({ Vary: "Origin" });
  });

  it("adds the headers to a response and answers preflights with 204", () => {
    const response = withCors(request(BUILDER_HOUSE_ORIGIN), Response.json({ error: "x" }, { status: 400 }));
    expect(response.status).toBe(400);
    expect(response.headers.get("access-control-allow-origin")).toBe(BUILDER_HOUSE_ORIGIN);
    expect(response.headers.get("vary")).toContain("Origin");

    const options = preflight(request(BUILDER_HOUSE_ORIGIN, "OPTIONS"));
    expect(options.status).toBe(204);
    expect(options.headers.get("access-control-allow-methods")).toBe("POST, OPTIONS");
  });
});
