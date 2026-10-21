# SignFlow landing page prototype

**Status:** VALIDATED STATIC LANDING DIRECTION — public-page visual source of truth; integrate behavior into production code without replacing the approved layout.

## Question

Does a Vuely-structure public marketing page, differentiated by opportunity intelligence and a restrained orange signal accent, communicate SignFlow's lead-to-proposal position clearly?

## Run

From the repository root:

```bash
python3 -m http.server 4173 -d prototypes/signflow-landing-page
```

Open `http://localhost:4173/`.

The page is a single approved direction. It includes:

- a sky-to-warm-canvas hero and a scroll-condensing glass navigation pill;
- the approved `Find and win more signage deals.` hero promise;
- the Product Owner-approved `Explore opportunities` hero action, which opens the real login surface with `/opportunities` as the return target, and the latest single-button closing CTA;
- the original footer `Sign in` action opens the Supabase-backed access form inside a native, keyboard-dismissable landing-page dialog, so application access does not add, remove, reorder, or restyle visible landing-page elements; internal product pages contain no login form or login link;
- an eight-stage `Opportunity → Project → Survey → Cleanup → Mockup → Pricing → Proposal → Seller + Client Signatures` product demo, adding opportunity discovery before the Vuely-aligned delivery flow;
- looping shop-logo and testimonial marquees;
- an official Google Maps embed behind sourced opportunity cards;
- consistent Image 2 storefront assets across the phone survey, full-surface pointer/keyboard before-and-after comparison, and rendered proposal page;
- scroll-triggered result counters plus alternating product sections, case study, pricing, ROI calculator, FAQ, guides, and final CTA;
- monthly/annual pricing, interactive ROI inputs, keyboard-operable FAQ, mobile navigation, and reduced-motion fallbacks.

The storefront before/after images were generated with the built-in Image 2 workflow. The proposal page is deterministic HTML rendered to PNG with the generated after image; price, scope, measurements, and version text are not model-generated. Shops, metrics, quotes, and brand remain illustrative. The prototype does not reuse Vuely's proprietary logo, photos, customer marks, testimonials, or source code.

The Opportunity workspace renders the Product Owner-selected compact `A-06` App Icon geometry from the second visual reference, not the wider continuous-stroke S from the first reference. Its left downfold, center bite, and lower arrow are canonical. The source is `apps/web/public/brand/signflow-mark.svg`; the mark uses a transparent canvas with no white tile or other background. The standalone landing directory and Next.js app icon carry byte-identical deploy copies, and consumers use a versioned asset URL to avoid stale browser caches. The contract test rejects geometry or background drift. Do not redraw the mark independently; the text wordmark remains lowercase `signflow` in both.

## Production handoff

Keep this prototype as the visual regression reference for the public landing page. The visible Phase 0 composition frozen by commit `94f92da` is the recovery baseline; the only approved visual delta is the later Product Owner-selected canonical A-06 Logo. Production integration must preserve the approved layout fidelity, opportunity-first copy, signal color, density and motion level. Authentication may reuse the footer `Sign in` action and its hidden dialog, but must not add a navigation item, change the hero actions, or add a second closing CTA. The landing authentication dialog offers Google OAuth and passwordless email Magic Link only; password fields must not return.
