# Text drafts over a saved Mockup — browser evidence

Date: 2026-11-14, Asia/Shanghai. Test owner: Codex / `photo_loading_audit`; runtime and integration owner: main Codex agent; visual acceptance owner: Product Owner.

## Scope and evidence contract

- **OBSERVED — user report:** entering a new text line does not show its 2D text on the photo. Existing saved 3D must remain as the background.
- **OBSERVED — repository baseline:** [Text Lines UI evidence](../../../../docs/ui-evidence/mockup-text-lines-2026-11-12.md) requires actual decoded local PNG previews and photo-scoped drafts. [Saved 3D evidence](../card-generation-2026-11-13/verification.md) requires preserving the saved After image when text is added, edited or restored. The earlier After-source checks did not assert that draft pixels themselves were visible.
- **OBSERVED — Vuely evidence:** the reviewed [Text + Raceway frames](../../../../docs/research/vuely-video-evidence-matrix.md#11-text--raceway) establish independent text rows and text/artwork mixing. The saved-result/draft filtering rule below is our implementation contract, not a claim about Vuely source code.
- **OUR DESIGN:** display new or changed local text over the saved After background. Suppress unchanged text already frozen into the saved generation; restoring the frozen values suppresses that overlay again. Keep normal Artwork hidden over the existing saved result, preserve original item indexes/default placement, and apply the same draft filtering to enlarged preview.
- **Ownership:** this agent created only `tests/e2e/mockup-text-draft-overlay.spec.ts` and this new evidence directory. The runtime changes, unit tests, task ledger and local commit are owned by the main agent. Existing fixtures/specs, runtime source and the shared Git index were not edited by this agent.

## Red check

Exact command:

```sh
E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-text-draft-overlay.spec.ts --workers=1
```

**OBSERVED:** exit **1**, one failed test. The authorized-fixture workspace and succeeded job `44` first displayed the saved `d…d` After asset. After Add Line and entering `Oak & Pine`, `[data-artwork-id^="text-line:"] img` did not exist for the 5000ms assertion interval. This was an absent overlay, not an undecoded or fully transparent PNG. The exact initial test and Playwright error context are preserved in `red/`, with command, failure and SHA256 in `red/result.json`.

**OBSERVED — source inspection before repair:** `cleanup-controls-session.tsx` passed `afterArtworks=[]` whenever `generatedAfterUrl && !editGeneratedPlacement`; this suppressed new local text together with already-baked Artwork.

## Current-diff browser checks

The same exact command above was run after the main agent's runtime repair. First green run: exit **0**, **7/7**, 16.5s (`browser.log`). After the main agent's final map-wrapper formatting change, the complete seven cases were rerun: exit **0**, **7/7**, 16.4s (`browser-final.log`).

| Case                                                           | Observed result                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Five viewports: 1440×900, 1280×720, 768×1024, 390×844, 360×800 | Before input, no text overlay. New text appears as a loaded PNG; changing text updates its source. Face color changes to `#C21D4F` appear in its real decoded pixels. Saved After `src` remains unchanged.                                                                                                                                                                                       |
| Enlarged preview                                               | Same saved background hash and the changed-color draft PNG are visible.                                                                                                                                                                                                                                                                                                                          |
| Delete                                                         | Removing the text row clears both canvas and enlarged-preview PNG; saved background stays unchanged.                                                                                                                                                                                                                                                                                             |
| Reload and A→B→A                                               | Photo A's draft restores after reload, does not appear on photo B, and returns when A is selected again. B retains its independent draft.                                                                                                                                                                                                                                                        |
| Frozen saved text                                              | A legal snapshot is constructed by the real `prepareMockupTextComposition` using bundled Inter paths. Unchanged frozen text produces no duplicate PNG in canvas or enlarged view. Changing text or Face color shows a PNG; restoring either original value removes it. Adding a second row displays only the new row. Removing that row and reloading leave the unchanged frozen row unoverlaid. |
| Side effects and viewport checks                               | All non-GET API requests `[]`, fixture write attempts `[]`, console/page errors `[]`, horizontal overflow `0/5`; Reduced Motion active.                                                                                                                                                                                                                                                          |

**OBSERVED — pixel proof:** at every viewport, canvas and enlarged draft PNGs decode to **658×83** and each contains **15,483** pixels with alpha ≥128 and RGB within two values of `[194,29,79]`. The PNG is not empty or transparent. Per-viewport JSON files contain the raw measurements. `canvas-*.png` and `zoom-*.png` show the visible result; the mobile canvas screenshot was also inspected directly.

Additional verification:

```sh
pnpm exec prettier --check tests/e2e/mockup-text-draft-overlay.spec.ts
```

Exit **0**. New-file whitespace check used `git diff --no-index --check /dev/null tests/e2e/mockup-text-draft-overlay.spec.ts`; it emitted no warnings. The wrapper accepted normal no-index difference status `1` and exited **0**. This agent did not rerun or overwrite any historical evidence directory.

## Limits and handoff

- **OBSERVED:** browser tests reuse `installTextFixture` as a helper; no existing `.spec.ts` file is imported. API identity, workspace, job and saved image are isolated fixtures. The saved image is a synthetic facade associated with a succeeded fixture job; this proves display behavior, not real image-model quality or production authorization.
- **INFERRED:** preserving the saved After source plus exposing only changed text meets the local draft-preview contract without replacing the saved generation. Runtime unit checks and integration are recorded separately by the main agent; this browser record does not claim to have run those commands itself.
- **Remaining owner / condition / next action:** Product Owner checks the actual photo/Sign3 in the authorized local app. This browser evidence does not claim to have opened that real account. The main agent reviews the isolated new test, updates the unique task ledger and creates the task's local commit. File ownership is returned to the main agent after this record.

Main integration: 71 tests across cleanup-controls, cleanup-controls-session, mockup-editor, mockup-text-preview and mockup-text-draft-overlay passed. `pnpm --dir apps/web typecheck` and scoped ESLint exited 0. The three shared runtime files and append-only ledger have existing unstaged work. The exact task delta is in `integration.patch.gz`, verified by replay and SHA-256.
