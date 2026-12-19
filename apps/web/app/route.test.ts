import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import {
  injectLegalLinks,
  LEGAL_LINKS_TOKEN,
} from "./landing-legal-links";
import { injectSeoHead, LOGO_URL, SEO_HEAD_TOKEN } from "./landing-seo";

describe("landing checkout script", () => {
  it("emits valid JavaScript so the pricing Get started buttons work", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;

    // CHECKOUT_SCRIPT is a TS template literal. A single escape such as a hex
    // control character is evaluated at build time and lands here as a real
    // control character, which makes the browser reject the whole <script>
    // and leaves every pricing button without a click handler.
    // Newlines/tabs/CR are legitimate source characters; the others are not.
    expect(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(script)).toBe(false);
    expect(script).toContain("charCodeAt(0) < 32");
    expect(script).toContain("String.fromCharCode(92)");

    // The wiring itself must remain intact.
    expect(script).toContain('querySelectorAll("[data-checkout-plan]")');
    expect(script).toContain('fetch("/api/billing/checkout-intent"');
    expect(script).toContain("paddle.Checkout.open");
  });

  it("opens checkout with the price period matching the annual toggle", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;

    expect(script).toContain("currentBillingInterval");
    expect(script).toContain('billing-annual');
    expect(script).toContain('aria-pressed") === "true"');
    expect(script).toContain("billingInterval: currentBillingInterval()");
    // The price shown in Paddle comes only from the server-provided priceId.
    expect(script).toContain("items: [{ priceId: intent.priceId, quantity: 1 }]");
  });

  it("maps the server live label to Paddle.js production environment", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;

    // Paddle.Environment.set() accepts only "sandbox" and "production";
    // passing "live" makes checkout fail to initialize in the live workspace.
    expect(script).toContain(
      'intent.environment === "live" ? "production" : "sandbox"',
    );
    expect(script).not.toContain("paddle.Environment.set(intent.environment)");
  });

  it("redirects a database-selected CREEM checkout to its hosted URL", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;
    expect(script).toContain('intent.provider === "creem"');
    expect(script).toContain("window.location.assign(intent.checkoutUrl)");
    // Paddle.js must never be loaded for a CREEM-hosted checkout.
    expect(script.indexOf('intent.provider === "creem"')).toBeLessThan(
      script.indexOf("return loadPaddle()"),
    );
  });

  it("tags the post-payment return so the app can refresh entitlements", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;

    expect(script).toContain('set("billing_refresh", "1")');
    expect(script).toContain("withRefreshMarker(readSafeReturn() || \"/opportunities\")");
  });

  it("subscribes to database realtime price and environment broadcasts", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(
      /function priceRealtimeScript[\s\S]*?return `([\s\S]*?)`;\n}/,
    );
    expect(match).not.toBeNull();
    const script = match![1]!;
    expect(script).toContain('channel("signflow_plan_prices"');
    expect(script).toContain('event: "prices_updated"');
    expect(script).toContain('event: "environment_updated"');
    expect(script).toContain("data-monthly-price-id");
    expect(script).toContain("data-annual-price-id");
  });

  it("repaints prices when a provider switch ships a snapshot", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(
      /function priceRealtimeScript[\s\S]*?return `([\s\S]*?)`;\n}/,
    );
    expect(match).not.toBeNull();
    const script = match![1]!;

    // The environment_updated handler must apply the snapshot carried by a
    // billing_mode switch; otherwise switching provider leaves stale prices.
    const envHandler = script.slice(
      script.indexOf('event: "environment_updated"'),
    );
    expect(envHandler).toContain("payload.plans");
    expect(envHandler).toContain("applyPlans(payload.plans)");
  });
});

describe("provider switch realtime refresh migration", () => {
  it("ships a forward migration that broadcasts prices on a mode switch", async () => {
    const migration = await readFile(
      new URL(
        "../../../supabase/migrations/20261217200500_billing_switch_price_refresh.sql",
        import.meta.url,
      ),
      "utf8",
    );
    expect(migration).toContain(
      "create or replace function private.billing_plan_price_snapshot",
    );
    expect(migration).toContain(
      "create or replace function private.broadcast_billing_environment",
    );
    // Both the switch broadcast and the deploy bootstrap must carry plans.
    expect(migration.match(/'plans', v_prices/g)?.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(migration).toContain("event => 'prices_updated'");
  });

  it("ships an anon receive policy and provider-scoped display price columns", async () => {
    const migration = await readFile(
      new URL(
        "../../../supabase/migrations/20261217203000_billing_anon_realtime_provider_prices.sql",
        import.meta.url,
      ),
      "utf8",
    );
    // Without this policy anon can subscribe but receives no broadcasts.
    expect(migration).toContain(
      "create policy billing_plan_prices_broadcast_read",
    );
    expect(migration).toContain("realtime.messages for select to anon");
    expect(migration).toContain("signflow_plan_prices");
    // Provider-scoped display amounts.
    expect(migration).toContain("creem_display_monthly_cents");
    expect(migration).toContain("creem_display_annual_cents");
    expect(migration).toContain("split_part(value, '_', 1)");
    expect(migration).toContain(") = 'creem'");
  });
});

describe("SignFlow favicon", () => {
  it("ships an ICO file at the site root", async () => {
    const ico = await readFile(new URL("../public/favicon.ico", import.meta.url));
    expect(ico.byteLength).toBeGreaterThan(0);
    expect(Array.from(ico.subarray(0, 4))).toEqual([0, 0, 1, 0]);
  });

  it("links the favicon from the landing page head", async () => {
    const html = await readFile(
      new URL("../public/landing/index.html", import.meta.url),
      "utf8",
    );
    expect(html).toContain(
      '<link rel="icon" href="/favicon.ico?v=20261212" sizes="any" />',
    );
  });

  it("links the favicon from the app layout head", async () => {
    const source = await readFile(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(source).toContain(
      '<link rel="icon" href="/favicon.ico?v=20261212" sizes="any" />',
    );
  });

  it("does not ship an app icon file convention that overrides the layout link", async () => {
    // Next.js auto-generates <link rel="icon" href="/icon.svg"> from
    // app/icon.svg and de-dupes the handwritten /favicon.ico link in the
    // layout, so authenticated pages would stop requesting the favicon.
    await expect(readFile(new URL("./icon.svg", import.meta.url))).rejects.toThrow();
  });
});

describe("landing SEO head injection", () => {
  const artifact = '<html><head>    <title>SignFlow</title>\n  </head><body></body></html>';
  const injected = injectSeoHead(artifact);

  it("injects canonical, Open Graph, Twitter and structured data before </head>", () => {
    expect(injected).toContain('rel="canonical" href="https://signflow.cn/"');
    expect(injected).toContain('name="robots" content="index, follow');
    expect(injected).toContain('property="og:type" content="website"');
    expect(injected).toContain('property="og:title" content="SignFlow');
    expect(injected).toContain('property="og:image" content="https://signflow.cn/landing/assets/');
    expect(injected).toContain('name="twitter:card" content="summary_large_image"');
    expect(injected).toContain('type="application/ld+json"');
    expect(injected).toContain('"@type":"SoftwareApplication"');
    expect(injected).toContain('"@type":"Organization"');
    expect(injected.indexOf('<script type="application/ld+json">')).toBeLessThan(
      injected.indexOf("</head>"),
    );
  });

  it("declares the logo so Google can crawl and recognize the brand mark", () => {
    expect(LOGO_URL).toBe(
      "https://signflow.cn/landing/assets/signflow-mark.svg?v=20260908-a06-compact-transparent",
    );
    expect(injected).toContain(`rel="image_src" href="${LOGO_URL}"`);
    expect(injected).toContain(`"@type":"ImageObject"`);
    expect(injected).toContain(`"url":"${LOGO_URL}"`);
    expect(injected).toContain(`"contentUrl":"${LOGO_URL}"`);
    // Organization.logo is the Google-recommended structured-data signal.
    const graph = injected.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    );
    expect(graph).not.toBeNull();
    const data = JSON.parse(graph![1]!);
    const org = data["@graph"].find((n: { "@type": string }) => n["@type"] === "Organization");
    expect(org.logo["@type"]).toBe("ImageObject");
    expect(org.logo.url).toBe(LOGO_URL);
  });

  it("is idempotent so a future artifact with SEO tags cannot duplicate them", () => {
    expect(injectSeoHead(injected)).toBe(injected);
  });

  it("leaves the frozen artifact untouched when the head anchor is absent", () => {
    expect(injectSeoHead("<!doctype html><html><body>noop</body></html>")).toBe(
      "<!doctype html><html><body>noop</body></html>",
    );
  });

  it("injects into the real frozen artifact and the route composes it", async () => {
    const artifact = await readFile(
      new URL("../public/landing/index.html", import.meta.url),
      "utf8",
    );
    const served = injectSeoHead(artifact);
    expect(served).toContain(`<!-- ${SEO_HEAD_TOKEN} -->`);
    expect(served).toContain('rel="canonical" href="https://signflow.cn/"');
    expect(served).toContain('"@type":"SoftwareApplication"');

    // The route handler must actually apply the injection to what it serves.
    const routeSource = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    expect(routeSource).toContain("injectSeoHead(");
  });
});

describe("landing legal footer link injection", () => {
  const artifactFooter =
    '<div class="footer-bottom"><span>© 2026 SignFlow. All rights reserved.</span' +
    '><span>Privacy Policy &nbsp; · &nbsp; Terms of Use</span></div>';

  it("turns the inert footer text into three real legal links", () => {
    const served = injectLegalLinks(`<html><head></head><body>${artifactFooter}</body></html>`);
    expect(served).toContain('<a href="/privacy">Privacy Policy</a>');
    expect(served).toContain('<a href="/terms">Terms of Use</a>');
    expect(served).toContain('<a href="/refund">Refund Policy</a>');
    expect(served).not.toContain(">Privacy Policy &nbsp; · &nbsp; Terms of Use</span>");
  });

  it("adds footer link styles that inherit color and expose a focus ring", () => {
    const served = injectLegalLinks(`<html><head></head><body>${artifactFooter}</body></html>`);
    expect(served).toContain(`<style ${LEGAL_LINKS_TOKEN}>`);
    expect(served).toContain(".footer-bottom a { color: inherit;");
    expect(served).toContain(".footer-bottom a:focus-visible {");
    expect(served.indexOf(`<style ${LEGAL_LINKS_TOKEN}>`)).toBeLessThan(
      served.indexOf("</head>"),
    );
  });

  it("is idempotent so repeated serving cannot duplicate links or styles", () => {
    const once = injectLegalLinks(`<html><head></head><body>${artifactFooter}</body></html>`);
    expect(injectLegalLinks(once)).toBe(once);
  });

  it("leaves the artifact untouched when the expected footer text is absent", () => {
    const html = "<!doctype html><html><body>noop</body></html>";
    expect(injectLegalLinks(html)).toBe(html);
  });

  it("injects into the real frozen artifact and the route composes it", async () => {
    const artifact = await readFile(
      new URL("../public/landing/index.html", import.meta.url),
      "utf8",
    );
    expect(artifact).toContain("Privacy Policy &nbsp; · &nbsp; Terms of Use");
    const served = injectLegalLinks(artifact);
    expect(served).toContain('<a href="/privacy">Privacy Policy</a>');
    expect(served).toContain('<a href="/terms">Terms of Use</a>');
    expect(served).toContain('<a href="/refund">Refund Policy</a>');

    const routeSource = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    expect(routeSource).toContain("injectLegalLinks(");
  });
});
