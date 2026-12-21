# Production-baseline release source v2 — 2026-12-10

OBSERVED / isolated source validation for the existing task-150 continuation. Phase remains IN_REVIEW. Root owns the unique task ledger, deployment, cloud operations and Git. No deployment, `.vercel` link, environment copy, install, push, staging, commit, database/Auth/tenant read or write was performed by this package. The earlier HEAD-based v1 is retained as superseded evidence.

## Baseline and manifest

Release directory: `.scratch/discovery-task-150/primary-release-v2-20261210/`.

The source is `git archive f0d6353a230b0706f7e287bef0e2ee8a1fa3ee26`, then the exact four reviewed workspace files below. Root selected this production baseline using [the commit/deployment binding](../onboarding-auth-repair-20261207/git-result.json) and its current CLI readback of production `dpl_Fk4Ye8WHrcgwDLWV6hDjDHgZn2Sv`. This package independently checked the commit archive; it did not repeat a remote Vercel inspection.

Archive SHA256: `fe67620aaa293caac9a1eb4039cf96e1aaa6098458acc54c5a3c5491ea9a99e2`. All 2,603 archived entries initially matched their production-base Git blob IDs. The nine billing/landing-route changes between this production commit and HEAD668adaf are excluded. No dirty shell, style, Settings, Artwork, locale or other unrelated workspace changes were copied.

[Full manifest](./primary-release-package-v2-20261210.manifest.json), [original baseline manifest](./primary-release-package-v2-20261210.base-manifest.json), [exact overlay patch](./primary-release-package-v2-20261210.overlay.patch).

| Overlay under `apps/web/src/lib/opportunities/` | SHA256 |
| --- | --- |
| `contact-read-model.test.ts` | `821b1e88dc1ce220de061ec8c58a4727b2bc89fed939c13efe13a120eec0fb17` |
| `contact-read-model.ts` | `0d84a8fb65ed6a6f2f4d71df3b86e28af2d868a8927405bcf86ba27ceb98b120` |
| `discovery-archive-model.test.ts` | `092574e3966108d00d890b103fb27fd53ff6f9573a05b1ead040d0e80ac405cf` |
| `discovery-archive-model.ts` | `faa9546333abd13644a6e8a6af22c47bb6f2442bce31b14f672a85fbf94d9692` |

The final mapper/test hashes match the stable values supplied by root after independent review. They include the original-record contact read method, missing-business-name propagation fix and reviewed Fargo NEWC handling. Exactly four tracked entries differ from the production baseline. The final [integrity readback](./primary-release-package-v2-20261210.integrity.json) at `2026-12-10T00:57:29.555635+00:00` found no file-hash mismatches, all workspace overlays still matching and only the two local dependency symlinks as extra source paths. Root may take ownership of this source after that readback for the production build.

## Targeted tests

OBSERVED: 243 passed across the two specified test files, exit 0. [Command record](./primary-release-package-v2-20261210.targeted.json), [full log](./primary-release-package-v2-20261210.targeted.log).

## Full Web tests

OBSERVED: 2,718 passed / 4 skipped; 282 test files passed / 4 skipped, exit 0. [Command record](./primary-release-package-v2-20261210.fullweb.json), [full log](./primary-release-package-v2-20261210.fullweb.log). These counts are for this exact production-base package, not the dirty workspace. All inherited `RUN_*` flags were removed from the check process so the existing explicit real-cloud/job gates remain disabled; no test or rule was weakened. Vitest used an external validation config with cache disabled and a cache directory confined to the release source.

## Typecheck

OBSERVED: Web `tsc --noEmit`, exit 0. [Command record](./primary-release-package-v2-20261210.typecheck.json), [log](./primary-release-package-v2-20261210.typecheck.log).

## Lint, format and diff

- OBSERVED: Four-file ESLint `--max-warnings=0`, exit 0; installed pnpm plugins resolved via `NODE_PATH=<workspace>/node_modules/.pnpm/node_modules`. [Command record](./primary-release-package-v2-20261210.lint.json), [log](./primary-release-package-v2-20261210.lint.log).
- OBSERVED: Four-file Prettier `--check`, exit 0. [Command record](./primary-release-package-v2-20261210.format.json), [log](./primary-release-package-v2-20261210.format.log).
- OBSERVED: `git diff --check f0d6353... -- <exact four paths>`, exit 0; command and output in the integrity readback.
- Replayer for these checks: [run-check.py](./primary-release-package-v2-20261210.run-check.py), accepting `targeted`, `fullweb`, `typecheck`, `lint` or `format`. It reads existing installed dependencies and never records inherited secret values.

## Vercel target and upload boundary

Historical [Vercel evidence](../vercel-install-20261207/security-preview-status.json) identifies `signflow2/signflow`, project ID `prj_0oc4QarfoABD7I9OS5XbBjtl0GtG`. Root additionally supplied a current verified CLI result: account ID `team_pLS3nnqrS8qgheo92Tfy3GsF`, root `apps/web`. Prior production domain evidence is in [the existing release contract](../vercel-install-20261207/contract.md): `signflow.cn`, `www.signflow.cn`, canonical `signflow-gilt.vercel.app`. Those historical domains were not freshly probed by this package.

The old preview directories referenced by the 2026-12-07 manifests no longer contain `.vercel/project.json`; no credentials or link metadata were copied. The v2 source contains local-only `node_modules` and `apps/web/node_modules` symlinks. Root must exclude them from source upload and review upload exclusions for the full tracked `.scratch/` archive. All other tracked production-base files remain intact. Production environment retrieval/build and upload-manifest review belong to root.

## Contract and remaining acceptance

OUR DESIGN: Original application contacts preserve source role and exact proof without confidence scoring; reachability and procurement authority remain UNKNOWN. External supplementation retains its separate multisource publication gate. Discovery is OUR DESIGN and continues using the existing Vuely-first components; no visible shell, component or style was changed here. Repository requirements are the existing AGENTS rules, latest task-150 ledger entry, original-contact audit and discovery-contacts UI/rollout evidence. Local checks demonstrate read-model behavior, not live membership/RLS or browser contact visibility.

Root's current production observation is that the two Fargo contacts have suppression `UNASSESSED` and are withheld by the RPC. This package does not change that database state and does not claim those contacts are displayed. Owner root: build with the approved production environment, deploy the reviewed source, and verify the newly included Fargo opportunity plus the original-contact DTO via authorized API/browser reads. Production visibility and Product Owner acceptance remain unverified here; the phase remains IN_REVIEW.
