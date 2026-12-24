"""Fill only proven gaps after run_primary_documents / run_primary_rows.

A manifest, its runner output and site are private. Return only safe counters
and route receipts. Default is offline. An explicit new capture directory
allows the existing scoped fixed reader, never writes DB or publishes. Only
the member-gated archive can return a contact-multisource-v2 winner.
"""
import json
from pathlib import Path
from urllib.parse import urldefrag

from dynamic_source_registry import select_region_sources, write_private
from primary_batch_plan import ORGANIZATION, PROJECT_REF, rawhash, utc, verify_original_site
from primary_external_research import (SOURCE_KEY, SURFACES, _street, _unit,
    plan_fixed_external_research, run_fixed_external_research)


def verification_sql(lead_ids):
    """Read aggregate archive quality before organization-specific suppression.

    Reuse the checked-in member RPC's evidence, ranking and tie rules verbatim.
    The caller supplies an exact batch of shared public research leads, not an
    organization. This diagnostic never emits contact details or winner IDs and
    cannot substitute for a member receipt, grant access or activate a source.
    """
    if (not isinstance(lead_ids,(list,tuple)) or not 1 <= len(lead_ids) <= 500
            or not all(type(i) is int and 0 < i < 2**63 for i in lead_ids)
            or len(set(lead_ids)) != len(lead_ids)):
        raise ValueError('EXTERNAL_VERIFICATION_LEAD_IDS')
    ids = ','.join(map(str, sorted(lead_ids)))
    schema = Path(__file__).resolve().parents[2]/'supabase/schemas/182_discovery_member_phone_references.sql'
    body = schema.read_text()
    start, end = 'candidate_evidence as materialized (', '), direct_candidates as ('
    if body.count(start) != 1 or body.count(end) != 1:
        raise ValueError('EXTERNAL_VERIFICATION_SCHEMA_DRIFT')
    rules = start + body.split(start)[1].split(end)[0] + ')'
    if ("where c.verification_method = 'EXTERNAL_MULTISOURCE'" not in rules
            or 'group by c.lead_id having count(*) = 1' not in rules
            or rules.count('v_now') != 1
            or any(';' in line.split('--')[0] for line in rules.splitlines())):
        raise ValueError('EXTERNAL_VERIFICATION_SCHEMA_DRIFT')
    return f"""begin read only;
set local role service_role;
set local statement_timeout='20s';
set local time zone 'UTC';
with selected_leads as materialized (
  select l.id from private.discovery_leads l where l.id in ({ids})
), {rules.replace('v_now','statement_timestamp()')},
ties as (
  select lead_id from top_candidates group by lead_id having count(*) > 1
), distribution as (
  select verification_score, count(*) as n from scored_candidates group by verification_score
)
select jsonb_build_object(
  'scope','SHARED_PUBLIC_RESEARCH_BEFORE_ORGANIZATION_SUPPRESSION',
  'ruleVersion','contact-multisource-v2',
  'requestedLeads',{len(lead_ids)},'matchedLeads',(select count(*) from selected_leads),
  'originalUnscored',(select count(*) from candidate_metrics where verification_method='PRIMARY_APPLICATION_RECORD'),
  'externalScored',(select count(*) from scored_candidates),
  'scoreCounts',(select coalesce(jsonb_object_agg(verification_score,n),'{{}}'::jsonb) from distribution),
  'eligibleExternal',(select count(*) from eligible_candidates),
  'tiedLeads',(select count(*) from ties),
  'uniqueBeforeSuppression',(select count(*) from winners),
  'unresolvedOrSuppressedWinners',(select count(*) from winners where suppression_status is distinct from 'CLEAR'),
  'memberAuthorizationChecked',false,'publicationAuthorized',false
) as verification;
commit;
"""


def site_from_scope(manifest, scope):
    """Join the same DB lead/parent. A mismatched or incomplete join yields no site."""
    try:
        if 'rows' in scope:
            if len(scope['rows']) != 1:
                return {}
            scope = scope['rows'][0]['scope']
        registry, b = manifest['registry'], manifest['binding']
        if (scope['projectRef'] != PROJECT_REF or manifest['projectRef'] != PROJECT_REF
                or registry['projectRef'] != PROJECT_REF or scope['organization'] != ORGANIZATION
                or manifest['organization'] != ORGANIZATION or scope['count'] != len(scope['leads'])):
            return {}
        row, = [r for r in scope['leads'] if r['lead']['id'] == b['leadId']]
        region, = [r for r in registry['regions'] if r['key'] == b['regionKey']]
        lead, parent, bound = row['lead'], row['parent'], b['parentRecord']
        proof = verify_original_site(registry, b)
        if (row['regionKey'] != b['regionKey'] or lead['region_id'] != region['id']
                or lead['lead_key'] != b['leadKey'] or lead['renovation_record_id'] != parent['id']
                or b['renovationRecordId'] != parent['id'] or bound['id'] != parent['id']
                or parent['source_record_id'] != bound['recordId'] or parent['source_id'] != bound['sourceId']
                or parent['raw_hash'] != bound['rawHash'] or not rawhash(bound['rawHash'])
                or parent['address'] != bound['address'] or parent['unit'] != bound['unit']
                or not proof and _street(parent['address']) != _street(b['addressNeedle'])
                or _street(lead['address']) != _street(b['addressNeedle'])
                or _unit(parent['unit']) != _unit(b.get('unitNeedle'))
                or _unit(lead['unit']) != _unit(b.get('unitNeedle'))
                or region.get('stateCode',lead['state_code']) != lead['state_code']):
            return {}
        # Business hints narrow the lookup. No applicant names or candidate
        # people are used to infer or search for a current operator.
        return dict(streetAddress=lead['address'], unit=lead['unit'], city=lead['city'],
                    state=lead['state_code'], longitude=lead['longitude'], latitude=lead['latitude'],
                    hints=[lead['business_name']] if lead.get('business_name') else [])
    except (KeyError, AttributeError, TypeError, ValueError):
        return {}


def _routes(registry, region, primary_source):
    # Require the route on the latest version itself. Old coverage cannot
    # automatically be applied to a newly narrowed source or a different lead.
    latest = {}
    for source in registry['sources']:
        key = source['key']
        if key not in latest or latest[key]['version'] < source['version']:
            latest[key] = source
    ids = {s['id'] for s in latest.values() if s['id'] != primary_source
           and not any((s.get('configuration') or {}).get(k) for k in
                       ('primaryContactRecipe','directOriginalFields','primarySurface'))}
    routes = [r for r in registry['routes'] if r['purpose'] == 'CONTACT' and r['sourceId'] in ids]
    sources = select_region_sources(dict(registry, routes=routes), region, include_candidates=True)
    return [dict(sourceId=s['id'], sourceVersion=s['version'], outcome='NOT_RUN',
                 reason='SOURCE_PERMISSION_REVIEW' if s['permission'] not in ('PUBLIC_READ','APPROVED')
                        else 'NO_FIXED_READER' if s['key'] != SOURCE_KEY else 'PRIMARY_REVIEW_REQUIRED')
            for s in sources]


def _confirmed_missing(source, b, result):
    surfaces = result['surfaces']
    if (result['surfaceStatus'] != 'COMPLETE_VISIBLE_SURFACES'
            or set(surfaces) != set(SURFACES) or surfaces['DETAIL'] != 'READ'
            or any(s not in ('READ','NO_VISIBLE_LINKS') for s in surfaces.values())
            or result.get('pendingAttachments')):
        return None
    attempts, commands = result['attempts'], result['archiveCommands']
    missing = result['missingFields']
    if (not attempts or attempts[0]['url'] != urldefrag(b['url'])[0]
            or any(a['outcome'] != 'READ' or a['status'] != 200 or not rawhash(a['rawHash'])
                   or not utc(a['observedAt']) for a in attempts)
            or result['organization'] != ORGANIZATION or result['actorKey'] != b['actorKey']
            or result.get('sourceId',source['id']) != source['id']
            or result['fingerprint'] != result['idempotencyKey'] or not rawhash(result['fingerprint'])
            or missing not in ([],['phone'],['email'],['phone','email'])
            or result['needsExternalLookup'] is not bool(missing)):
        return None
    if result['outcome'] == 'UNCHANGED_ARCHIVED':
        # The trusted runner suppresses duplicate archive commands, not work
        # left for a different reader. Never create a new receipt from this.
        if (result['archiveCommitted'] is True and commands == []
                and (result['originalContactCount'] == 0) == (len(missing) == 2)):
            return missing
        return None
    if (result['outcome'] != 'READY_TO_ARCHIVE' or result['archiveCommitted'] is not False
            or len(commands) != len(attempts)):
        return None
    channels = []
    for cmd, attempt in zip(commands, attempts):
        extraction = cmd['primaryExtraction']
        if (cmd['parentRecordId'] != b['parentRecord']['id'] or cmd['leadKey'] != b['leadKey']
                or cmd['sourceKey'] != source['key'] or cmd['sourceVersion'] != source['version']
                or cmd['url'] != attempt['url'] or cmd['rawHash'] != attempt['rawHash']
                or cmd['captureReceipt']['captureCommitted'] is not True
                or cmd['captureReceipt']['rawHash'] != cmd['rawHash']
                or extraction['applicationRecordId'] != b['parentRecord']['recordId']):
            return None
        for contact in extraction['contacts']:
            if contact['verificationMethod'] != 'PRIMARY_APPLICATION_RECORD':
                return None
            channels.append(contact['channel'])
    if (len(channels) == result['originalContactCount']
            and missing == [f for f in ('phone','email') if f.upper() not in channels]):
        return missing
    return None


def _candidates(result, missing):
    # Preserve raw projections separately. Do not introduce an external phone
    # candidate when only an email was missing (or vice versa).
    candidates = []
    for item in result['candidates']:
        channels = {f+'s':item['channels'][f+'s'] for f in missing if item['channels'].get(f+'s')}
        if channels:
            candidates.append(dict(item,channels=channels))
    return candidates


def review_external_backfill(manifest, primary_result, *, suppressed=None, site=None,
                             capture_directory=None, review=False, reader_factory=None):
    """Consume a trusted same-run original result. No automatic retry or AI."""
    summary = dict(outcome='NOT_RUN',missingFields=[],sources=[],readerCalls=0,
                   candidateCount=0,qualifiedContacts=0,aiFallbackAllowed=False,cloudWrites=0)

    def stop(reason):
        return dict(summary,reason=reason)

    if suppressed is not False:
        return stop('SUPPRESSED' if suppressed is True else 'SUPPRESSION_CHECK_REQUIRED')
    try:
        registry, b = manifest['registry'], manifest['binding']
        if (registry['projectRef'] != PROJECT_REF or manifest['projectRef'] != PROJECT_REF
                or manifest['organization'] != ORGANIZATION):
            return stop('REGISTRY_SCOPE_INVALID')
        source, = [s for s in registry['sources'] if s['id'] == b['sourceId']]
        if (source['version'] != b['sourceVersion'] or source['permission'] not in ('PUBLIC_READ','APPROVED')
                or source['status'] not in ('VERIFIED','ACTIVE')
                or any(s['key'] == source['key'] and s['version'] > source['version'] for s in registry['sources'])):
            return stop('PRIMARY_SOURCE_DRIFT')
        verify_original_site(registry,b)
        summary['sources'] = _routes(registry,b['regionKey'],source['id'])
        missing = _confirmed_missing(source,b,primary_result)
        if missing is None:
            return stop('PRIMARY_REVIEW_REQUIRED')
        summary['missingFields'] = list(missing)
        if not missing:
            return stop('PRIMARY_FIELDS_PRESENT')
        fixed = {s['id'] for s in registry['sources'] if s['key'] == SOURCE_KEY}
        target = next((s for s in summary['sources'] if s['sourceId'] in fixed),None)
        if not target:
            return stop('NO_APPLICABLE_FIXED_READER')
        site = manifest.get('site',{}) if site is None else site
        args = (registry,b,primary_result,site)
        plan = plan_fixed_external_research(*args,review=review,suppressed=False)
        if plan['outcome'] != 'FIXED_SOURCE_CANDIDATE_RESEARCH':
            target['reason'] = plan['reason']
            return stop(plan['reason'])
        prior = primary_result.get('fixedExternalResearch') or {}
        if prior.get('readerCalls',0):
            if (any(prior.get(k) != plan[k] for k in ('leadId','leadKey','parentRecordId','sourceId',
                    'sourceVersion','sourceConfigurationHash','primaryCoverageHash','site','unobtainedFields'))
                    or prior.get('searchOutcome') not in ('NOT_RUN','FOUND','NOT_FOUND','UNAVAILABLE','NOT_ALLOWED')):
                return stop('PRIOR_SCOPE_MISMATCH')
            result = prior
            reason = 'REUSED_SAME_ATTEMPT'
        elif capture_directory is None:
            target['reason'] = 'CAPTURE_DIRECTORY_REQUIRED'
            return stop(target['reason'])
        else:
            from run_primary_contacts import PrivateProjectionCapture
            directory = Path(capture_directory)
            if directory.exists() or directory.is_symlink():
                return stop('NEW_CAPTURE_DIRECTORY_REQUIRED')
            result = run_fixed_external_research(*args,capture=PrivateProjectionCapture(directory),
                review=review,suppressed=False,reader_factory=reader_factory)
            summary['readerCalls'] = result['readerCalls']
            reason = result['reason']
        candidates = _candidates(result,missing)
        if result is not prior and directory.is_dir():
            write_private(directory/'result.private.json',json.dumps(dict(result,candidates=candidates),sort_keys=True))
        target.update(outcome=result['searchOutcome'],reason=reason)
        return dict(summary,outcome=target['outcome'],reason=reason,
                    candidateCount=len({c['recordId'] for c in candidates}))
    except (AttributeError,KeyError,TypeError,ValueError):
        return stop('BACKFILL_BINDING_OR_RESULT_INVALID')
