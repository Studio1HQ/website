/**
 * CORS for the hackathon form routes (/api/hackathons/waitlist and
 * /api/hackathons/partners). The Builder House site lives on another origin
 * and posts JSON from the browser, so the browser sends a preflight first.
 * Only the origins named here get the allow header; any other origin's
 * request still reaches the route, but its page can't read the answer.
 *
 * Allowed: the Builder House site, any http://localhost:<port> while
 * developing, and the comma-separated origins in HACKATHON_FORM_ORIGINS.
 */

export const BUILDER_HOUSE_ORIGIN = "https://builderhouse.studio1hq.com";

type Env = Record<string, string | undefined>;

/** Exactly scheme://host[:port], normalised, or null for anything else. */
function cleanOrigin(value: string) {
  try {
    const url = new URL(value.trim());
    if (!/^https?:$/.test(url.protocol)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** The request's Origin when it may call these routes, else null. */
export function allowedOrigin(origin: string | null | undefined, env: Env = process.env) {
  if (!origin) return null;
  if (origin === BUILDER_HOUSE_ORIGIN) return origin;
  if (env.NODE_ENV === "development" && /^http:\/\/localhost:\d{1,5}$/.test(origin)) return origin;
  const extra = (env.HACKATHON_FORM_ORIGINS ?? "")
    .split(",")
    .map(cleanOrigin)
    .filter((item): item is string => Boolean(item));
  // Compared as sent: an Origin header is always the normalised form.
  return extra.includes(origin) ? origin : null;
}

/** The CORS headers for a request: always Vary, the rest only for allowed origins. */
export function corsHeaders(request: Request, env: Env = process.env): Record<string, string> {
  const origin = allowedOrigin(request.headers.get("origin"), env);
  return {
    Vary: "Origin",
    ...(origin
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
        }
      : {}),
  };
}

/** Adds the CORS headers to a response (errors included). */
export function withCors(request: Request, response: Response) {
  for (const [name, value] of Object.entries(corsHeaders(request))) {
    if (name === "Vary") response.headers.append("Vary", value);
    else response.headers.set(name, value);
  }
  return response;
}

/** The answer to the browser's preflight. */
export function preflight(request: Request) {
  return withCors(request, new Response(null, { status: 204 }));
}
