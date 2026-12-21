# Independent primary-contact read review — 2026-12-10

OBSERVED / IN_REVIEW. Parent owns production packaging/release, the unique task ledger and commit. Initial scope was read-only; parent subsequently authorized only the archive mapper and its test for the reproduced P2 fix. No cloud, network, Auth, tenant, source, outreach or Git mutation occurred. Evidence uses only synthetic channel/person values.

## Standards review

Read AGENTS.md, CONTEXT.md, PRODUCT_SENSE, ARCHITECTURE, SECURITY, PLANS and the discovery source/contact archive contract, plus prior original-contact DTO/Fargo contract evidence. The four-file read-model diff separates PRIMARY_APPLICATION_RECORD from EXTERNAL_MULTISOURCE. Primary verification has score:null and rejects invented independent-source counts; source record/URL/hash/UTC/permission/field and original role must match its opportunity contact evidence. Anonymous primary contacts remain refused. Original role is not promoted to tenant/buyer, and purchasing/reachability remain UNKNOWN/UNCONFIRMED. The external evidence-family and public permission rules remain intact.

No unresolved standards blocker was found in this review scope. This is a code/data-contract review; no visible layout/style/component was changed or visually accepted here.

## Spec review and reproduced fix

OBSERVED P2: for businessName:null and identityStatus:UNKNOWN, archive mapping produced one valid original contractor contact, then readOpportunityContacts dropped it. The contact businessName was Business not identified while the opportunity businessName used its planned-use display fallback. The reader's existing parent-name consistency check correctly refused that mismatch.

The new regression at apps/web/src/lib/opportunities/discovery-archive-model.test.ts:211 failed before the fix, with the final contact undefined. Minimal correction in discovery-archive-model.ts:275/:604 passes the parent display name separately to the primary branch for its opportunity association. merchantName still retains the actual identified business or Business not identified; the lead identity remains UNKNOWN. The pre-existing external-contact merchant-name test remains unchanged and passes. The fallback therefore labels the opportunity without fabricating an operating business.

Reviewed Fargo v2 customer-facing NEWC records retain New building and UNSCORED with their original application date. They do not receive tenant-improvement intent points. Wrong source/record/class/permission/hash, incompatible/negated scope, shell/residential/office/warehouse/repair and date boundaries remain covered. Actual renovations retain tenant-improvement scoring. No remaining code release blocker was found after the fix.

## SQL review

OBSERVED static review of supabase/schemas/162_discovery_primary_application_contacts.sql: the private proof function requires exact primary extraction leadKey/applicationRecordId binding, original contact channel/value/role/field selector, permitted official source/recipe and raw-body SHA256. Source-owned extraction remains responsible for checking the exact original record/site before archive; the frontend intentionally does not reparse private raw bytes. Existing worker code verifies record/address needles before producing original contact commands.

The member RPC still checks auth.uid, active membership and active organization before reading; the exposed wrapper stays security invoker, privileged implementation stays private with fixed search_path and explicit execute grants. Original primary rows have null verification score and do not enter external score/rank selection. Both original rows and external winners pass the same organization suppression CTE, and only CLEAR rows are projected. The anonymous RPC is not changed by schema162. Raw payload is not exposed in the projected contact DTO. Schema162 and its deployed migration file are byte-identical in the current workspace. No SQL/cloud changes or actual database contract execution were performed by this reviewer.

## Current-diff checks

| Check | Process exit | Result / artifact |
| --- | --- | --- |
| Initial two model suites | 0 | 242 passed; .tests.log |
| New formal UNKNOWN-business regression before fix | 1 | Expected undefined final contact; .red.log |
| Both model suites after fix | 0 | 243 passed; .green.log |
| pnpm --dir apps/web test | 0 | 2719 passed / 4 existing cloud-gated skipped; .full-web-tests.log |
| Four-file prettier --check | 0 | .format.log |
| Four-file eslint --max-warnings=0 | 0 | .lint.log |
| pnpm --dir apps/web typecheck | 0 | .typecheck.log |
| Four-file git diff --check | 0 | No whitespace issues |
| Local schema/migration byte comparison | 0 | Equal |

Commands and final source hashes are recorded in the companion JSON. All artifact suffixes refer to this same primary-independent-review-20261210 prefix. The initial standalone probe is preserved as .probe.txt; its behavior now lives in the formal model test.

## Fargo actual contact visibility gate

OBSERVED via parent's actual database readback reported to this reviewer: the two archived Fargo original contact rows still have suppression_status=UNASSESSED. Schema162's existing contact_suppression gate maps any archive status other than CLEAR to UNASSESSED and withholds both rows. No SQL/status change was requested or made here. Therefore this frontend release can make the Fargo opportunity visible, while it does **not** establish that the two Fargo contacts are member-visible. Direct no-score archival and frontend contact publication are separate facts.

Owner: parent. The next contact-publication gate is an evidence-backed suppression assessment through the existing bounded authorized data workflow, plus organization suppression/API readback. Do not infer CLEAR from public source availability, alter already deployed SQL, or weaken organization suppression to make these contacts appear. Until that assessment is supported, both remain withheld.

## Remaining integration gate

Owner: parent. Refresh the release package from these final source hashes, rebuild and verify the actual deployed member/anonymous API → mapper → Contacts path and Fargo NEWC display. This review does not certify the production deployment or actual source-contact values. Four pre-existing gated tests remain skipped: manual-cloud-isolation-gate, live-source-pipeline, mockup-real-verification and mockup-review-recovery. Parent retains the overall phase/PO acceptance status and unique ledger ownership.
