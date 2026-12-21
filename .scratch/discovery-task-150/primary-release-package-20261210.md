# Isolated primary-contact release source — 2026-12-10

**Root review update — do not deploy this v1 package.** Root identified that a missing business name / planned-use fallback can cause original-application contacts to be rejected by the downstream `readOpportunityContacts` business-name gate. A separate review agent owns the read-model fix. Root also requires the next bundle to use the actual production SHA rather than HEAD, because HEAD includes billing changes not yet present in production. This report and all hashes/tests below remain evidence of the original v1 snapshot only. A new directory will preserve this evidence when root supplies the production baseline and confirms stable replacement files. No `.vercel` directory was created.

OBSERVED / release preparation evidence for the existing task-150 continuation. The phase remains IN_REVIEW. This is an evidence report, not a second task ledger. Root owns the main ledger, cloud operations, deployment and Git commit. This package performed no deployment, push, staging, commit, database/Auth/tenant access or credential copy.

## Source manifest

- Release directory: `.scratch/discovery-task-150/primary-release-20261210/`.
- Base: `git archive 668adaf79c4af4b4d11fa660f9ebe5b08ab2e48b`, preserving the committed billing implementation and every other HEAD entry.
- Archive SHA256: `1a0d1e0196937a4a960863c895714e311ffe49b86a7fc498ba58ab8ff75dd31a`.
- All 2,608 tracked entries were first compared against their HEAD Git blob IDs, then the exact four workspace files below were copied. Exactly those four differ from HEAD. Their effective Git blob IDs and all source-file SHA256 values are recorded in [the manifest](./primary-release-package-20261210.manifest.json).
- Final [integrity readback](./primary-release-package-20261210.integrity.json), at `2026-12-10T00:51:57.727595+00:00`, reports no manifest mismatches and all four overlays still matching the workspace. Current HEAD remained the base commit at this readback.
- Exact source diff: [overlay patch](./primary-release-package-20261210.overlay.patch).

| Overlay under `apps/web/src/lib/opportunities/` | SHA256 |
| --- | --- |
| `contact-read-model.test.ts` | `821b1e88dc1ce220de061ec8c58a4727b2bc89fed939c13efe13a120eec0fb17` |
| `contact-read-model.ts` | `0d84a8fb65ed6a6f2f4d71df3b86e28af2d868a8927405bcf86ba27ceb98b120` |
| `discovery-archive-model.test.ts` | `f8c6b24eac0266cffad380fde9e859711090f8477dbc7389ba78b8077f2d5444` |
| `discovery-archive-model.ts` | `6561c854735c10adacd23676feeda08d66504a954583ef169bc3d5cc63236055` |

The four-file overlay includes both the original-application contact read method and the already reviewed Fargo NEWC qualification/read-model behavior. It does not include any dirty shell, styles, Settings, Artwork, locale or unrelated user changes. No new visible component or layout was authored here.

## Targeted tests

OBSERVED: `242 passed / 2 files`, exit 0. Command and working directory are saved in [tests.json](./primary-release-package-20261210.tests.json); full output is in [tests.log](./primary-release-package-20261210.tests.log). The run used the isolated `apps/web` source with `--configLoader runner`, a local validation cache path and test cache disabled. Tests cover the exact original proof/unscored method, suppression, anonymous-public contact rejection, external-source validation and Fargo building handling.

## Typecheck

OBSERVED: Web `tsc --noEmit`, exit 0. [Command record](./primary-release-package-20261210.typecheck.json), [log](./primary-release-package-20261210.typecheck.log).

## Lint, format and diff

- OBSERVED: Four-file ESLint with `--max-warnings=0`, exit 0, using only `NODE_PATH=<workspace>/node_modules/.pnpm/node_modules` to resolve installed pnpm plugin dependencies. [Command record](./primary-release-package-20261210.lint-node-path.json), [log](./primary-release-package-20261210.lint-node-path.log). ESLint prints its existing monorepo Pages-directory advisory; it reports no lint error.
- The first isolated ESLint attempt, without that resolution path, exited 2 for missing `@next/eslint-plugin-next`. It is preserved in [the initial record](./primary-release-package-20261210.lint.json) and [log](./primary-release-package-20261210.lint.log). No dependency was installed and no rule was weakened.
- OBSERVED: Four-file Prettier check, exit 0. [Command record](./primary-release-package-20261210.format.json), [log](./primary-release-package-20261210.format.log).
- OBSERVED: `git diff --check -- <exact four paths>`, exit 0. Command and output are included in the integrity readback.

## Existing Vercel target evidence

OBSERVED from [security-preview-status.json](../vercel-install-20261207/security-preview-status.json): existing project `signflow2/signflow`, project ID `prj_0oc4QarfoABD7I9OS5XbBjtl0GtG`. The [prior release contract](../vercel-install-20261207/contract.md) records root directory `apps/web`, Next.js, frozen pnpm install, web-only build and default Next output. Its production readback records `dpl_3hXsc3EvVvgtnmjwf3Q1rAEAK7ru`, canonical `signflow-gilt.vercel.app`, and aliases `signflow.cn` / `www.signflow.cn`. These are historical evidence, not a fresh remote inspection or a deployment of this package.

Both old release paths were read from the existing [preview manifest](../vercel-install-20261207/preview-manifest.json) and [security preview manifest](../vercel-install-20261207/security-preview-manifest.json). Their `.vercel/project.json` files no longer exist. No org ID was invented or copied from elsewhere, no project was linked, no credentials/environment files were copied, and no Vercel network mutation was performed. Root must recover current link metadata from the explicitly verified project before a deployment.

## Integration boundary and remaining verification

OUR DESIGN: Original application contacts retain original role, exact record proof, no confidence score and UNKNOWN reachability/procurement state; external supplementation retains its independent multisource publication gate. Opportunity Discovery remains OUR DESIGN, reusing the existing Vuely-first shell; this package changes no visible shell/component/style evidence. The relevant repository requirements are AGENTS, the latest task-150 ledger entry, the original-contact audit, and the existing discovery-contacts rollout/UI evidence. Local source tests are evidence of this read-model behavior, not proof of production membership/RLS or browser display.

Only two untracked local helper paths exist inside the release source: `node_modules` and `apps/web/node_modules`, both symlinked to already installed workspace dependencies. They must not be uploaded as source. The full archive intentionally preserves 1,095 tracked `.scratch/` entries; upload inclusion/exclusion still requires root's deployment review. The archive contains only `apps/web/.env.example` among dotenv filenames, no `.vercel/` entries and no `private/` entries. Do not copy workspace dotenv values into this source directory.

Owner root: production build, upload-manifest review, current Vercel project/link verification, deployment and actual authorized member API/browser readback remain outside this package. Their absence means the newly archived contacts are not yet proven visible on the production frontend. No paid model, cloud migration or external outreach was executed here.
