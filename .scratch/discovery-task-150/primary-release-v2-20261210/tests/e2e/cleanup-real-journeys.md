# Real Cleanup Playwright journey

This test performs real Cleanup requests and saves real image versions. It runs only when `RUN_CLEANUP_E2E=I_AM_THE_PRODUCT_OWNER`. It uses the signed-in user's existing organization and requires two readable Survey photos under the **same Sign**. Photo A should contain the sign to remove; Photo B is used to verify that switching A → B → A still shows A's saved result.

Run it against the local app on port 3000 in a headed Playwright browser, and sign in there when prompted:

```sh
E2E_BASE_URL=http://localhost:3000 \
RUN_CLEANUP_E2E=I_AM_THE_PRODUCT_OWNER \
CLEANUP_E2E_PROJECT_ID=11 \
CLEANUP_E2E_SIGN_ID=SIGN_ID \
CLEANUP_E2E_PHOTO_A_ID=PHOTO_WITH_SIGN_ID \
CLEANUP_E2E_PHOTO_B_ID=SECOND_PHOTO_OF_SAME_SIGN \
pnpm exec playwright test tests/e2e/cleanup-real-journeys.spec.ts --headed --workers=1
```

Playwright launches a separate browser context; it cannot automatically inherit the login from an already open Chrome tab. If a legitimate Playwright storage-state file already exists, pass its local absolute path as `CLEANUP_E2E_STORAGE_STATE`. Do not commit or share that file, cookies, passwords, or verification codes.

Before running a paid journey, apply the reviewed Cleanup migration chain `75`–`79` using `.scratch/cleanup-sign-removal/owner-direct-image-model-rollout-2026-10-26.md`, then run its read-only postcheck. The test also confirms that Photo A has no `QUEUED` or `RUNNING` Cleanup job and reports any blocking job before clicking Cleanup. Do not use this test to recover an ambiguous paid request.

The test checks a newly completed Cleanup version (`GENERATE` for an untouched photo, `REFINE` for an already cleaned photo), loaded original and result images, persistence after A → B → A and reload, then consecutive `REPAIR_TEXTURE` and `REPAIR_SEAM` versions. Each correction must use the preceding result, while the comparison's before image stays the original. After the second correction it repeats A → B → A and reload to prove the latest version is durable. This can make three paid model edits and three saved versions.

Every saved result is downloaded and measured. Legacy masked versions use their persisted polygon. Direct full-frame versions infer the dominant localized edit from original/result pixel differences, reject no-op or global rewrites, and measure seam jump, tone step and texture continuity along the actual edit boundary. Metrics are attached as JSON and screenshots are written to Playwright's output directory. The automated metric rejects visible layering at the repair edge; inspect the screenshots as the final evidence that the sign and residual shadow are gone.
