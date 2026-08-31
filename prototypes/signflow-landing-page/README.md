# SignFlow landing page prototype

**Status:** THROWAWAY UI PROTOTYPE — do not ship as production code.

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
- an eight-stage `Opportunity → Project → Survey → Cleanup → Mockup → Pricing → Proposal → Seller + Client Signatures` product demo, adding opportunity discovery before the Vuely-aligned delivery flow;
- looping shop-logo and testimonial marquees;
- an official Google Maps embed behind sourced opportunity cards;
- consistent Image 2 storefront assets across the phone survey, full-surface pointer/keyboard before-and-after comparison, and rendered proposal page;
- scroll-triggered result counters plus alternating product sections, case study, pricing, ROI calculator, FAQ, guides, and final CTA;
- monthly/annual pricing, interactive ROI inputs, keyboard-operable FAQ, mobile navigation, and reduced-motion fallbacks.

The storefront before/after images were generated with the built-in Image 2 workflow. The proposal page is deterministic HTML rendered to PNG with the generated after image; price, scope, measurements, and version text are not model-generated. Shops, metrics, quotes, and brand remain illustrative. The prototype does not reuse Vuely's proprietary logo, photos, customer marks, testimonials, or source code.

## Keep after review

Record the accepted layout fidelity, opportunity-first copy, signal color, density, and motion level in the UI design specification. Then delete this prototype or absorb only the validated decisions into the production implementation.
