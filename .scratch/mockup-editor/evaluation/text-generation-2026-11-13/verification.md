# Text Lines generation verification — 2026-11-13

This is implementation evidence, not a second task ledger. Status/owner/next acceptance remain in [the unique ledger](../../current-task-status-2026-11-01.md).

## Three-way requirement check

| Source / requirement                                                                  | Current implementation / observed evidence                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **OBSERVED:** owner's Text Lines screenshots and accepted card correction             | Add Text/Add Line use the same editor. White Artwork tokens, border/10px radius, 32px text/select height, vertical Halo/Flush Mount/Acrylic dropdowns. Five viewport JSON/screenshots remain in `../text-lines-style-2026-11-13/`; zero overflow/console errors, visible keyboard focus, Reduced Motion.              |
| **OBSERVED:** Screenshot 2 removal                                                    | Color-review copy and its three actions stay absent; the candidate image remains visible and reloadable. Browser test also deletes all text and returns to existing single-Logo generation. QA status is not promoted automatically.                                                                                  |
| **Repository contract:** freeze text outlines, source provenance and immutable inputs | Real bundled Inter glyph paths and SHA256 font/path/composite hashes; authenticated preparation and generation rebuild; only current authorized project/sign/photo sources with matching bytes. Reject unsupported font, glyph, layout, forged metadata and foreign sources before queue/provider.                    |
| **OUR DESIGN:** retain independent fabrication and optional Artwork                   | Two distinct row colors/lighting/materials plus original Logo survive preparation, upload and generation HTTP validation, saved input readback, empty browser storage, reload and repeat generation. Pure text also generates without an uploaded Logo. Combined SVG contains paths and embedded normalized PNG only. |
| **Repository guard:** expected-current/idempotency and safe failures                  | Keep Current makes no upload/start; Replace carries generation 44; preparation photo switch makes no upload/start. Failed start retains draft, reload hides the internal asset, retry reuses the same active composite with one upload. Worker uses element-specific color/lighting QA and no Primary-wide recolor.   |

## Commands on current working tree

- `pnpm --dir packages/vertical-signage test` — exit 0, 214 tests / 7 files.
- `pnpm --dir apps/web exec vitest run src/lib/projects/mockup-text src/lib/projects/mockup-generation-worker.test.ts src/lib/projects/mockup-generation-http.test.ts src/lib/projects/mockup-generation-client.test.ts src/lib/projects/mockup-generation-server.test.ts src/lib/projects/project-assets.test.ts 'app/projects/[projectId]/mockup-text-lines.test.tsx' 'app/projects/[projectId]/mockup-text-lines-model.test.ts' 'app/projects/[projectId]/mockup-text-preview.test.ts' 'app/projects/[projectId]/mockups/new/mockup-editor.test.tsx' 'app/projects/[projectId]/mockups/new/mockup-review-actions.test.tsx' 'app/projects/[projectId]/project-mockup-composition-interaction.test.tsx' --silent` — exit 0, 242 tests / 15 files.
- `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-text-generation.spec.ts tests/e2e/mockup-text-lines.spec.ts --workers=1` — exit 0, 12 tests. Six generation journeys, one draft/preview journey, five viewports.
- `pnpm lint`, `pnpm typecheck` — exit 0, 6 tasks each.
- `NEXT_DIST_DIR=.next-text-build pnpm --dir apps/web build` — exit 0. Compiles the new API and browser route. Route tracing includes Inter 400/500/600/700 and OFL notice. Build-added tsconfig include is removed afterwards to preserve the existing configuration.
- Scoped Prettier and `git diff --check` — exit 0.

## Defects reproduced before correction

- A real frozen path SVG failed worker dimensions before any provider call: legacy density 144 doubled its frozen CSS-pixel dimensions. Text composition uses density 72; legacy rendering stays unchanged.
- Frontend root barrel import pulled Node modules into the browser. A browser-safe public composition subpath resolves that dependency boundary.
- Recreated filtered Artwork arrays caused a React update loop. Memoizing the display list restores stable selection effects.
- Reload applied the Primary text spec to Logo controls; a repeat-generation test showed changed source spec. Restoring the frozen Artwork spec and placements preserves the identical composition and reuses its asset.
- Reviewed text candidates were hidden by the draft preview, and their internal Artwork ID did not match the visible Logo. The browser test failed before the preview/readback correction and passes after it; no automatic review acceptance.
- Production collection hit a pre-existing SVG dimension RegExp escaping defect: minification converted a cooked backtick into an invalid template literal. Keeping the regex hex escape intact fixes the production parse; the optimized build now completes.

## Limits and checkpoint

**OBSERVED:** browser tests call the real preparation/upload-validation/generation HTTP functions with isolated identity, source/storage and queue implementations. Font paths and image bytes are real; successful image results are fixture responses. Worker tests inspect the real provider request boundary with a fake provider. None establishes live RLS, production persistence, paid output quality, billable usage or Product Owner acceptance. No cloud DB write, migration, deploy, push or paid generation was performed.

**OUR DESIGN:** publishable fonts currently use exact bundled Inter 400/500/600/700. System Arial/Georgia, synthetic weights, missing glyphs and unsupported direction/layout fail explicitly and retain drafts. Mixed NIGHT lighting and uncertain 3D Return/Face checks remain manual review under existing rules.

Existing editor/worker/generation files contain earlier uncommitted tasks. `integration-only.patch.gz` plus `integration-baselines.json` preserve this task's exact additional hunks without staging others' work. New modules and safely separable changes form a local checkpoint; it does not claim the entire dirty workspace is a standalone committed feature branch.

Patch archives use gzip to preserve standard unified-diff context bytes without presenting those context markers as source whitespace errors. Decompress before inspection/application; verify the recorded before hashes first. The accepted-UI prerequisite delta is also retained as a separate archive.
