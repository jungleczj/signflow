from pathlib import Path
base=Path('supabase/schemas/157_discovery_contact_authority.sql').read_text()
start=base.index('create or replace function private.read_discovery_archive(')
function=base[start:]
old="""    from candidate_metrics c
  ), eligible_candidates as ("""
assert function.count(old)==1
function=function.replace(old,"""    from candidate_metrics c
    where c.verification_method = 'EXTERNAL_MULTISOURCE'
  ), eligible_candidates as (""")
old="""  ), contact_destinations as (
    select c.*,"""
assert function.count(old)==1
function=function.replace(old,"""  ), direct_candidates as (
    select c.*, null::integer as verification_score, null::integer as highest_score
    from candidate_metrics c
    where c.verification_method='PRIMARY_APPLICATION_RECORD'
      and c.identity_status='VERIFIED' and c.permission_status='PUBLIC_BUSINESS'
      and not c.has_conflict
      and private.discovery_primary_contact_proof(c.id) is not null
  ), contact_destinations as (
    select c.*,""")
assert function.count('from winners c')==1
function=function.replace('from winners c','from (select * from winners union all select * from direct_candidates) c')
old="""      'verification', jsonb_build_object(
        'state', 'VERIFIED_MULTI_SOURCE',"""
new="""      'verification', case when c.verification_method='PRIMARY_APPLICATION_RECORD' then jsonb_build_object(
        'state','PRIMARY_APPLICATION_RECORD','method','PRIMARY_APPLICATION_RECORD',
        'ruleVersion','primary-application-record-v1','score',null,
        'sourceRole',c.role_label,'hasConflict',false,
        'primaryRecord',private.discovery_primary_contact_proof(c.id)
      ) else jsonb_build_object(
        'state', 'VERIFIED_MULTI_SOURCE',"""
assert function.count(old)==1;function=function.replace(old,new)
old="""'score', c.verification_score, 'ruleVersion', 'contact-multisource-v2'
      ),"""
assert function.count(old)==1;function=function.replace(old,"""'score', c.verification_score, 'ruleVersion', 'contact-multisource-v2'
      ) end,""")
function=function.replace("'candidateCount', (select count(*) from scored_candidates),","'candidateCount', (select count(*) from candidate_metrics),\n        'primaryContactCount',(select count(*) from direct_candidates),")
header=Path('.scratch/discovery-task-150/primary-read-header-20261209.sql').read_text()
Path('supabase/schemas/162_discovery_primary_application_contacts.sql').write_text(header+'\n'+function)
print('schema162 generated from immutable157 with checked replacements; no deployed schema edited')
