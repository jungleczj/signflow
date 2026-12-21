# Pricing settings implementation evidence — 2026-11-22

This is verification evidence; task status is maintained only in `.scratch/mockup-editor/current-task-status-2026-11-01.md`.

The Product Owner accepted the standalone pricing UI and authorized formal implementation. The approved fields, category grouping, rates, material and labor accordions are now reachable at `/settings?tab=pricing`. This implementation remains a configurable local surface because no organization price-book API/storage exists; saving is disabled and explicitly explained. No production price-book, quoting engine, migration or cloud write was added.

## Evidence alignment

| Source                                                                                                                   | Repository requirement                                                                                                                    | Current-diff evidence                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OBSERVED: two supplied screenshots show Channel Letters 26/500/60, aluminum 50/6, acrylic 35/4, LED 4/10, hours .5/4/.25 | Approved standalone `.scratch/settings-pricing/index.html`; `docs/research/vuely-pricing-settings-reference.md` (older reference base 24) | `apps/web/app/settings/pricing-settings.tsx`; `pricing-1440x900.png`; defaults and layout retain the newer supplied 26                                                                                                        |
| OBSERVED: pricing sidebar groups Core, Sign Types, Library; expandable material/labor blocks                             | `docs/ui-evidence/vuely-video-frame-baseline.md` permits current MVP front-lit Channel Letters and defers other types                     | Same grouped navigation; other sign types and Custom Materials disabled; General/Labor editable; keyboard accordion assertions                                                                                                |
| OUR DESIGN: existing SignFlow shell and Settings URL contract                                                            | Preserve existing Settings routes and other visible UI                                                                                    | Reuse unchanged ApplicationShell. Retain all eight existing Settings tabs instead of replacing them with screenshot's four. Only pricing tab receives the new surface. Existing organization roster browser regression passes |
| OUR DESIGN: local configuration pending storage connection                                                               | No fake save, no unauthorized persistence, integer cents for future persisted money                                                       | Save stays disabled; no API write request during browser tests; explicit unconnected price-book message; input strings validated to cents precision only, no monetary calculation or persistence                              |
| OUR DESIGN: responsive category disclosure / mobile single-column fields                                                 | Five viewports, zero overflow/errors, fixed desktop/tablet sidebar and mobile bottom nav, focus/Reduced Motion                            | 5/5 browser tests, all screenshots; keyboard input order, visible focus, category switching, accordion Enter, negative-value rejection, no writes                                                                             |

## Commands and outcomes

All commands ran against the current files on 2026-11-22 (Asia/Shanghai).

- `pnpm --dir apps/web exec vitest run app/settings/pricing-settings.test.tsx --reporter=verbose` — exit 0, 3/3. Initial RED run failed all three expected missing UI/validation/server-value assertions; subsequent implementation turned them green.
- `E2E_BASE_URL=http://127.0.0.1:3046 pnpm exec playwright test tests/e2e/settings-pricing.spec.ts tests/e2e/settings-surveyor-roster.spec.ts --workers=1` — exit 0, 6/6 in 4.6s. Initial pricing route RED failed because `Pricing settings` heading did not exist. Final run includes all five pricing viewports and unchanged organization Surveyor add/disable/restore flow with fixture APIs only.
- `pnpm lint` — exit 0, six tasks successful (four cached), Web and vertical-signage lint freshly executed.
- `pnpm typecheck` — exit 0, six tasks successful (four cached), Web and vertical-signage typechecks freshly executed.
- `pnpm exec prettier --check apps/web/app/settings/pricing-settings.tsx apps/web/app/settings/pricing-settings.module.css apps/web/app/settings/pricing-settings.test.tsx tests/e2e/settings-pricing.spec.ts` — exit 0.
- `git diff --check -- apps/web/app/settings tests/e2e/settings-pricing.spec.ts` — exit 0.
- `git diff --exit-code -- apps/web/tsconfig.json` — exit 0; only this local Next process's auto-added type include was removed, retaining the original file.

Browser screenshots: `pricing-1440x900.png`, `pricing-1280x720.png`, `pricing-768x1024.png`, `pricing-390x844.png`, `pricing-360x800.png` in this directory. Desktop and mobile were visually inspected after the run. All five assert horizontal overflow 0, console/page errors 0, API write requests 0, fixed navigation after page scroll, Reduced Motion and focus evidence.

Environment note: the first attempt to launch this browser run timed out in automatic permission review; its single allowed retry ran successfully. The local Next server and Chromium needed elevated execution due to macOS sandbox limits. This was not a product failure and no business-side effect was permitted.

## Remaining items

- Organization price-book storage and versioned save: owner Product Owner / backend owner. Impact: edits are temporary; saving deliberately unavailable. Release condition: reviewed data/version/auth contract and separately authorized persistence. Next verification: real authorized save, refresh readback and historical-quote immutability after storage is connected.
- Final integrated UI acceptance: owner Product Owner. Intentional difference to review is existing eight Settings tabs and shared app shell instead of the standalone screenshot's four. Next verification: inspect the implementation URL/screenshots before closing the UI task.
