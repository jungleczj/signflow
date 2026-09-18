# Phase 2 G2 Cloud Evidence Return Template

Status: `AWAITING PRODUCT OWNER / TECH LEAD EXECUTION`

Use this after following `cloud-migration-runbook.md`. Replace placeholders with redacted facts only. Never paste database passwords, access/refresh tokens, cookies, contact data, raw business rows, or service-role keys.

## 1. Migration execution

- Executor role: Product Owner / Tech Lead
- Project ref confirmed: `cqgahycxekkmjgowwldo`
- UTC start:
- UTC end:
- CLI version:
- Dry-run exit code:
- Dry-run migration list: `20260918123807_project_dual_entry.sql` only / mismatch
- Forward-push exit code:
- Unexpected SQL or migration-history mismatch: `0` / describe
- Redacted output artifact path:

## 2. Read-only catalog verification

Paste only the aggregate result from `post-migration-verification.sql`:

```json
{
  "missingTables": [],
  "badRlsTables": [],
  "missingFunctions": [],
  "badGrants": [],
  "migrationPresent": true
}
```

## 3. Real behavior gate

Use only existing active members and a Product Owner-selected confirmed Opportunity.

```json
{
  "conversionAttempts": 20,
  "conversionProjectIds": 1,
  "activeOriginLinks": 1,
  "provenanceCoverage": 1,
  "changedHashSuccesses": 0,
  "linkProjectIdChanges": 0,
  "linkAuditCoverage": 1,
  "crossTenantReadSuccesses": 0,
  "crossTenantWriteSuccesses": 0,
  "unauthenticatedWriteSuccesses": 0
}
```

- Redacted behavior artifact path:
- Exact Project/Opportunity cleanup keys retained privately by executor: yes / no
- Cleanup used only an approved exact-key path: yes / not required / no

## 4. Performance gate

Measure 100 warm Project-create requests, excluding third-party map time.

```json
{
  "iterations": 100,
  "payloadBytes": null,
  "p50Ms": null,
  "p95Ms": null,
  "successRate": null,
  "traceCoverage": null,
  "failures": 0
}
```

Required: `p95Ms < 500`, `successRate = 1`, `traceCoverage = 1`, `failures = 0`.

- Redacted performance artifact path:

## 5. Approval

- Runtime result accepted by Product Owner: yes / no
- Approval time:
- Remaining P0/P1 issues: `0` / list issue IDs
- Product Owner instruction: `accept Phase 2` / `keep Phase 2 IN_REVIEW`

After return, the development agent must independently validate the aggregate evidence, update `g2-evidence.candidate.json`, rerun `g2-readiness.cjs`, and only then write the completed Phase 2 handoff. This template alone is not proof and must never be used to self-assert `GO`.
