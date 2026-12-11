"""Deterministic incremental planning. No AI, network, or delivery side effects.

Checkpoints belong to a source/version/region/stream. A completed durable batch
receipt is required before moving a watermark. Notification watermarks are not
accepted here; task151 consumes archive changes separately.
"""
from dataclasses import dataclass
from datetime import datetime,timedelta,timezone
from hashlib import sha256
import json

def instant(value):
    parsed=datetime.fromisoformat(value.replace('Z','+00:00'))
    if parsed.tzinfo is None:raise ValueError('CHECKPOINT_TIMEZONE_REQUIRED')
    return parsed.astimezone(timezone.utc)

@dataclass(frozen=True)
class Scope:
    source_key:str
    source_version:int
    region_key:str
    stream:str

    def key(self):
        if self.source_version<1 or self.stream not in ('APPLICATIONS','SIGNS','CONTACTS') or not self.source_key or not self.region_key:
            raise ValueError('CHECKPOINT_SCOPE_INVALID')
        return sha256(json.dumps(self.__dict__,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()

def plan_incremental_read(scope,checkpoint,now,updated_field=None,application_field=None):
    now=instant(now);key=scope.key()
    if checkpoint and checkpoint.get('scope_key')!=key:raise ValueError('CHECKPOINT_SCOPE_MISMATCH')
    if checkpoint and instant(checkpoint['completed_through'])>now:raise ValueError('CHECKPOINT_IN_FUTURE')
    if checkpoint and checkpoint.get('last_full_scan') and instant(checkpoint['last_full_scan'])>now:raise ValueError('CHECKPOINT_IN_FUTURE')
    if checkpoint and checkpoint.get('resume_cursor'):
        if instant(checkpoint['scan_through'])>now:raise ValueError('CHECKPOINT_IN_FUTURE')
        return {'scope_key':key,'mode':'RESUME','cursor':checkpoint['resume_cursor'],'through':checkpoint['scan_through'],'advances_watermark':False}
    first=not checkpoint
    full=first or not checkpoint.get('last_full_scan') or now-instant(checkpoint['last_full_scan'])>=timedelta(days=7)
    lookback=30 if full else 7
    result={'scope_key':key,'mode':'BASELINE' if first else 'RECONCILE' if full else 'DELTA','through':now.isoformat(),'advances_watermark':False}
    if scope.stream=='APPLICATIONS':
        if not application_field:raise ValueError('APPLICATION_DATE_FIELD_REQUIRED')
        result['application_field']=application_field
        result['nominal_date_from']=(now.date()-timedelta(days=29 if full or updated_field else lookback-1)).isoformat()
        result['nominal_date_through']=now.date().isoformat()
    elif scope.stream=='SIGNS':
        result['include_all_pending']=True
        result['initial_history_scope']='ALL_PUBLISHED_HISTORY' if full else 'SOURCE_CHANGES'
    if checkpoint and updated_field and not full:
        result['updated_field']=updated_field
        result['updated_since']=(instant(checkpoint['completed_through'])-timedelta(hours=72)).isoformat()
    elif not updated_field:
        result['limitation']='No source revision field; overlapping scans plus weekly reconciliation, not a complete change feed.'
    return result

def commit_checkpoint(scope,previous,plan,receipt):
    key=scope.key()
    if plan.get('scope_key')!=key or (previous and previous.get('scope_key')!=key) or receipt.get('scope_key')!=key:
        raise ValueError('CHECKPOINT_SCOPE_MISMATCH')
    record_ids=receipt.get('raw_response_record_ids')
    idempotency_key=receipt.get('idempotency_key')
    if receipt.get('archive_committed') is not True or not isinstance(record_ids,list) or not record_ids or any(
        isinstance(record_id,bool) or not str(record_id).isdigit() or int(record_id)<=0 for record_id in record_ids
    ) or not isinstance(idempotency_key,str) or not idempotency_key.strip():
        raise ValueError('CHECKPOINT_DURABLE_ARCHIVE_REQUIRED')
    if receipt.get('failed') or receipt.get('truncated') or receipt.get('all_pages_complete') is not True:
        # The caller can persist a separately validated resume page cursor, but
        # cannot turn a partial/failed scan into a successful source watermark.
        raise ValueError('CHECKPOINT_SCAN_INCOMPLETE')
    through=instant(plan['through']).isoformat()
    if not isinstance(receipt.get('scan_through'),str) or instant(receipt['scan_through'])!=instant(through):
        raise ValueError('CHECKPOINT_RECEIPT_SCAN_MISMATCH')
    if previous and instant(through)<instant(previous['completed_through']):raise ValueError('CHECKPOINT_REGRESSION')
    return {'scope_key':key,'completed_through':through,'resume_cursor':None,
            'last_full_scan':through if plan['mode'] in ('BASELINE','RECONCILE') else previous.get('last_full_scan'),
            'archive_receipt_key':receipt['idempotency_key']}

def contact_research_action(*,applicable_outcomes,has_qualified_contact,input_changed,cache_checked_at,now,suppressed=False,ai_configured=False):
    if suppressed:return 'SUPPRESSED'
    if (not isinstance(applicable_outcomes,(list,tuple)) or any(outcome not in
            ('FOUND','NOT_FOUND','NOT_RUN','NOT_ALLOWED','UNAVAILABLE','AMBIGUOUS') for outcome in applicable_outcomes)):
        raise ValueError('RESEARCH_OUTCOME_INVALID')
    current=instant(now);checked=instant(cache_checked_at) if cache_checked_at else None
    if checked and checked>current:raise ValueError('RESEARCH_CACHE_IN_FUTURE')
    if input_changed:return 'RUN_FIXED_SOURCES'
    if has_qualified_contact:
        return 'REUSE_VERIFIED_CONTACT' if checked and current-checked<timedelta(days=7) else 'RUN_FIXED_SOURCES'
    if 'NOT_RUN' in applicable_outcomes:return 'RUN_FIXED_SOURCES'
    # A failed or forbidden read is not exhausted allowed-source research.
    # AI must never be selected as an alternative path around that boundary.
    if 'NOT_ALLOWED' in applicable_outcomes:return 'NEEDS_ACCESS_REVIEW'
    if 'UNAVAILABLE' in applicable_outcomes:return 'WAIT_SOURCE_RECOVERY'
    if not applicable_outcomes:return 'NEEDS_RESEARCH_CONFIGURATION'
    if checked and current-checked<timedelta(days=7):return 'REUSE_CACHED_RESEARCH'
    return 'AI_SEARCH_FALLBACK' if ai_configured else 'NEEDS_RESEARCH_CONFIGURATION'
