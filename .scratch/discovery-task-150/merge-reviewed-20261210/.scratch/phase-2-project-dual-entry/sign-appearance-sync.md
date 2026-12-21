# Sign appearance synchronization — 2026-10-02

Status: IN_REVIEW. Owner: current UI task; Product Owner visual acceptance pending. Updated 2026-10-03.

## 2026-10-03 follow-up: edit inside the marker

- OBSERVED: user screenshot `codex-clipboard-f0db4604-b5cd-43ce-8e0d-8d7c15bbfc96.png` rejects the independent right-hand pin-label textbox (red box) and requires editing directly within the leading marker (blue box).
- Contract (latest user clarification): double-click/F2 replaces the leading marker with a centered 44×44 input occupying the blue left cell; no additional wide right-hand field. On confirmation/cancel restore the original icon; retain general name/style editing, validation, Enter save/collapse, Escape cancel, and shared New/Edit metadata persistence.
- Verification: `project-pin-label.spec.ts` 7/7 passed (exit 0), including all four shapes at five viewports, blank label rejection, white-label contrast, F2/Escape and New Project command payload. Screenshots: `visuals/inline-pin-label-{1440x900,1280x720,768x1024,390x844,360x800}.png`; desktop/mobile reviewed. No database or placement changes. Status IN_REVIEW pending Product Owner visual acceptance.

- OBSERVED: the two supplied screenshots show hard-coded red circular labels in the Mockups overview and Sign Mockups stage menu, inconsistent with user-selected map markers.
- OUR DESIGN / user-requested contract: all three surfaces consume the same Sign identity, color, shape, border and pin label. Updates appear immediately; persisted appearance is restored on reload. Four shapes have comparable visual size and centered labels; do not alter map coordinates or save commands.
- Evidence baseline: `docs/ui-evidence/phase-2-project-dual-entry-workspace.md`, video #4 1:17–2:52, and user screenshots `codex-clipboard-063ea256-ee00-40ba-99d1-237fe8b1f3cd.png` / `codex-clipboard-996faa76-0411-40b4-813f-b465364bbefd.png`.
- Critical path: failing browser check → shared renderer + shared presentation updates → four-shape/refresh checks → five viewport screenshots → review.
- Main write ownership: Project overview/workspace, shared icon re-export, icon CSS, separate `project-sign-appearance.spec.ts`. Parallel map agent owns per-Sign save-status retry logic and its existing G2 regression tests; no cloud writes or schema changes.
- Verification: local routed API tests only; production behavior is not inferred from fixtures.

## Placement repair closure

OBSERVED: Product Owner executed the repair bundle and returned `SIGN_PLACEMENT_REPAIR_APPLIED`, legacy conflict false and runtime fix true, then confirmed “当前功能已正常”. A subsequent direct read-only catalog check against the approved project also returned legacy=false, runtime_fix=true, all presence/constraint/grant checks true (CLI exit 0). No cloud mutation was performed by the agent. This closes the reported stale runtime / 503 fault, not the broader G2 gates or unmeasured cross-login/pin-ID assertions.

## Additional user-approved contract (2026-10-02/03)

1. OBSERVED / supplied screenshots: status chip and overflow action move together to the right card edge; no new colors or typography.
2. OUR DESIGN / explicit user requirement: the active Sign count follows the current map editor collection on add/remove, without waiting for a page reload. Unplaced drafts stay visible across an unrelated save/refresh, are identified as not saved, and cannot start a mockup until persisted.
3. OBSERVED / supplied Survey screenshots: incomplete menu = Continue Survey / Review Draft / Edit Survey Checklist; complete menu = View Survey Results / Edit Survey / Edit Survey Checklist. Primary overview CTA follows the same completion state.
4. OBSERVED / supplied stage screenshot: Details-only subtitles = Ready for survey / Complete survey first / Needs mockup. OUR DESIGN: completion remains derived from persisted Survey artifacts/events, not a fabricated display status.
5. OUR DESIGN / explicit user requirement: current Client Name is the shared visible title in header, breadcrumb and Projects list/search/sort. The separately stored Project name is not silently rewritten; it remains a fallback when no Client Name exists.
6. OBSERVED / user report: waterdrop text was smaller. Shared renderer now uses equal label font size per surface and comparable four-shape extents, preserving the supplied waterdrop contour.
7. OUR DESIGN / explicit user requirement: double-click leading S1/S2 labels or use F2 to edit a 1–3-character pin label; Enter confirms through existing Sign metadata commands; Escape cancels. Both New and Edit share the component. The saved label is reused in map, palette, Mockups list and workflow menu.
8. OUR DESIGN: retain latest metadata intent across an old Workspace response until all five metadata fields match; keep the Details panel mounted but hidden in other workflow views so pending commands and unsaved drafts survive stage navigation. Shared presentation remains current across every stage, and mockup actions still exclude unpersisted drafts. Sign identity and placement commands are unchanged. Agent review identified and tests reproduced stale metadata/draft loss before the fix.
9. Process: user explicitly requested the safe parallel-development rule in AGENTS.md. File ownership split across title/read model, shared label editor, pure metadata helpers and main integration; no cloud writes, new dependencies or new migration.

## Current diff verification

- RED: header right edge differed by 728.7px; adding a draft left the count at 4; incomplete Survey menu had completed labels; waterdrop used a second smaller font size; prerequisite unit checks failed; draft disappeared after another Sign save. These were reproduced before targeted corrections.
- GREEN: app Vitest (`../../node_modules/.bin/vitest run --reporter=dot`, cwd `apps/web`) exit 0, 77 files / 370 tests passed, 2 cloud-only tests skipped. Web `tsc --noEmit` and scoped Project ESLint exit 0; ESLint retains an existing root pages-directory configuration notice.
- Browser final integration (2026-10-03): 26/26 passed in 37.2s, exit 0. Includes appearance/layout/status/stage-switch 11, Client Name edit/reload/list 2, pin-label editing/validation/create payload 4, and map movement/retry/create-vs-update/delete 9. Requests are intercepted local fixtures; this is not a cloud-write result.
- Label collapse RED → GREEN: Enter could scroll the map into view or trigger a layout-induced mouse re-entry that reopened the palette. Confirm now focuses without scrolling and suppresses re-entry until the pointer truly leaves. The browser test requires the input to disappear and actual palette width to remain 38px both while hovered and after leaving; no transient internal flag substitutes for the visible check. A separate map assertion now compares numeric saved coordinates to six decimal places instead of CSSOM's rounded percentage string.
- Post-integration review reproduced a P2: changing color then switching stages during a pending PATCH returned the menu icon to its old green color and could discard the unplaced draft. The new stage-switch regression now passes, verifying current appearance/count throughout navigation, hidden map controls, and restored drafts after returning. Unchanged name-field blur no longer writes; identical concurrent metadata commits share the pending promise, which is cleared on success/failure rather than permanently cached. The same regression requires exactly one PATCH. Placement commands are unchanged.
- Evidence: `visuals/sign-appearance-{1440x900,1280x720,768x1024,390x844,360x800}.png`, `visuals/sign-appearance-stage-menu.png`, `visuals/project-header-{draft,complete}.png`, `visuals/survey-{menu,card}-{draft,complete}.png`. Browser assertions cover five-view overflow=0, console/page errors=0, keyboard menu focus, Reduced Motion and centered/equal-size labels.
- Earlier root-wide `vitest run` was an invalid runner scope: it picked up Node and Playwright suites without their configs (62 suite errors). It is not substituted for the correct app suite above. Initial sandbox browser launch failed permission checks; approved local browser runs supplied the real results.
- Scope boundary: browser write requests are intercepted test fixtures, never proof of new production mutations. Owner: Product Owner; remaining visual acceptance impact: new UI remains IN_REVIEW; next action: review the updated real page and these screenshots. Broader G2 cloud/pin-ID/cross-login quantitative gates remain in their existing ledger.

### Final commands

```sh
# cwd: repository root; all commands below exited 0 on 2026-10-03
E2E_BASE_URL=http://127.0.0.1:3019 ./node_modules/.bin/playwright test tests/e2e/project-sign-appearance.spec.ts tests/e2e/project-pin-label.spec.ts tests/e2e/g2-project-workflows.spec.ts tests/e2e/project-detail-replication.spec.ts --grep 'Project header|Project Details alone|Map markers|Active Sign|Survey .*menu|Sign appearance|Four Sign|stale workspace|pin label|label editor|New Project.*label|editing Client Name updates|Projects list displays the current Client Name|G2-01B|G2-01C|G2-01D' --workers=1
./node_modules/.bin/tsc --noEmit -p apps/web/tsconfig.json
./node_modules/.bin/eslint apps/web/app/projects apps/web/src/lib/projects --max-warnings=0
git diff --check
```

Parallel read-only review also confirmed shared Sign identity/rendering, metadata intent reconciliation and draft mockup gating; no new P1 found. The fixed placement command/database path was not replaced by this UI increment. No new dependency, migration, commit or cloud mutation was performed.
