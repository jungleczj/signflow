# Task 2 — Proposal long-page UI preview

Design preview only; no product implementation approval. Task status is maintained in the unique task ledger.

## Contract and plan — 2026-11-22

- User intent: preview the cards revealed by Build Proposal / Edit Proposal, in the order of the six supplied screenshots, before changing the product.
- `OBSERVED`: screenshot 1 shows the action; screenshots 2–4 show Sign Specifications, front / section diagrams, material summary, per-element dimensions, colors and options; screenshot 5 shows Price estimate, Local Sign Codes and generation Details; screenshot 6 shows an overlay with price breakdown and a range action. Reviewed local video 17 contact sheet `17-batch-01-page-001.png` as supporting evidence.
- `OUR DESIGN`: use canonical SignFlow branding, existing warm neutral tokens, fixed 256px sidebar and mobile bottom navigation. Use a standalone HTML review artifact, outside the Next.js runtime. Use an original SIGNFLOW illustration and explicitly marked sample dimensions, rather than copying third-party customer artwork. Reference dimensions do not establish survey accuracy; show `VISUAL_ONLY`. Local codes show verification placeholders, never invented municipal rules.
- `INFERRED`: the precise production condition for “created” must come from a persisted draft/version, not a local click or presence of a mockup. This preview's scenario selector only demonstrates the two requested labels.
- Approaches: a standalone HTML preview offers the requested scroll and modal interactions with zero business writes; an image alone cannot demonstrate them; changing the real builder would exceed the user's explicit preview-only scope. Selected implementation approach is the standalone preview, as an implementation choice.
- Scope: single long page, card order, Build / Edit scenarios, Calculate opening a bottom sheet, range display, Escape / close / focus restoration. Other actions are disabled in this preview. No API, Storage, localStorage, notifications, model calls, pricing engine or PDF export.
- Ownership: root owns this directory and the append-only task ledger. Settings task runs independently in its own files/port. Root integrates evidence and reviews both tasks; no shared cloud state.
- Baseline gap: no standalone artifact at this path; production Proposal logic remains untouched.
- Execution: create HTML → serve on an independent loopback port → check five viewports and the two entry scenarios / modal / keyboard / focus / Reduced Motion → save screenshots and results → request visual acceptance. Only after acceptance may a later product implementation task begin.
- Verification: `node .scratch/proposal-builder-preview/verify.mjs` against a local server started with `python3 -m http.server 4178 --bind 127.0.0.1`. Expected: five zero-overflow, zero-console-error viewports, fixed navigation, reveal/order, range, Escape and focus assertions. Results in `verification.json`; screenshots in this directory.
- Remaining gate: Product Owner visual acceptance. Owner: Product Owner; impact: no real builder implementation or persistence; release condition: written acceptance or corrections; next action: review the HTML and screenshots.

Task status is maintained only in [the unique task ledger](../mockup-editor/current-task-status-2026-11-01.md). This file is the preview contract/evidence, not a second task tracker. Existing Quote/Proposal design constraints remain in [the canonical spec](../../docs/templates/quote-and-proposal-spec.md).

## Verification evidence — 2026-11-22

- `node .scratch/proposal-builder-preview/verify.mjs` — exit 0, 5/5 viewports. Zero horizontal overflow and console/page errors; desktop/tablet and mobile navigation stayed fixed. Both Build/Edit scenarios, ordered cards, keyboard activation, pricing modal range toggling, Escape and focus restoration, and Reduced Motion passed. Results: `verification.json`; long-page and modal screenshots are adjacent.
- User feedback added explicit dimension endpoints. Front width/height use directly drawn end ticks; section depth/height/width use directly drawn arrows at both ends, with non-scaling strokes. `dimension-lines.png` was visually checked. SVG markers were replaced because they were inconsistent in the initial rendering. This affects the standalone preview only.
- A close-event race could steal focus after moving to another control; the close handler now restores focus only when it is still in the dialog/body, leaving subsequent keyboard navigation intact. Browser regression covers the real sequence.
- Initial browser launch was rejected by macOS sandbox with MachPort permission failure. The local-only browser check then ran with approved elevated execution; no business data/API was used.
- Independent review confirmed card ordering, Build/Edit semantics, price sheet, VISUAL_ONLY and unverified code placeholders.
- `pnpm exec prettier --check .scratch/proposal-builder-preview/index.html .scratch/proposal-builder-preview/README.md .scratch/proposal-builder-preview/verify.mjs` and scoped `git diff --check` are required before local commit.

### Second dimension feedback

The section callouts now explicitly read `Illumination: Front-lit LED` and `Mounting: Flush`. The front-view dashed red rectangle hugs the actual sign glyph bounds after `document.fonts.ready`, using Canvas ink metrics; width/height lines and their endpoint ticks follow those bounds. The full four-sided outline replaces the earlier loose three-sided guide. Five-viewpoint verification includes exact callout text and tight glyph-height bounds; final run exited 0, 5/5. No production Proposal file was changed.
