import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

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

  it("tags the post-payment return so the app can refresh entitlements", async () => {
    const source = await readFile(new URL("./route.ts", import.meta.url), "utf8");
    const match = source.match(/const CHECKOUT_SCRIPT = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const script = match![1]!;

    expect(script).toContain('set("billing_refresh", "1")');
    expect(script).toContain("withRefreshMarker(readSafeReturn() || \"/opportunities\")");
  });
});
