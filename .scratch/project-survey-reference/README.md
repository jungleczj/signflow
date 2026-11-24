# Continue Survey reference conversion — 2026-10-03

Status: IN_REVIEW. Owner: current UI implementation; visual acceptance: Product Owner.

## Evidence and contract

- OBSERVED: user provided `/Users/chenzhijiang/Downloads/stitch_ui_interface_replication (3)/code.html` and expressly requested this as the Continue Survey drilldown, converted to React without redesign. The accompanying `screen.png` is ASCII `<FIFE Image failed to fetch>`, not an image; HTML is the available source.
- OBSERVED: the HTML contains Edit Survey heading, project/address, PM checklist card, Photos total, three metrics, general photo dropzone and per-Sign two-column photo/action cards. Its buttons only print console messages; that script is not a persistence implementation.
- OUR DESIGN / required repository differences: retain shared SignFlow ApplicationShell/canonical branding and current authorized Project/Sign data rather than Vuely/Taco Bell/three sample records. Map Sign appearance uses the existing renderer. Convert reference spacing/type/color/card hierarchy into scoped CSS, not CDN runtime Tailwind or an iframe.
- Preserve the existing Survey asset upload and measured calibration path. General uploads require explicit assignment to a Sign before using the existing upload command; no invented project-level asset storage.
- PM-specific checklist, field notes, defer/unable flags and their independent commands are absent from the existing model. Do not fake completion or persist these as unrelated fields: keep their visible controls with honest unavailable state, and register this gap for a separately approved backend contract. Statistics must derive from actual photo/calibration data; unknown checklist/exception totals are not fabricated zeroes.
- Continue Survey opens the new page in the current Project route (`?stage=survey`), hides the overview header/stage navigation for this drilldown, and provides Back to Project. Existing photo measurement controls remain reachable from the Sign/photo; no replacement business pipeline.

## Parallel ownership

- Main: project-workspace.tsx integration, project-mockup-workspace.tsx adapter, task evidence and regression coordination.
- UI agent: new project-survey-reference.tsx and its CSS module only.
- Test agent: new project-survey-reference.spec.ts only.
- Independent map agent: finish the prior user-requested blue-box-sized inline label editor; no Survey file overlap.

## Verification gate

Failing Continue Survey navigation check → React/CSS conversion → local intercepted-API browser checks → five viewport screenshots, zero overflow/errors, keyboard/Reduced Motion → existing regression + type/lint/unit checks → Product Owner visual acceptance (IN_REVIEW until confirmed).

No dependency, cloud mutation, schema/migration, deploy or new phase start is authorized by this visual correction. Local fixtures are not proof of cloud persistence.

## Implementation and current-diff evidence

- Final browser integration command (repo root): `E2E_BASE_URL=http://127.0.0.1:3019 ./node_modules/.bin/playwright test tests/e2e/project-survey-reference.spec.ts tests/e2e/g4-survey-mockup.spec.ts tests/e2e/project-sign-appearance.spec.ts tests/e2e/project-pin-label.spec.ts --reporter=list`; exit 0, **32/32 passed in 18.4s** on 2026-10-03. Includes 6 new Survey checks, 8 existing asset-flow/responsive checks, 11 Sign appearance checks and 7 inline label checks. Gated real-cloud suite navigation was updated but the suite was not run.

- OBSERVED: Continue Survey now opens `ProjectSurveyReference` through the existing `?stage=survey` route. Layout is converted to React and scoped CSS, with actual Project display name/address and Sign appearance. Existing overview stays mounted but hidden so map drafts and pending updates survive returning.
- Existing commands: per-Sign upload/capture and general upload after explicit Sign selection call `uploadProjectAsset`; response is followed by the existing no-store asset read. Sign names/photo thumbnails open the unchanged measurement/site-conditions panel. Zero-Sign projects retain the existing Add Sign form. No new schema or storage model.
- PM Open/rename/field note/defer/unable controls remain visibly unavailable with explicit descriptions. Owner: Product Owner + domain implementation owner. Impact: their new backend behaviors are not claimed by this HTML conversion. Unlock: approved command/data contract; next verification: dedicated persistence and tenant-isolation tests. General photos remain Sign-owned, not a fabricated project-wide asset store.
- RED: the initial 3 browser checks failed at the absent Survey drilldown. Subsequent upload tests exposed a dialog close-event race when canceling and immediately reopening; the delayed event is now ignored if the dialog has already reopened. Reload checks await route commit before refreshing.
- Local functional checks cover correct Sign-ID multipart upload/idempotency header, saved photo re-read on refresh, opening existing measurement, cancellation without writes, and upload failure without incrementing counts. All API writes are intercepted fixtures.
- Visual evidence: `survey-{1440x900,1280x720,768x1024,390x844,360x800}.png`. Five-view browser checks assert no horizontal overflow, zero console/page errors and Reduced Motion; desktop/mobile images reviewed. Shared SignFlow shell is deliberately retained per repository contract, not replaced with the supplied Vuely sidebar.
- Correct web Vitest scope: `../../node_modules/.bin/vitest run --reporter=dot` from `apps/web`, exit 0: 77 files / 370 tests pass, 2 manual-cloud tests skipped. `tsc --noEmit -p apps/web/tsconfig.json`, scoped ESLint and `git diff --check` exit 0 (existing ESLint pages-directory configuration notice only).
