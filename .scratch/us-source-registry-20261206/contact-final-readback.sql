begin read only;
set local statement_timeout='20s';
do $$
declare member record; result jsonb; summary jsonb;
begin
 select m.organization_id,m.user_id into strict member
 from app.organization_members m join app.organizations o on o.id=m.organization_id
 where m.status='active' and o.status='active' order by m.organization_id,m.id limit 1;
 perform set_config('request.jwt.claim.sub',member.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',member.user_id::text,'role','authenticated')::text,true);
 result:=api.read_discovery_archive(member.organization_id,'US:TX:CITY:AUSTIN',30);
 select value into strict summary from jsonb_array_elements(result->'sourceStatus') where value->>'readStatus'='CONTACT_VERIFICATION_SUMMARY';
 perform set_config('discovery.audit_summary',summary::text,true);
 perform set_config('discovery.audit_published',(
  select count(*)::text from jsonb_array_elements(result->'items') l,
   lateral jsonb_array_elements(l->'contacts') c),true);
 if exists(select 1 from jsonb_array_elements(result->'items') l,
   lateral jsonb_array_elements(l->'contacts') c
   where c->>'buyerAuthority'<>'UNKNOWN' or c->>'reachability'<>'UNKNOWN') then
  raise exception 'UNSUPPORTED_BUYER_AUTHORITY_OR_REACHABILITY';
 end if;
end;$$;
select jsonb_build_object(
 'verification',current_setting('discovery.audit_summary')::jsonb,
 'actualExistingMemberPublishedContacts',current_setting('discovery.audit_published')::integer,
 'anonymousContacts', (select sum(jsonb_array_length(value->'contacts')) from jsonb_array_elements(api.read_public_discovery_snapshot('US:TX:CITY:AUSTIN',30,200)->'items')),
 'leads',(select count(*) from private.discovery_leads),
 'candidates',(select count(*) from private.discovery_contact_candidates),
 'evidenceLinks',(select count(*) from private.discovery_contact_evidence),
 'rawRecords',(select count(*) from private.discovery_records),
 'rawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'logicalPermitSources',(select count(distinct source_key) from private.discovery_source_catalog where source_kind in ('APPLICATION','SIGN_APPLICATION','ISSUED_PERMIT','CATALOG','PUBLIC_SEARCH') and channel_key is null),
 'logicalIdentityContactPaths',(select count(distinct source_key) from private.discovery_source_catalog where channel_key is not null or source_key='TX-AUSTIN-ADDRESS-LOCATOR'),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads),
 'allCandidateProcurementAuthorityUnknown',(select bool_and(buyer_authority='UNKNOWN' and authority_status='UNKNOWN') from private.discovery_contact_candidates),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE')
) as final_readback;
commit;
