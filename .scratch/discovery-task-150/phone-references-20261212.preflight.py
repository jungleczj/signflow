"""Read-only application-rule replay before an isolated migration. No tenant context or values output."""
from pathlib import Path
import hashlib, sys
old=Path("supabase/schemas/162_discovery_primary_application_contacts.sql").read_text()
new=Path("supabase/schemas/182_discovery_member_phone_references.sql").read_text()
def body(sql):
    return sql.split('create or replace function private.read_discovery_archive(',1)[1].split('as $$',1)[1].split('$$;',1)[0]
before=body(old)
after=body(new)
start='  ), reference_inputs as materialized ('
stop='  ), projected_items as ('
unchanged=after[:after.index(start)]+after[after.index(stop):]
unchanged=unchanged.replace("""      'phoneReferences',coalesce((select jsonb_agg(ph.entry order by ph.id)
        from phone_references ph where ph.lead_id=l.id),'[]'::jsonb),
""","")
assert unchanged==before
query="""-- Reuse real research data. Empty test suppressions, then deny all by unresolved organization key.
begin read only;
set local statement_timeout='25s';
set local time zone 'UTC';
with selected_leads as materialized (
 select * from private.discovery_leads where applied_on between current_date - 29 and current_date
"""+after[after.index('  ), candidate_evidence as materialized ('):after.index('  ), routed_sources as (')]
query=query[:query.index('    from app.entity_suppressions')] + """    from (select null::text entity_key,null::text entity_kind where false) s
""" +query[query.index('  ), contact_suppression as ('):]
query=query.replace("v_now","statement_timestamp()").replace("p_region_key","(select region_key from private.discovery_regions where id=l.region_id)").replace('p_organization_id::text',"'AGGREGATE_TEST'")
assert 'app.' not in query and 'auth.' not in query
denied=query[query.index('  ), phone_references as ('):query.index(stop)].replace('phone_references as (','denied_test as (').replace('from organization_suppressions os',"""from (select 'CONTACT' as entity_kind,'a' as entity_key, null::text as phone_digits) os""")
blocked=denied.replace('denied_test as (','matched_phone_test as (').replace("'CONTACT' as entity_kind,'a' as entity_key, null::text as phone_digits","'PHONE' as entity_kind,'a' as entity_key, '1'||i.digits as phone_digits")
query+=denied+blocked+"""
  )
select current_date as as_of,
 (select encode(sha256(convert_to(prosrc,'utf8')),'hex') from pg_proc where oid='private.read_discovery_archive(bigint,text,integer)'::regprocedure) as deployed_hash,
 has_function_privilege('anon','api.read_discovery_archive(bigint,text,integer)','EXECUTE') as anon_member_access,
 (select count(*) from projected_items) as leads,
 (select count(*) from reference_inputs) as input,
 (select count(*) from reference_inputs where proof is not null) as proofs,
 (select count(*) from phone_references) as refs,
 (select count(*) from denied_test) as unresolved_leaks,
 (select count(*) from matched_phone_test) as suppressed_leaks,
 (select count(*) from projected_items p cross join jsonb_array_elements(p.item->'contacts') c where c->>'channel'='PHONE') as ordinary,
 (select count(*) from projected_items p cross join jsonb_array_elements(p.item->'phoneReferences') ref
  where ref->>'use'<>'REFERENCE_ONLY' or ref?'name' or ref?'email') as bad_reference,
 (select count(distinct right(regexp_replace(r->>'phone','[^0-9]','','g'),10)) from projected_items p cross join jsonb_array_elements(p.item->'phoneReferences') r) as distinct_refs,
 (select count(*) from projected_items p cross join jsonb_array_elements(p.item->'phoneReferences') r where r->>'role'='APPLICANT') as applicants,
 (select count(*) from projected_items p cross join jsonb_array_elements(p.item->'phoneReferences') r where r->>'role'='CONTRACTOR') as contractors;
commit;
"""
dest=Path(sys.argv[1])
dest.write_text(query)
for k,val in [('baseline',before),('expected',after),('query',query)]:
    print(k,hashlib.sha256(val.encode()).hexdigest())
# Private UI replay keeps original provenance/region and replaces every exposed
# telephone with a reserved fictitious number in SQL. No real org data used.
redacted=query[:query.index('select current_date as as_of')]+"""
select statement_timestamp() as inspected,
  item->>'id' as id,item->>'regionKey' as region,
  (select jsonb_agg((ref-'phone') || jsonb_build_object('phone','512-555-'||lpad((100+right(ref->>'id',2)::int)::text,4,'0')))
      from jsonb_array_elements(item->'phoneReferences') ref) as refs,
  (select jsonb_agg((contact-'contactValue'-'name')||jsonb_build_object(
    'contactValue','512-555-'||lpad((100+right(contact->>'id',2)::int)::text,4,'0'),
    'name',case when contact->>'name' is not null then 'Example' end))
    from jsonb_array_elements(item->'contacts') contact where contact->>'channel'='PHONE') as regular
from projected_items where jsonb_array_length(item->'phoneReferences')>0 or jsonb_array_length(item->'contacts')>0
order by id;
commit;
"""
dest.with_suffix('.replay.sql').write_text(redacted)
print('replay',hashlib.sha256(redacted.encode()).hexdigest())
