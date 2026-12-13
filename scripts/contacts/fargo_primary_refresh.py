"""Render one bound Fargo original observation; no network or DB execution.

Original roles/channels are re-extracted from the captured bytes. Existing exact
channels gain evidence without altering suppression, authority or confidence.
New literal channels are archival candidates, never authorized outreach.
"""
from base64 import b64encode,b64decode
from copy import deepcopy
from datetime import datetime,timezone,timedelta
import re
from discovery_archive_packet import _hash,_json,_json_bytes,_instant
from discovery_archive_sql import _render_plan,PROJECT_REF
from catalog_archive import append,sql_quote
from fargo_primary_binding import verify_fargo_primary_binding,KEY
from primary_backfill import process_primary_document

ACTOR='system:task150:fargo-original-refresh-v1'
SCOPE='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
RULE='fargo-original-refresh-v1'
def check(ok,rule):
 if not ok:raise ValueError('FARGO_REFRESH_'+rule)

def build(snapshot,source,binding,report,response):
 check(snapshot.get('projectRef')==PROJECT_REF and snapshot.get('organization')==SCOPE,'SCOPE')
 now=datetime.now(timezone.utc);observed=_instant(snapshot['observedAt'])
 check(timedelta(0)<=now-observed<timedelta(hours=24),'SNAPSHOT_TIME')
 lead=snapshot['lead'];parent=snapshot['parent'];db_source=max(snapshot['sources'],key=lambda s:s['source_version'])
 check(source['id']==db_source['id']==parent['source_id'] and source['version']==db_source['source_version']
   and source['key']==db_source['source_key']==KEY and source['configuration']==db_source['configuration']
   and source['permission']==db_source['permission_status']=='PUBLIC_READ' and source['status']==db_source['status']
   and source['permissionUrl']==db_source['permission_url'] and source['endpoint']==db_source['api_endpoint']
   and source['kind']==db_source['source_kind']=='APPLICATION','SOURCE')
 check(binding['leadId']==lead['id'] and binding['leadKey']==lead['lead_key']
   and binding['renovationRecordId']==lead['renovation_record_id']==parent['id']
   and binding['parentRecord']['rawHash']==parent['raw_hash']
   and binding['parentRecord']['recordId']==parent['source_record_id']
   and binding['addressNeedle']==lead['address'] and binding.get('unitNeedle')==lead['unit'],'LEAD_PARENT')
 body=response['body'];url=response['url'];raw_hash=_hash(body)
 check(response['status']==200 and isinstance(response.get('contentType'),str)
  and response['contentType'].split(';')[0].lower().strip() in ('text/html','application/xhtml+xml'),'RESPONSE')
 proof=verify_fargo_primary_binding(source,binding,report,body,url,raw_hash)
 check(_instant(report['observedAt'])<=_instant(response['observedAt'])<=now,'OBSERVATION_TIME')
 context=dict(source=source,binding={k:v for k,v in binding.items() if k!='fargoReport'},report=report)
 job=dict(leadId=lead['id'],regionKey=binding['regionKey'],sourceKey=source['key'],sourceVersion=source['version'],
  applicationRecordId=parent['source_record_id'],recordNeedle=binding['recordNeedle'],addressNeedle=binding['addressNeedle'],
  url=url,kind='FARGO_PERMIT',observedAt=response['observedAt'],rawHash=raw_hash,
  surfaces=dict(DETAIL='READ',CONTACTS='READ',ATTACHMENTS='NO_VISIBLE_LINKS'),fargoBindingContext=context)
 parsed=process_primary_document(job,body)
 check(parsed['recordBinding']==proof and not parsed['pendingAttachments'],'UNREAD_ATTACHMENTS')
 rid='fargo-primary:'+_hash(_json_bytes([lead['lead_key'],url,raw_hash,response['observedAt']]))[7:]
 review=dict(organization=SCOPE,actor=ACTOR,rule=RULE,idempotencyKey=rid)
 payload=dict(format='HTTP_RESPONSE_BODY_BASE64_V1',method='GET',httpStatus=200,body=b64encode(body).decode(),
  rawHash=raw_hash,url=url,sourceVersion=source['version'],archiveReview=review,
  primaryExtraction=dict(ruleVersion=parsed['ruleVersion'],leadKey=lead['lead_key'],
   applicationRecordId=parent['source_record_id'],subjects=parsed['subjects'],contacts=parsed['contacts'],
   recordBinding=proof,confidenceComputed=False,surfaces=parsed['surfaces']))
 record=dict(source_record_id=rid,source_url=url,observed_at=response['observedAt'],raw_hash=raw_hash,
  permission_status='PUBLIC_READ',permission_url=source['permissionUrl'],applied_on=lead['applied_on'],
  address=lead['address'],raw_payload=payload,actor_key=ACTOR)
 contacts=[];known=snapshot.get('existingChannels',[])
 for c in parsed['contacts']:
  value_hash=_hash(c['contactValue'].encode())
  matches=[k for k in known if k['channel']==c['channel'] and k['valueHash']==value_hash]
  check(len(matches)<=1,'AMBIGUOUS_EXISTING_CHANNEL')
  subject=parsed['subjects'][c['subjectIndex']]
  contacts.append(dict(channel=c['channel'],value=c['contactValue'],role=c['role'],name=subject['name'],
    businessName=subject.get('businessName'),valueHash=value_hash,existingId=matches[0]['id'] if matches else None,
    candidateKey=lead['lead_key']+':PRIMARY:'+c['role']+':'+c['channel']+':'+value_hash[7:]))
 return dict(rule=RULE,projectRef=PROJECT_REF,organization=SCOPE,actor=ACTOR,source=deepcopy(db_source),
   lead=deepcopy(lead),parent=dict(id=parent['id'],sourceId=parent['source_id'],recordId=parent['source_record_id'],rawHash=parent['raw_hash']),
   record=record,contacts=contacts,idempotencyKey=rid,checkedAt=response['observedAt'],evidence=proof,
   bindingContext=context)

def render(packet):
 # Preserve byte-identical SQL after writing and reloading the private plan.
 packet=_json(_json_bytes(packet))
 check(packet.get('rule')==RULE and packet.get('projectRef')==PROJECT_REF and packet.get('organization')==SCOPE
   and packet.get('actor')==ACTOR and len(packet['contacts'])<=4,'WRITE_SCOPE')
 s=packet['source'];l=packet['lead'];p=packet['parent'];r=packet['record']
 check(all(type(v) is int and 0<v<2**63 for v in (s['id'],s['source_version'],l['id'],p['id']))
   and re.fullmatch('sha256:[a-f0-9]{64}',s['configuration_hash']) is not None,'WRITE_IDS')
 check(set(r)==set('source_record_id source_url observed_at raw_hash permission_status permission_url applied_on address raw_payload actor_key'.split())
   and all(c.get('existingId') is None or type(c['existingId']) is int and 0<c['existingId']<2**63 for c in packet['contacts']),
   'WRITE_COLUMNS_OR_CANDIDATE_ID')
 check(s['source_key']==KEY and s['permission_status']=='PUBLIC_READ' and r['actor_key']==ACTOR
   and packet['evidence']['recordBindingVerified'] is True,'WRITE_BINDING')
 context=packet['bindingContext'];raw=b64decode(r['raw_payload']['body'],validate=True)
 proof=verify_fargo_primary_binding(context['source'],context['binding'],context['report'],raw,r['source_url'],r['raw_hash'])
 check(proof==packet['evidence']==r['raw_payload']['primaryExtraction']['recordBinding']
   and proof['sourceId']==s['id'] and proof['parentRecordId']==p['id']
   and proof['reportHash']==p['rawHash'] and context['binding']['leadId']==l['id'],'WRITE_PROOF')
 from primary_application_fields import extract_application_fields
 subjects=extract_application_fields(raw,page_url=r['source_url'],kind='FARGO_PERMIT')['subjects']
 check(subjects==r['raw_payload']['primaryExtraction']['subjects'],'WRITE_SUBJECTS')
 expected={(sub['role'],channel,sub.get(field),sub.get('name'),sub.get('businessName'))
   for sub in subjects for field,channel in (('phone','PHONE'),('email','EMAIL')) if sub.get(field)}
 check(expected=={(c['role'],c['channel'],c['value'],c['name'],c['businessName']) for c in packet['contacts']}
   and len(expected)==len(packet['contacts']),'WRITE_CONTACTS')
 sid=str(s['id']);lid=str(l['id']);q=sql_quote
 body=' changed integer; total_changes integer:=0;\nbegin\n'
 body+=' perform pg_advisory_xact_lock(hashtextextended('+q(l['lead_key'])+',0));\n'
 body+=" if not exists(select 1 from private.discovery_source_catalog s where s.id="+sid+" and s.source_key="+q(KEY)+" and s.source_version="+str(s['source_version'])+" and s.permission_status='PUBLIC_READ' and s.status="+q(s['status'])+" and 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')="+q(s['configuration_hash'])+" and not exists(select 1 from private.discovery_source_catalog n where n.source_key=s.source_key and n.source_version>s.source_version)) then raise exception 'FARGO_REFRESH_SOURCE_DRIFT'; end if;\n"
 body+=' if not exists(select 1 from private.discovery_leads l join private.discovery_records p on l.renovation_record_id=p.id where l.id='+lid+' and l.lead_key='+q(l['lead_key'])+' and l.region_id=69 and l.address='+q(l['address'])+' and l.unit is not distinct from '+q(l['unit'])+' and l.applied_on='+q(l['applied_on'])+'::date and p.id='+str(p['id'])+' and p.source_id='+sid+' and p.source_record_id='+q(p['recordId'])+' and p.raw_hash='+q(p['rawHash'])+") then raise exception 'FARGO_REFRESH_PARENT_DRIFT'; end if;\n"
 body+=append('discovery_records',r,dict(source_id=sid),expr="j->'record'")
 record_id='(select id from private.discovery_records where source_id='+sid+' and source_record_id='+q(r['source_record_id'])+' and raw_hash='+q(r['raw_hash'])+')'
 for i,c in enumerate(packet['contacts']):
  if c['existingId'] is not None:
   cid=str(c['existingId'])
   body+=' if not exists(select 1 from private.discovery_contact_candidates where id='+cid+' and lead_id='+lid+' and channel='+q(c['channel'])+' and contact_value='+q(c['value'])+' and role_label='+q(c['role'])+" and verification_method='PRIMARY_APPLICATION_RECORD') then raise exception 'FARGO_REFRESH_EXISTING_CHANNEL_DRIFT'; end if;\n"
  else:
   candidate=dict(candidate_key=c['candidateKey'],lead_id=l['id'],candidate_kind='PERSON' if c['name'] else 'BUSINESS_CHANNEL',
    display_name=c['name'],business_name=c['businessName'],role_label=c['role'],channel=c['channel'],contact_value=c['value'],
    identity_status='VERIFIED',authority_status='UNKNOWN',buyer_authority='UNKNOWN',reachability='UNKNOWN',
    permission_status='PUBLIC_BUSINESS',suppression_status='UNASSESSED',verification_method='PRIMARY_APPLICATION_RECORD',actor_key=ACTOR)
   body+=append('discovery_contact_candidates',candidate,dict(identity_record_id=record_id))
   cid='(select id from private.discovery_contact_candidates where candidate_key='+q(c['candidateKey'])+')'
  for claim in ('IDENTITY','ROLE','CONTACT_VALUE'):
   evidence=dict(claim_type=claim,first_party=False,independence_key='fargo-government-primary',
    rationale='Official literal original contact field. No confidence calculation; role preserved, buyer authority and reachability unknown. '+RULE,actor_key=ACTOR)
   body+=append('discovery_contact_evidence',evidence,dict(candidate_id=cid,record_id=record_id))
 search=dict(search_key=packet['idempotencyKey']+':CONTACTS',lead_id=l['id'],source_id=s['id'],
   outcome='FOUND' if packet['contacts'] else 'NOT_FOUND',checked_at=packet['checkedAt'],result_count=len(packet['contacts']),
   notes='Exact original report-anchor and address binding; visible original fields only; hidden/restricted attachments unverified; '+RULE,actor_key=ACTOR)
 body+=append('discovery_contact_searches',search,dict(evidence_record_id=record_id))
 body+=" perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('changed',total_changes,'records',1,'channels',"+str(len(packet['contacts']))+",'newCandidates',"+str(sum(c['existingId'] is None for c in packet['contacts']))+",'evidence',"+str(3*len(packet['contacts']))+",'searches',1,'leads',0)::text,true);\nend;"
 return _render_plan(dict(packet,items=[packet['idempotencyKey']]),body).replace('set local lock_timeout=','set local role service_role;\nset local lock_timeout=',1)
