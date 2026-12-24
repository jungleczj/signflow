import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { calculateChannelLetterBudget } from "./projects/[projectId]/mockups/new/proposal-price-calculation";
import { PRICING_DEFAULT_VALUES } from "./settings/pricing-settings";

const read = (path: string) => readFile(new URL(path, import.meta.url), "utf8");

describe("SignFlow visual system", () => {
  it("matches the sample proposal to the editor's five-letter budget", async () => {
    const html = await read("../public/landing/index.html");
    const budget = calculateChannelLetterBudget({
      values: PRICING_DEFAULT_VALUES,
      bookVersion: 3,
      items: [{ letterCount: 5, heightInches: 30 }],
      illumination: "Halo LED",
      mounting: "Stud mount",
      accuracy: "VISUAL_ONLY",
    })!;
    const { estimate } = budget;
    const money = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    });
    const lines = [
      ...html.matchAll(
        /<dt>([^<]+)(?:<small>[^<]*<\/small>)?<\/dt>\s*<dd>([^<]+)<\/dd>/g,
      ),
    ];
    expect(lines.map(([, name, amount]) => [name, amount])).toEqual([
      ["Materials", money.format(estimate.materialsCents / 100)],
      ["Labor", money.format(estimate.laborCents / 100)],
      ["Installation", money.format(estimate.installationCents / 100)],
      ["Add-ons", money.format(estimate.addOnsCents / 100)],
      ["Subtotal", money.format(estimate.subtotalCents / 100)],
      ["Estimated total", money.format(estimate.totalCents / 100)],
    ]);
    expect(html).not.toContain("Permit allowance");
    expect(html).toContain(
      "Excludes tax, permits, travel and site-specific installation conditions.",
    );
  });
  it("keeps the lower-page proof, workflow and plans connected to both themes", async () => {
    const landing = await read("../public/landing/index.html");
    expect(landing).toContain('id="proof-pages"');
    expect(landing).not.toContain("app.signflow.example");
    expect(landing).toContain('id="comparison-slider"');
    expect(landing).toContain('id="roi-total"');
    expect(landing.match(/class="faq-button"/g)).toHaveLength(7);
    expect(landing.match(/>Get started<\/a>/g)).toHaveLength(3);
    const css = await read("./opportunities/discovery-map.module.css");
    expect(css).toContain("var(--glass)");
    expect(css).toContain("var(--on-primary)");
  });

  it("opens the eight-step gallery with opportunity discovery and protects the facade", async () => {
    const landing = await read("../public/landing/index.html");
    const study = await read("../public/landing/assets/sign-study.js");
    const frames = Array.from(
      study.matchAll(/\bid:\s*"([\w-]+)"/g),
      (match) => match[1],
    );
    expect(frames).toEqual([
      "opportunity",
      "survey",
      "placement",
      "render",
      "lighting",
      "angle",
      "details",
      "proposal",
    ]);
    expect(landing).not.toContain("feDisplacementMap");
    const css = await read("../public/landing/assets/editorial.css");
    expect(css).not.toMatch(/lettering-mask|skewY\(/);
    const photo = landing
      .split('class="hero-print"')[1]!
      .split('class="sky"')[0]!;
    expect(photo.match(/<img\b/g)).toHaveLength(1);
    expect(photo).toContain('width="1672" height="941"');
    expect(css).toMatch(
      /\.hero \.logo-band,[^{]*\.band-return\s*\{[^}]*matrix3d/,
    );
    expect(css).toMatch(/\.band-return \.marquee-track\s*\{[^}]*var\(--fold\)/);
    expect(css).not.toMatch(/\.hero-print::?after/);
    expect(study).toContain('class="study-item"');
    expect(study).toContain("survey-frame");
  });

  it("uses the public opportunity map for each visible discovery preview", async () => {
    const landing = await read("../public/landing/index.html");
    const map = await read("./landing/opportunity-map/page.tsx");
    expect(
      landing.match(/data-source="\/landing\/opportunity-map"/g),
    ).toHaveLength(3);
    expect(landing).not.toContain("google.com/maps?");
    expect(map).toContain("<OpportunityDiscoveryMap");
    expect(map).toContain("/api/public-opportunities?scope=catalog");
    expect(map).toContain('credentials: "omit"');
    expect(map).not.toMatch(/opportunity\.test-fixture|\/api\/sources\/sync/);
  });

  it("keeps the illustrated workflow out of the text-only shop marquee", async () => {
    const landing = await read("../public/landing/index.html");
    const band = landing.split('class="logo-band"')[1]!.split("</section>")[0]!;
    expect(
      landing.split('class="hero-print"')[1]!.split('class="sky"')[0],
    ).toContain('class="logo-band"');
    expect(band).toContain("Built for real signage professionals");
    expect(band).not.toMatch(/<img|<picture|data-view=|class="plate"/);
    expect(
      Array.from(
        band.matchAll(/class="shop-logo">([^<]+)</g),
        (match) => match[1],
      ),
    ).toEqual([
      "Lettercraft",
      "BRIGHTMARK",
      "Westline Graphics",
      "FIELD &amp; FORM",
      "Signal Works",
      "NORTHSTAR SIGNS",
    ]);
  });

  it("shares the display face, glass and motion preferences across product surfaces", async () => {
    const [skin, layout] = await Promise.all([
      read("./visual-system.css"),
      read("./layout.tsx"),
    ]);
    expect(layout).toContain('import "./visual-system.css"');
    for (const token of [
      "--glass:",
      "--display-font:",
      "--on-primary:",
      "prefers-reduced-motion",
    ]) {
      expect(skin).toContain(token);
    }
    expect(skin).toContain("Instrument Serif");
    expect(skin).toContain('[data-theme="dark"]');
  });

  it("keeps real navigation, discovery, the full pipeline and pricing while adding the interactive sign study", async () => {
    const landing = await read("../public/landing/index.html");
    expect(landing).toContain(
      'href="#access" data-access-open>Explore opportunities',
    );
    expect(landing).toContain('href="/free-trial"');
    expect(landing).toContain("signflow-dusk.webp");
    expect(landing).toContain('id="access-frame"');
    expect(landing).toContain('id="billing-annual"');
    expect(landing).toContain('id="demo-play"');
    expect(landing).toContain("sign-study.js");
    expect(landing).toContain("data-motion-toggle");
    expect(landing).not.toContain("SignFlow.html");
    const stages = [...landing.matchAll(/data-demo-step="([^"]+)"/g)].map(
      (item) => item[1],
    );
    expect(stages).toEqual([
      "opportunity",
      "project",
      "survey",
      "cleanup",
      "mockup",
      "pricing",
      "proposal",
      "signatures",
    ]);
    expect(
      [...landing.matchAll(/data-demo-panel="([^"]+)"/g)].map(
        (item) => item[1],
      ),
    ).toEqual(stages);
    expect(landing).toContain("data-access-open>Sign in");
  });
});
