# Task 56 — per-line Generate Mockup alignment

Date: 2026-11-14, Asia/Shanghai. Implementation owner: Codex / `photo_loading_audit`. Acceptance owner: Product Owner. This is implementation and verification evidence, not a parallel task ledger.

## Contract and ownership

- **OBSERVED — user reference:** `/private/var/folders/l5/164spx8n27nbbtz29bp4kf1m0000gn/T/codex-clipboard-d3682d1b-913a-4152-aae9-84fd482d0d3e.png` highlights the Artwork Generate Mockup button above the text row. The requested text action must occupy the same horizontal position and precede the delete action.
- **OBSERVED — Vuely baseline:** [Text + Raceway evidence](../../../../docs/research/vuely-video-evidence-matrix.md#11-text--raceway) and its reviewed contact sheet establish independent text cards and shared Composition language. Per-card generation positioning is the user's requested extension, not a claim about Vuely implementation.
- **OBSERVED — repository acceptance:** [Text Lines UI evidence](../../../../docs/ui-evidence/mockup-text-lines-2026-11-12.md) and [Task 19](../../19-mockups-composition-append.md) require existing Artwork/card styling, five viewports, keyboard focus, Reduced Motion, zero overflow and zero browser errors.
- **OUR DESIGN:** group each text row's Generate, an empty noninteractive crop-width slot, and its existing delete action. Reuse Artwork's measured 16px card inset, 7px action gap, 38px icon slots and Generate button styles. Mobile actions may occupy their own line while keeping the same horizontal alignment. No crop control is added to text.
- **Ownership:** implementation changes are limited to `mockup-text-lines.tsx`, `mockup-text-lines.module.css`, the new task E2E and this evidence directory. The existing text regression writes 15 artifacts to its fixed historical evidence path; this run's copies are preserved in `text-regression/`, and the main agent was notified before any restoration of that historical path. No `mockup-editor`/editor CSS, shared Git index, task ledger, cloud data or paid provider was changed. The main agent owns integration, ledger updates and the task's separate commit.
- **Before snapshot:** [source copies, initial HEAD and SHA256](./before/manifest.json). Both owned source files were clean in Git when copied; `before/dirty.patch` is empty. The rest of the working tree was not reset or staged.

## Failing check and implementation

- **OBSERVED:** the new actual-component E2E at 1440×900 failed before implementation with text Generate left edge **92px** away from Artwork (required ≤1px). Command: `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-generate-alignment-task56.spec.ts --workers=1 --grep '1440x900'`; exit **1**.
- **OBSERVED:** the first sandboxed attempt could not launch Chromium (`MachPortRendezvousServer: Permission denied`). The permitted local isolated browser run above then reached the actual geometry assertion; it was not reported as an application failure.
- **OBSERVED:** the Generate button now precedes delete in DOM order. Its callback, accessible name, `aria-busy`, and disabled conditions are unchanged. A noninteractive `aria-hidden` span reserves the Artwork crop slot. Text editing, sign type, typography and Fabrication controls keep their behavior.

## Current-diff verification

| Check                               | Exact command                                                                                                                                           | Result                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Alignment and accessibility         | `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-generate-alignment-task56.spec.ts --workers=1`                           | Exit **0**; **5/5**, 5.7s                                                                                 |
| Existing text behavior              | `E2E_BASE_URL=http://127.0.0.1:3000 pnpm exec playwright test tests/e2e/mockup-text-lines.spec.ts --workers=1`                                          | Exit **0**; **6/6**, 9.0s; Add Text/Add Line, preview, ordering, delete/focus, photo isolation and reload |
| Existing text component/model tests | `pnpm --dir apps/web exec vitest run 'app/projects/[projectId]/mockup-text-lines.test.tsx' 'app/projects/[projectId]/mockup-text-lines-model.test.ts'`  | Exit **0**; **35/35** in 2 files, 531ms; includes disabled/blank/in-progress generation behavior          |
| Component lint                      | `pnpm --dir apps/web exec eslint 'app/projects/[projectId]/mockup-text-lines.tsx' --max-warnings=0`                                                     | Exit **0**                                                                                                |
| Web types                           | `pnpm --dir apps/web typecheck`                                                                                                                         | Exit **0**                                                                                                |
| Source formatting                   | `pnpm exec prettier --check 'apps/web/app/projects/[projectId]/mockup-text-lines.tsx' 'apps/web/app/projects/[projectId]/mockup-text-lines.module.css'` | Exit **0**                                                                                                |
| New E2E formatting                  | `pnpm exec prettier --write tests/e2e/mockup-generate-alignment-task56.spec.ts`                                                                         | Exit **0**; formatting only after the five passing checks                                                 |
| Owned source diff                   | `git diff --check -- 'apps/web/app/projects/[projectId]/mockup-text-lines.tsx' 'apps/web/app/projects/[projectId]/mockup-text-lines.module.css'`        | Exit **0**                                                                                                |

All browser tests use isolated API fixtures. They make no real tenant writes or paid calls. `writes=[]`, `console/pageerror=[]`. The text action was reached by Tab from sign type; the next Tab reached delete, and visible focus was verified. Blank text was disabled, nonblank text enabled. Reduced Motion was active. Fixed navigation displacement and horizontal overflow were both zero at every viewport.

| Viewport | Text row 1 left/right difference | Text row 2 left/right difference | Button height |
| -------- | -------------------------------- | -------------------------------- | ------------- |
| 1440×900 | 0px / 0px                        | 0px / 0px                        | 34px          |
| 1280×720 | 0px / 0px                        | 0px / 0px                        | 34px          |
| 768×1024 | 0px / 0px                        | 0px / 0px                        | 34px          |
| 390×844  | 0px / 0px                        | 0px / 0px                        | 34px          |
| 360×800  | 0px / 0px                        | 0px / 0px                        | 34px          |

The test also compares the actual enabled Artwork and text button font, border, background, color, padding and radius. Each pair of cards has the same left edge and width. Per-viewport JSON and PNG files are stored alongside this record. The mobile full-page capture includes existing fixed shell elements; no shell layout was changed.

## Delivery boundary

- **OBSERVED:** [exact source/test task diff](./task56.diff) and [file hashes](./manifest.json) are saved. Diff SHA256: `48d13bac205180488af1a5f6867d921fc9877c6722beff401be5291e98640bf6`.
- **INFERRED:** the bounded CSS and DOM-order change does not modify generation requests or backend contracts; existing callback and disabled tests plus the browser regression remain green.
- **Remaining owner / condition / next action:** Product Owner visual acceptance is outstanding. Main agent integrates the isolated task files, updates the unique ledger and creates the task's local commit. This agent did not stage or commit any file.
