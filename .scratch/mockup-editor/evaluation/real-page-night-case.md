# Task 22 real page NIGHT input (2026-10-30)

- **OBSERVED:** In the logged-in Chrome page at `localhost:3019/projects/11/mockups/new?signId=39`, the URL stayed on Sign 5 even while the UI briefly had Sign 6 selected. After selecting the `View Sign 5, photo 1` thumbnail, the accessibility tree confirmed Sign 5 selected. Do not infer the selected Sign from the URL alone.
- **OBSERVED:** `prepare-real-page-input.mjs` used a temporary, isolated Chrome profile with the already authorized login and only `GET` requests. It read the authenticated Project 11 mockup workspace and the copied profile's three localStorage keys, then deleted the temporary profile. It did not mount the editor, trigger Cleanup, generate a mockup, or call Gemini.
- **OBSERVED:** The frozen case is [`runs/real-project11-sign5-XoTxMm/manifest.json`](./runs/real-project11-sign5-XoTxMm/manifest.json): Sign 5 / Photo 20 / active Cleanup version 14 / selected uploaded artwork version 1. Both downloaded assets matched their stored SHA-256 hashes. The clean plate is a 447×447 PNG of a gray wall; the artwork is the actual 646×147 ECHARTS PNG. The selected Composition is Channel Letters, Halo, Flush Mount, Acrylic, Face/Return/LED on, colors from artwork, Night View on. No placement was persisted for this photo, so the product's default center `(0.5, 0.35)` and width ratio `0.62` apply.
- **OBSERVED:** `prepare-real-night-candidate.mjs --prepare` uses the product `buildMockupPrompt`, the frozen real Composition, and the same image canonicalization and placement-reference recipe as the worker. The resulting [`night-candidate/manifest.json`](./runs/real-project11-sign5-XoTxMm/night-candidate/manifest.json) records prompt SHA-256 `51fba4b63ff8dd8d2e0496b50305c2aa478718c72d08c55fc2d3fa3615ac142d` and request-body SHA-256 `273e429372b65c912c4a0c90ac817c01e11fa2bd973ff0844ca68f4f2a921cc7`. It sends three labeled image parts: actual clean plate, actual uploaded artwork, and placement reference made from those images. No paid request was made.
- **LIMITATION:** The 447×447 Sign 5 clean plate shows almost only a wall. It can test sign rendering and whether that wall changes to night exposure, but cannot alone verify the supplied Task 22 storefront examples' sky, windows, pavement, vegetation, and full-scene day-to-night coherence. A separate authorized real storefront photo is needed for that broader visual criterion.
- **LIMITATION:** This local candidate path does not create a product mockup job or save a render to Supabase. The live route was reported as `PENDING_EVALUATION`; actual UI Generate → persisted DAY/NIGHT → reload remains a separate stage gate. The script's NIGHT candidate is one paid call if `--send` is later explicitly run with the environment opt-in and API key. Its exclusive marker prevents a duplicate call after an ambiguous timeout.

Recreate the read-only frozen source after observing Sign 5 selected in the live page:

```sh
MOCKUP_REAL_BASE_URL=http://localhost:3019 \
  node .scratch/mockup-editor/evaluation/prepare-real-page-input.mjs --sign5-selected
```

Prepare this case offline without a Gemini call:

```sh
node .scratch/mockup-editor/evaluation/prepare-real-night-candidate.mjs \
  --input-dir /Users/chenzhijiang/Documents/ChatGPT/totti/.scratch/mockup-editor/evaluation/runs/real-project11-sign5-XoTxMm \
  --prepare
```

The generated image input, prompt, placement reference, and manifests are local ignored run artifacts. Never commit customer image bytes, profile copies, cookies, or API keys.
