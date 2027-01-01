import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const script = readFileSync(
  new URL("../public/seo/analytics.js", import.meta.url),
  "utf8",
);
const origin = "https://signflow.cn";
const tool = "/tools/sign-area-calculator";
const id = "G-TEST123456";

// Exercise the shipped, dependency-free bootstrap in memory. The script loader
// and fetch only record the calls it would make. No requests reach a provider.
function visit(
  url = tool,
  referrer = "https://www.google.com/search?q=private",
  measurementId = id,
  cookies = new Map<string, string>(),
  delayTag = false,
) {
  const location = new URL(url, origin);
  const listeners = new Map<string, (event: unknown) => void>();
  const listen = (name: string, fn: (event: unknown) => void) =>
    listeners.set(name, fn);
  const bar = {
    setAttribute: vi.fn(),
    addEventListener: listen,
    style: {},
    offsetHeight: 65,
  };
  const browser = { dataLayer: [] as IArguments[], addEventListener: vi.fn() };
  const fetch = vi.fn(async () => {});
  const append = vi.fn((element: { onload?: () => void }) => {
    if (!delayTag) element.onload?.();
  });
  const document = {
    currentScript: { dataset: { measurementId } },
    referrer,
    addEventListener: listen,
    get cookie() {
      return [...cookies].map(([k, v]) => k + "=" + v).join("; ");
    },
    set cookie(value: string) {
      const [key, data] = value.split(";")[0].split("=");
      if (data) cookies.set(key, data);
      else cookies.delete(key);
    },
    getElementById: () => null,
    querySelector: () => ({ href: origin + location.pathname }),
    createElement: (tag: string) =>
      tag === "aside"
        ? {
            ...bar,
            addEventListener: (key: string, cb: (event: unknown) => void) =>
              listen("bar-" + key, cb),
          }
        : { style: {}, setAttribute: vi.fn() },
    body: { append: vi.fn() },
    documentElement: { style: { setProperty: vi.fn() } },
    head: { append },
  };
  runInNewContext(script, {
    URL,
    URLSearchParams,
    location,
    document,
    window: browser,
    fetch,
    ResizeObserver: class {
      observe() {}
    },
  });
  return {
    cookies,
    fetch,
    append,
    browser,
    loadTag: () => append.mock.calls[0]?.[0].onload?.(),
    refresh: () => listeners.get("visibilitychange")?.({}),
    location,
    select: (value: string) =>
      listeners.get("bar-click")?.({ target: { closest: () => ({ value }) } }),
    trial: () =>
      listeners.get("click")?.({
        target: {
          closest: (selector: string) =>
            selector === "a[href]" ? new URL("/free-trial", origin) : null,
        },
      }),
    complete: () => listeners.get("signflow:tool-complete")?.({}),
    calls: () => browser.dataLayer.map((args) => Array.from(args)),
    touch: () =>
      JSON.parse(
        decodeURIComponent(cookies.get("sf_seo_first_touch") ?? "null"),
      ),
  };
}

describe("analytics gates", () => {
  it.each(["/solutions/compare", "/solutions/signflow-vs-vuely"])(
    "attributes a comparison to its original path only after consent at %s",
    (path) => {
      const page = visit(path);
      page.trial();
      expect(page.touch()).toBeNull();
      expect(page.calls()).toEqual([]);
      page.select("granted");
      page.trial();
      expect(page.touch()).toMatchObject({ path, source: "google" });
      expect(
        page
          .calls()
          .filter(([type]) => type === "event")
          .map(([, name]) => name),
      ).toEqual(["page_view", "free_trial_click"]);
      expect(
        visit("/solutions/sign-shop-software", "", id, page.cookies).touch(),
      ).toEqual(page.touch());
    },
  );
  it("starts only after opt-in, filters the referrer and never replays earlier actions", () => {
    const page = visit();
    page.complete();
    page.trial();
    expect(page.append).not.toHaveBeenCalled();
    expect(page.cookies.size).toBe(0);
    page.select("granted");
    page.complete();
    page.trial();
    expect(page.append).toHaveBeenCalledTimes(1);
    expect(page.touch()).toEqual({
      path: tool,
      source: "google",
      at: expect.any(String),
    });
    const calls = page.calls();
    expect(
      calls.filter(([type]) => type === "event").map(([, name]) => name),
    ).toEqual(["page_view", "tool_complete", "free_trial_click"]);
    expect(calls.find(([type]) => type === "config")?.[2]).toMatchObject({
      campaign_source: "google",
      campaign_medium: "organic",
      send_page_view: false,
      allow_google_signals: false,
      page_referrer: "",
    });
    expect(JSON.stringify(calls)).not.toContain("private");
    const original = page.touch();
    expect(visit("/solutions", "", id, page.cookies).touch()).toEqual(original);
    page.cookies.set("sf_seo_linked", "1");
    page.cookies.set("_ga", "example");
    page.select("denied");
    page.complete();
    page.trial();
    expect(page.touch()).toBeNull();
    expect(page.cookies.has("_ga")).toBe(false);
    expect(page.browser).toHaveProperty("ga-disable-" + id, true);
    expect(page.calls().slice(0, -1)).toEqual(calls);
    expect(page.calls().at(-1)).toEqual([
      "consent",
      "update",
      expect.objectContaining({ analytics_storage: "denied" }),
    ]);
    expect(page.fetch).toHaveBeenCalledWith(
      "/api/seo/withdraw",
      expect.objectContaining({ method: "POST", referrerPolicy: "origin" }),
    );
    expect(visit("/privacy", "", id, page.cookies).fetch).toHaveBeenCalledTimes(
      1,
    );
  });
  it("withdraws in other open tabs and only resumes future events after re-consent", () => {
    const page = visit();
    page.select("granted");
    page.cookies.set("sf_analytics_consent", "denied");
    page.refresh();
    expect(page.browser).toHaveProperty("ga-disable-" + id, true);
    expect(page.calls().at(-1)).toEqual([
      "consent",
      "update",
      expect.objectContaining({ analytics_storage: "denied" }),
    ]);
    page.trial();
    page.select("granted");
    expect(page.browser).toHaveProperty("ga-disable-" + id, false);
    expect(
      page
        .calls()
        .filter(([name]) => name === "consent")
        .at(-1),
    ).toEqual([
      "consent",
      "update",
      expect.objectContaining({ analytics_storage: "granted" }),
    ]);
    expect(page.append).toHaveBeenCalledTimes(1);
    expect(page.calls().some(([, name]) => name === "free_trial_click")).toBe(
      false,
    );
  });
  it("does not queue events or configure a delayed tag after revocation", () => {
    const page = visit(tool, "", id, new Map(), true);
    page.select("granted");
    page.select("denied");
    page.loadTag();
    expect(page.browser).toHaveProperty("ga-disable-" + id, true);
    expect(page.calls().every(([type]) => type === "consent")).toBe(true);
    expect(page.touch()).toBeNull();
  });
  it.each([
    "/#pricing",
    "/guides#sales",
    "/guides/permit-signals#part-1",
    tool + "#content",
  ])("only sends the canonical location for a known anchor %s", (path) => {
    const page = visit(path);
    page.select("granted");
    page.trial();
    expect(page.calls().at(-1)).toEqual([
      "event",
      "free_trial_click",
      expect.objectContaining({
        page_location: origin + page.location.pathname,
      }),
    ]);
    expect(JSON.stringify(page.calls())).not.toContain("#");
    page.location.hash = "#private";
    const previous = page.calls();
    page.trial();
    expect(page.calls()).toEqual(previous);
  });
  it.each([
    "https://preview.invalid/",
    "https://signflow.cn.example.org/",
    "http://signflow.cn/",
    "/#unknown",
    "/#pricing?next=hidden",
    tool + "?filter=value",
    tool + "?utm_source=g2&utm_medium=referral#private",
  ])("does not load Google tags at %s", (url) => {
    const page = visit(url);
    page.select("granted");
    expect(page.append).not.toHaveBeenCalled();
    expect(page.calls()).toEqual([]);
  });
  it("stays local on first rejection and on private or unconfigured pages", () => {
    const first = visit();
    first.select("denied");
    expect(first.fetch).not.toHaveBeenCalled();
    expect(first.append).not.toHaveBeenCalled();
    for (const path of [
      "/privacy",
      "/sign/example",
      "/login",
      "/dashboard",
      "/api/example",
      "/projects",
      "/opportunities",
      "/auth/callback",
    ]) {
      const page = visit(path);
      page.select("granted");
      expect(page.touch()).toBeNull();
      expect(page.append).not.toHaveBeenCalled();
    }
    const offline = visit("/guides", "https://google.com.example.org/", "");
    offline.select("granted");
    expect(offline.touch().source).toBe("other");
    expect(offline.append).not.toHaveBeenCalled();
  });
  it("drops sensitive query values, fragments and ad-click data", () => {
    const page = visit(tool + "?gclid=hidden#hidden");
    page.select("granted");
    expect(page.touch()).toEqual({
      path: tool,
      source: "other",
      at: expect.any(String),
    });
    expect(page.append).not.toHaveBeenCalled();
    expect(page.calls()).toEqual([]);
  });
  it.each([
    ["www.linkedin.com", "linkedin", "social"],
    ["youtu.be", "youtube", "social"],
    ["m.facebook.com", "facebook", "social"],
    ["l.instagram.com", "instagram", "social"],
    ["www.g2.com", "g2", "referral"],
    ["capterra.com", "capterra", "referral"],
    ["www.producthunt.com", "producthunt", "referral"],
    ["www.saashub.com", "saashub", "referral"],
    ["www.softwareadvice.com", "softwareadvice", "referral"],
    ["www.cubbie.com", "cubbie", "referral"],
    ["liststartup.in", "liststartup", "referral"],
    ["buildradar.leapd.ai", "leapdradar", "referral"],
    ["leapdradar.com", "leapdradar", "referral"],
    ["www.aleczaitz.com", "portfolio", "referral"],
    ["news.signsofthetimes.com", "industry", "referral"],
    ["wideformatimpressions.com", "industry", "referral"],
    ["whattheythink.com", "industry", "referral"],
    ["signexpo.org", "industry", "referral"],
    ["signs.org", "industry", "referral"],
  ])(
    "reports a fixed source for %s without passing the referring URL",
    (host, channel, medium) => {
      const page = visit("/", "https://" + host + "/private?subject=hidden");
      page.select("granted");
      expect(page.touch().source).toBe(channel);
      expect(
        page.calls().find(([type]) => type === "config")?.[2],
      ).toMatchObject({ campaign_source: channel, campaign_medium: medium });
      expect(JSON.stringify(page.calls())).not.toMatch(/private|hidden/);
    },
  );
  it.each([
    "notlinkedin.com",
    "linkedin.com.example.org",
    "badsigns.org",
    "producthunt.com.example.org",
    "other.leapd.ai",
  ])("rejects a lookalike %s", (host) => {
    const page = visit("/", "https://" + host + "/");
    page.select("granted");
    expect(page.touch().source).toBe("other");
    expect(
      page.calls().find(([type]) => type === "config")?.[2],
    ).not.toHaveProperty("campaign_medium");
  });
});

it.each([
  ["utm_source=linkedin&utm_medium=social", "linkedin"],
  ["utm_source=industry&utm_medium=referral", "industry"],
  ["utm_source=producthunt&utm_medium=referral", "producthunt"],
  ["utm_source=leapdradar&utm_medium=social", "other"],
  ["utm_source=linkedin&utm_medium=cpc", "other"],
  ["utm_source=linkedin&utm_medium=social&gclid=hidden", "other"],
  ["utm_source=google&utm_medium=organic", "other"],
  ["utm_source=linkedin&utm_source=g2&utm_medium=social", "other"],
])(
  "allows only known, unambiguous referral tags in the first touch (%s)",
  (search, expected) => {
    const page = visit(tool + "?" + search, "");
    page.select("granted");
    expect(page.touch()).toEqual({
      path: tool,
      source: expected,
      at: expect.any(String),
    });
    if (expected === "other") expect(page.append).not.toHaveBeenCalled();
    else {
      expect(page.append).toHaveBeenCalledTimes(1);
      expect(
        page.calls().find(([type]) => type === "config")?.[2],
      ).toMatchObject({
        campaign_source: expected,
        page_location: origin + tool,
      });
      expect(JSON.stringify(page.calls())).not.toContain("utm_");
    }
  },
);

it("will not reuse an old association if withdrawal is still pending", async () => {
  const page = visit();
  page.select("granted");
  page.cookies.set("sf_seo_linked", "1");
  page.select("denied");
  await page.select("granted");
  expect(page.cookies.get("sf_analytics_consent")).toBe("denied");
  expect(page.touch()).toBeNull();
  page.cookies.delete("sf_seo_linked");
  await page.select("granted");
  expect(page.cookies.get("sf_analytics_consent")).toBe("granted");
});
