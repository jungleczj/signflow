# Visual reviewer candidate screen (2026-11-27)

**OBSERVED:** The only existing non-private candidate with a reproducible source and output is the synthetic `right-day` image. Its DAY view visibly shows purple Halo light even though DAY requires LEDs off. The frozen gold label is therefore `verdict=REJECT` and `checks.dayLightsOff=FAIL`; other checks are deliberately unlabeled. The storefront manifest still calls the viewpoint variant `IN_REVIEW`, so this sample is a diagnostic screen, not qualifying production evidence.

**OBSERVED:** The production reviewer has six check names: `artworkIdentity`, `oldSignRemoved`, `dayLightsOff`, `nightSignPresent`, `sceneConsistency`, and `returnAppearance`. Its result parser requires PASS/FAIL/UNCERTAIN for every check and confidence at least 0.95 for an overall PASS. The current proposed prompt is frozen by SHA-256 in `manifest.json`. The score script verifies the exact prompt-source and asset hashes before comparing a model prediction to the gold label.

Run the scorer from the repository root with a JSON array containing one object per case:

```json
[{"id":"synthetic-right-day-halo-violation","verdict":"REJECT","checks":{"dayLightsOff":"FAIL"}}]
```

```sh
node .scratch/mockup-editor/evaluation/visual-review-fixed-set-2026-11-27/score.mjs /absolute/path/to/predictions.json
```

The script performs **no network call, database write, Registry update or image editing**. Its output always says `approvalEligible:false`, even if this candidate screen passes. The example JSON above is only a scorer self-check, not an AI prediction or a model evaluation result.

`send-once.mjs` prepares this one frozen sample against the current proposed Registry prompt and candidate model definition. Run it without arguments first: it prints only hashes, image MIME types and byte count. It preserves PNG alpha for Artwork, uses 1024-pixel normalization and the six-check structured schema, and makes no network call in this mode. The `--send` mode requires `VISUAL_REVIEW_EVAL_SEND=I_CONFIRM_ONE_SYNTHETIC_CASE`, reads `GEMINI_API_KEY` from the local app environment without printing it, writes an exclusive `paid-attempt.json` **before** the single request, enforces a 30-second timeout and 8192-byte response bound, saves only sanitized result fields, and invokes `score.mjs`. An ambiguous timeout must not be retried by deleting the attempt marker. The main agent owns whether to make that one paid call.

**OBSERVED / first model probe:** `result.json` records one actual non-private synthetic candidate evaluation. The model returned `REJECT`, `dayLightsOff=FAIL`, confidence 0.82. This matches the single frozen gold check. The sample is diagnostic only, so the route remains `PENDING_EVALUATION`.

**OUR DESIGN / remaining gate:** Expand to an independently reviewed fixed set with photoreal positive and negative DAY/NIGHT pairs, color/return deviations, several walls/sign types and documented provenance. Freeze input/output hashes and expected checks before running each model. Then run the pending reviewer against every case using its exact Registry prompt/schema, record per-case raw verdict, usage, cost and latency without private media in logs, compute false approvals and false rejections, and explicitly review the threshold before changing Registry status.

**OBSERVED / input correction in the current working diff:** The reviewer previously converted transparent Artwork PNG to JPEG, which erased alpha and turned empty pixels black. The main implementation has now changed the reviewer to keep PNG/JPEG/WebP in their own formats and preserve Artwork alpha; its targeted tests pass. That correction is local and has not been proven by a deployed production response. This evaluation directory does not change production code.

## Additional synthetic diagnostics

`build-synthetic-pairs.mjs` deterministically derives an illustrated DAY/NIGHT sign pair from the repository's synthetic `storefront-day-front.png` source. The source and all derived PNG hashes are frozen in `expanded-manifest.json`. These images are **diagnostic illustrations** and are never product outputs, field photographs or evidence that the image generator can create this quality. In particular, the provisional passing pair has not been independently qualified for photorealism and cannot count toward model approval.

The additional cases are: complete large and small glyph lighting with no backer (provisional positive), an obvious black backing rectangle (expected `sceneConsistency=FAIL`), and an unlit small tagline beneath glowing main letters (expected `nightSignPresent=FAIL`). Run `node build-synthetic-pairs.mjs` to verify the immutable outputs. A future evaluator can score one prediction per case with `node score-expanded.mjs /absolute/path/to/predictions.json`. The script checks every asset, case manifest and prompt hash before comparing verdicts and checks, always reports `approvalEligible:false`, and sends no model request. All case images and transparent Artwork remain PNG; an eventual reviewer runner must preserve each asset's source MIME and alpha when constructing multimodal requests. The existing one-case `send-once.mjs` and its already obtained result remain unchanged.

**OBSERVED / two additional model probes:** `send-expanded-once.mjs` sent each frozen negative case once with the current prompt and four PNG inputs. The black-panel case returned `REJECT`, confidence 0.80, `sceneConsistency=FAIL` (also `nightSignPresent=FAIL`). The unlit-tagline case returned `REJECT`, confidence 0.82, `nightSignPresent=FAIL`. Sanitized results and exclusive paid-attempt markers are stored beside the fixtures. Both match their pre-frozen defect labels. The provisional positive was not sent or counted; these three negative probes do not qualify the route for production approval.
