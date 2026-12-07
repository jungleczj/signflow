#!/usr/bin/env python3
"""Offline plan/SQL adapter. Never connects to DB or fetches a discovered URL.

1. --export-snapshot-sql private/query.sql produces the safe read-only export.
2. Trusted existing-member caller adds winnerReceipts using
   dynamic_source_registry.winner_receipt_export_sql(org_id, region_key).
3. --registry private/snapshot.json --discoveries private/discoveries.json
   --actor system:task150 --idempotency-key task150:registry:YYYYMMDD
   --output-sql private/registration.sql [--output-plan private/plan.json]
4. Root reviews exact target project/scope and applies/reads back the SQL through
   its existing authorized DB port. This CLI deliberately has no apply option.

Instead of --discoveries, --saved-pages private/pages.json derives candidates
from already archived HTML bytes. Input is a list or {"pages": [...]} with each
page containing sourceKey, sourceVersion, recordId and rawPath. The DB snapshot
must include searches.evidenceRecordId to bind the page to its exact lead/region.
No matching published links produces an explicit zero-count SQL no-op.

Discovery fields: entryUrl, channelKey (arbitrary new identifier), sourceKind
(CONTACT/IDENTITY/PUBLIC_SEARCH), providerPlatform, regionKey, optional leadId,
parentSourceKey, scope (REGION_CHANNEL or MERCHANT_EVIDENCE), discoveredBy
(SAVED_SOURCE/AI_SEARCH), discoveryRecordId, rawHash, accessMethod,
optional sampleRecordId/originalPublisherUrl/originalPublisherSourceKey.
For a precise observed robots denial: accessCheck={type:ROBOTS,allowed:false,
evidenceRecordId:<saved robots record>,rawHash:<matching SHA256>}.
All positive verification is derived from DB metadata and actual RPC receipts.
"""
import argparse
import json
import sys

from dynamic_source_registry import (
    plan_discoveries, read_saved_json, render_sql, snapshot_export_sql, write_private,
)
from saved_channel_discovery import discoveries_from_saved_pages


class PrivateArgumentParser(argparse.ArgumentParser):
    def error(self, message):
        # argparse's default error includes unknown user-supplied values/paths.
        raise ValueError('REGISTRY_ARGUMENTS_INVALID')


def main():
    parser = PrivateArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--export-snapshot-sql')
    parser.add_argument('--registry')
    inputs = parser.add_mutually_exclusive_group()
    inputs.add_argument('--discoveries')
    inputs.add_argument('--saved-pages')
    parser.add_argument('--actor')
    parser.add_argument('--idempotency-key')
    parser.add_argument('--output-sql')
    parser.add_argument('--output-plan')
    args = parser.parse_args()
    if args.export_snapshot_sql:
        write_private(args.export_snapshot_sql, snapshot_export_sql())
        print(json.dumps({'readOnlyExportQuery': True}))
        return 0
    if not all([args.registry, args.discoveries or args.saved_pages, args.actor, args.idempotency_key, args.output_sql]):
        parser.error('required input missing')
    registry = read_saved_json(args.registry)
    if args.saved_pages:
        pages = read_saved_json(args.saved_pages)
        if isinstance(pages, dict):
            pages = pages.get('pages')
        discoveries = discoveries_from_saved_pages(registry, pages)
    else:
        discoveries = read_saved_json(args.discoveries)
        if isinstance(discoveries, dict):
            discoveries = discoveries.get('discoveries')
    if args.saved_pages and not discoveries:
        plan = {'actor': args.actor, 'idempotencyKey': args.idempotency_key, 'sources': [], 'routes': []}
        sql = '-- No saved published channel discoveries; no database writes.\n'
    else:
        plan = plan_discoveries(registry, discoveries,
                               actor=args.actor, idempotency_key=args.idempotency_key)
        sql = render_sql(plan)
    write_private(args.output_sql, sql)
    if args.output_plan:
        write_private(args.output_plan, json.dumps(plan, indent=2, sort_keys=True) + '\n')
    print(json.dumps({'sourceVersions': len(plan['sources']), 'regionRoutes': len(plan['routes']),
                      'verifiedVersions': sum(source['status'] == 'VERIFIED' for source in plan['sources']),
                      'pausedVersions': sum(source['status'] == 'PAUSED' for source in plan['sources']),
                      'applied': False}))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (ValueError, KeyError, TypeError, OSError) as error:
        # Never echo inputs, raw URLs, values or exception paths into logs.
        code = str(error) if isinstance(error, ValueError) and str(error).isupper() else 'REGISTRY_INPUT_OR_OUTPUT_INVALID'
        print(json.dumps({'error': code}), file=sys.stderr)
        sys.exit(2)
