# Task 22 — local image-model candidate check

Status: `PREPARED_ONLY` on 2026-10-30. These inputs have been built locally; **no Gemini call or cloud write has been made**. This is a candidate smoke check, not an approved model evaluation or evidence that 3D generation works in the product.

## Purpose and provenance

- **OBSERVED:** `packages/vertical-signage/src/mockup-prompt.ts` builds the current parameterized DAY/NIGHT prompt. `apps/web/src/lib/projects/mockup-generation-provider.ts` sends prompt plus labeled `CLEAN_PLATE`, `ARTWORK` and `PLACEMENT_REFERENCE` image parts to one `generateContent` call. The local script uses that same prompt builder and request shape; it does not invoke the production provider because that function correctly requires an approved model profile.
- **OBSERVED:** The route snapshot in `model-route.snapshot.json` comes from the Product Owner's read-only query: `image.mockup.generate` is `PENDING_EVALUATION`, `evaluated=false`. This file is a frozen candidate reference, never a replacement for live Model Registry state.
- **OBSERVED:** The source fixture manifest marks the storefront images `SYNTHETIC_SPIKE_ONLY`, and its variant consistency review is `IN_REVIEW`. Their hashes are checked before preparation. These synthetic images can expose provider/prompt/perspective defects, but they cannot serve as real field-photo acceptance evidence or a final approved fixed set until variant consistency is reviewed.
- **OUR DESIGN:** `evaluate.mjs` creates one synthetic black logo, uses the current prompt builder with purple face/LED and black return as an **example only**, and prepares front DAY, right-oblique DAY and front NIGHT inputs. Future fixed cases must vary colors according to the chosen specifications.

## Offline preparation (zero paid calls)

From the repository root:

```sh
node .scratch/mockup-editor/evaluation/evaluate.mjs --case front-day
node .scratch/mockup-editor/evaluation/evaluate.mjs --case right-day
node .scratch/mockup-editor/evaluation/evaluate.mjs --case front-night
```

Each command writes ignored files in `evaluation/runs/<case>/`: `artwork.png`, `placement-reference.png`, `prompt.txt` and `manifest.json`. The manifest records the source, prompt, artwork, placement-reference and serialized-request SHA-256 values, selected parameters, image dimensions, source review status and `paidCallMade=false`. The script prints only hashes and paths; it never prints a secret, artwork bytes or an image body. Inspect each reference image before any model call.

## A single candidate call, when separately scheduled

Only after reviewing the exact case and confirming `GEMINI_API_KEY` is available in the process environment:

```sh
MOCKUP_EVAL_PAID_CALL=I_CONFIRM_ONE_CANDIDATE \
  node .scratch/mockup-editor/evaluation/evaluate.mjs --case right-day --send
```

The command makes **one** direct Gemini request, with no automatic retry and no Supabase call. It never changes registry status. An exclusive `paid-attempt.json` marker is written before submission; rerunning the same case is refused, even after a timeout whose billing outcome is unknown. Do not delete that marker merely to retry. The result image, output hash, HTTP status, elapsed milliseconds and returned usage are saved beside the input manifest. The API key must remain in a secret store/environment and must not be passed in chat, a CLI argument or a committed file. The `.gitignore` excludes run artifacts.

## Review before approving a production route

For each generated image, record visual judgments and links to the image/manifest with the following checks:

1. The exact artwork spelling, glyph contours, spacing and icon geometry survive; no added characters or panel.
2. Sign type, face/return/LED colors, material, mounting and lighting match the frozen specification. A disabled effect is absent.
3. Front and oblique outputs place the sign on the intended receiving plane. On the oblique image, baselines and mounting points follow facade convergence, and visible side depth, contact shadow and occlusion are physically plausible. The front image stays near frontal.
4. Roofline, cornices, facade seams, doors, windows, camera crop and distant scene pixels remain stable. Record any global repainting, darkening or wall texture change.
5. DAY/NIGHT use the same sign geometry and site identity. NIGHT has the selected local glow without changing unrelated windows or building geometry. The current production calls are independent, so this must be checked rather than assumed.
6. Output decodes as one full-frame image, aspect ratio is compatible with the clean plate, and provider usage/latency and failure state are recorded. Mark `PASS` only after human visual review and deterministic product QA; `CANDIDATE_SAVED_UNREVIEWED` is not a pass.

The fixed evaluation required by the Task 22 plan still needs at least two opposing color selections, two sign types, lit and unlit, with and without backer, two wall settings including front and clearly oblique views, plus DAY/NIGHT consistency. A clean plate and artwork from an authorized real project are also needed for final product acceptance. The existing synthetic right-view variant's consistency review must close before its output can count toward a qualified set. The model route stays pending until this actual evidence is reviewed and the Product Owner performs the approved forward-only registry update.

## Local verification performed

- `node .scratch/mockup-editor/evaluation/evaluate.mjs --case front-day` → exit 0; input manifest created, `paidCallMade=false`.
- `node .scratch/mockup-editor/evaluation/evaluate.mjs --case right-day` → exit 0; input manifest created, `paidCallMade=false`; reference image visually inspected for position.
- `node .scratch/mockup-editor/evaluation/evaluate.mjs --case front-night` → exit 0; input manifest created, `paidCallMade=false`.

No generated 3D image or provider quality claim is available yet.
