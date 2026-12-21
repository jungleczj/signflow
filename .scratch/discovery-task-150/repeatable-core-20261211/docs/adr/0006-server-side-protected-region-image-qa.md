# ADR-0006: Server-side protected-region image QA

Status: Accepted  
Date: 2026-09-23

## Context

FLUX Fill can return a visually plausible cleanup while changing doors, windows, brick lines, measurement references, or other pixels outside the user-authored remove mask. An environment approval flag cannot prove that a particular result preserved those protected pixels. The cleanup job must decode both source and result images and reject structural drift before saving a successful `CleanupVersion`.

## Decision

Use `sharp` `0.34.5` in the server-only cleanup worker to decode source, result and mask into fixed RGBA pixels. Compare only pixels outside the white remove mask. Reject when the protected-region mean absolute RGB difference or changed-pixel ratio exceeds the reviewed thresholds. Image dimensions must match exactly. Keep this deterministic QA after provider completion and before a result can transition from `QA_PENDING` to `SUCCEEDED`.

`sharp` is already present in the locked dependency graph through Next.js; SignFlow records it as a direct runtime dependency because application code now imports it. License: Apache-2.0. It sends no data and adds no external service or per-request fee.

## Alternatives

- Trust the provider response or a configuration flag: rejected because it produces false success.
- Compare compressed PNG bytes: rejected because lossless files can differ structurally while representing identical pixels, and metadata can differ without pixel drift.
- Run QA in the browser: rejected because it is bypassable and cannot authorize a server-side success transition.
- Add a second vision model: rejected because it is non-deterministic, adds cost, and does not replace pixel protection.

## Consequences

- Cleanup consumes bounded CPU and memory to decode at most the existing 12 MB upload limit.
- Provider output with dimension mismatch or protected-region drift is rejected and cannot feed a concept.
- Exact thresholds remain deterministic configuration in code and fixed evaluation evidence, not a prompt or model output.

## Security and cost impact

All decoding occurs in the server process from private bytes; no additional vendor receives user data. Malformed images fail closed. There is no API cost; runtime CPU/memory increases only for cleanup jobs.

## Rollback / superseding condition

Remove or replace `sharp` only after another server-side decoder passes the same golden protected-region suite and malformed-input limits. Never roll back to provider-trust-only success.

## 2026-10-11 amendment — Cleanup sessions

OUR DESIGN: the approved Cleanup session contract supersedes the original tolerance decision above. The worker composites only authorized binary remove pixels (keep always wins) onto the frozen source, saves lossless PNG and requires **zero RGBA differences** outside the cumulative authorized region. Alpha and transparent RGB are protected too; dimensions remain identical. Refine additionally verifies its inherited source against the first Cleanup baseline before any paid submission. This guarantees exterior pixel preservation, not factual recovery or aesthetically correct fill inside the mask. A fixed model evaluation and human visual acceptance remain separate gates; no provider was called during this implementation.
