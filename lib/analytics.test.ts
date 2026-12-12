import { Script, runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  ANALYTICS_EVENTS,
  CONSENT_REGIONS,
  GA_MEASUREMENT_ID,
  TEAM_COOKIE,
  gaInitScript,
  isBookCallLink,
  needsConsentBanner,
  readConsent,
} from "./analytics";

describe("needsConsentBanner", () => {
  it("asks visitors in the EEA, the UK and Switzerland", () => {
    for (const zone of [
      "Europe/Paris",
      "Europe/Madrid",
      "Atlantic/Canary",
      "Europe/London",
      "Europe/Zurich",
      "Europe/Oslo",
      "Asia/Nicosia",
    ])
      expect(needsConsentBanner(zone), zone).toBe(true);
  });

  it("doesn't ask anyone else", () => {
    for (const zone of [
      "Asia/Kolkata",
      "America/New_York",
      "America/Los_Angeles",
      "Europe/Moscow",
      "Europe/Istanbul",
      "Europe/Kyiv",
      "Asia/Singapore",
      undefined,
      "",
    ])
      expect(needsConsentBanner(zone), String(zone)).toBe(false);
  });
});

describe("readConsent", () => {
  it("accepts only a real choice", () => {
    expect(readConsent("granted")).toBe("granted");
    expect(readConsent("denied")).toBe("denied");
    expect(readConsent("yes")).toBeNull();
    expect(readConsent(null)).toBeNull();
    expect(readConsent(undefined)).toBeNull();
  });
});

describe("gaInitScript", () => {
  const script = gaInitScript(GA_MEASUREMENT_ID);

  it("sets consent before config, and loads gtag.js last", () => {
    const regionDefault = script.indexOf('analytics_storage:"denied",region');
    const elsewhere = script.indexOf('analytics_storage:"granted"');
    const saved = script.indexOf("localStorage.getItem");
    const team = script.indexOf('traffic_type:"internal"');
    const config = script.indexOf('gtag("config"');
    const load = script.indexOf("googletagmanager.com/gtag/js");
    expect(regionDefault).toBeGreaterThan(-1);
    expect(regionDefault).toBeLessThan(elsewhere);
    expect(elsewhere).toBeLessThan(saved);
    expect(saved).toBeLessThan(team);
    expect(team).toBeLessThan(config);
    expect(config).toBeLessThan(load);
  });

  /** Runs the script against a stub page; returns what it queued for GA. */
  function run(cookie: string) {
    const dataLayer: unknown[][] = [];
    const page = {
      dataLayer,
      document: {
        cookie,
        readyState: "complete",
        createElement: () => ({}),
        head: { appendChild: () => {} },
      },
      localStorage: { getItem: () => null },
      matchMedia: () => ({ matches: false }),
      addEventListener: () => {},
    };
    runInNewContext(
      script.replace("window.dataLayer=window.dataLayer||[];", ""),
      {
        ...page,
        window: page,
      },
    );
    return dataLayer.map((args) => Array.from(args));
  }

  it("sends the team's visits as internal traffic, before config", () => {
    const queued = run(`_ga=GA1.1.2; ${TEAM_COOKIE}=1`);
    const set = queued.findIndex((args) => args[0] === "set");
    const config = queued.findIndex((args) => args[0] === "config");
    expect(queued[set]).toEqual(["set", { traffic_type: "internal" }]);
    expect(set).toBeLessThan(config);
    expect(run("_ga=GA1.1.2").some((args) => args[0] === "set")).toBe(false);
  });

  it("tags the team's visits internal, and no one else's", () => {
    const tag = new RegExp(
      script.match(/if\(\/(.*?)\/\.test\(document\.cookie\)\)/)![1],
    );
    expect(tag.test(`${TEAM_COOKIE}=1`)).toBe(true);
    expect(tag.test(`_ga=GA1.1.2; ${TEAM_COOKIE}=1; theme=dark`)).toBe(true);
    expect(tag.test("")).toBe(false);
    expect(tag.test(`${TEAM_COOKIE}=0`)).toBe(false);
    expect(tag.test(`not_${TEAM_COOKIE}=1`)).toBe(false);
    expect(tag.test(`${TEAM_COOKIE}=10`)).toBe(false);
  });

  it("loads gtag.js straight away on wider screens, after the page on phones", () => {
    const phones = script.indexOf('matchMedia("(max-width: 767px)")');
    const afterLoad = script.indexOf('addEventListener("load"');
    expect(phones).toBeGreaterThan(script.indexOf('gtag("config"'));
    expect(afterLoad).toBeGreaterThan(phones);
    expect(script).toMatch(/\}else load\(\);$/);
  });

  it("denies ad storage everywhere and lists every consent region", () => {
    expect(script).toContain('ad_storage:"denied"');
    expect(script).toContain('ad_user_data:"denied"');
    expect(script).toContain('ad_personalization:"denied"');
    for (const region of CONSENT_REGIONS)
      expect(script).toContain(`"${region}"`);
    expect(CONSENT_REGIONS).toHaveLength(32);
  });

  it("is valid JavaScript with the ID quoted", () => {
    // Compiles only; nothing runs.
    expect(() => new Script(script)).not.toThrow();
    expect(script).toContain(`gtag("config","${GA_MEASUREMENT_ID}")`);
  });
});

describe("isBookCallLink", () => {
  it("knows our Cal.com links", () => {
    expect(isBookCallLink("https://cal.com/studio1/collab")).toBe(true);
    expect(isBookCallLink("https://cal.com/studio1")).toBe(true);
    expect(isBookCallLink("https://cal.com/studio1/collab?month=2026-12")).toBe(
      true,
    );
  });

  it("leaves other links alone", () => {
    expect(isBookCallLink("https://cal.com/someone-else")).toBe(false);
    expect(isBookCallLink("https://cal.com/studio10")).toBe(false);
    expect(isBookCallLink("https://evil.example/cal.com/studio1")).toBe(false);
    expect(isBookCallLink("/careers")).toBe(false);
    expect(isBookCallLink("")).toBe(false);
  });
});

describe("ANALYTICS_EVENTS", () => {
  it("are names GA accepts", () => {
    for (const name of ANALYTICS_EVENTS)
      expect(name, name).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });
});
