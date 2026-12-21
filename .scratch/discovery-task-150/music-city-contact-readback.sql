begin read only;
set local statement_timeout='20s';
do $$
declare member record; result jsonb; contact jsonb;
begin
 select m.organization_id,m.user_id into strict member
 from app.organization_members m join app.organizations o on o.id=m.organization_id
 where m.status='active' and o.status='active' order by m.organization_id,m.id limit 1;
 perform set_config('request.jwt.claim.sub',member.user_id::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',member.user_id::text,'role','authenticated')::text,true);
 result:=api.read_discovery_archive(member.organization_id,'US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY',30);
 select c into strict contact from jsonb_array_elements(result->'items') l,
 lateral jsonb_array_elements(l->'contacts') c
 where l->>'leadKey'='US:TN:NASHVILLE:APPLICATION:T2026098509';
 if contact->>'name' is not null or contact->>'buyerAuthority'<>'UNKNOWN' or contact->>'reachability'<>'UNKNOWN'
   or contact->'verification'->>'score'<>'90'
   or contact->'verification'->>'independentIdentityChannels'<>'2'
   or contact->'verification'->>'independentContactChannels'<>'2'
   or contact->'verification'->>'hasFirstPartyContact'<>'true'
   or contact->>'suppressionStatus'<>'CLEAR'
 then raise exception 'MUSIC_CITY_CONTACT_PROJECTION_INVALID'; end if;
 perform set_config('discovery.music_verification',(contact->'verification')::text,true);
 perform set_config('discovery.music_member_count',(
 select count(*)::text from jsonb_array_elements(result->'items') l,
 lateral jsonb_array_elements(l->'contacts') c),true);
end;$$;
select jsonb_build_object(
 'verification',current_setting('discovery.music_verification')::jsonb,
 'existingMemberNashvilleContacts',current_setting('discovery.music_member_count')::integer,
 'anonymousNashvilleContacts',(select coalesce(sum(jsonb_array_length(l->'contacts')),0) from jsonb_array_elements(api.read_public_discovery_snapshot('US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY',30,200)->'items') l),
 'sourceVersions',(select count(*) from private.discovery_source_catalog where actor_key='system:task150:music-city-contact:20261206'),
 'rawRecords',(select count(*) from private.discovery_records where actor_key='system:task150:music-city-contact:20261206'),
 'newBusinessCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:music-city-contact:20261206' and candidate_kind='BUSINESS_CHANNEL'),
 'newPersonCandidates',(select count(*) from private.discovery_contact_candidates where actor_key='system:task150:music-city-contact:20261206' and candidate_kind='PERSON'),
 'newEvidence',(select count(*) from private.discovery_contact_evidence where actor_key='system:task150:music-city-contact:20261206'),
 'newSearches',(select count(*) from private.discovery_contact_searches where actor_key='system:task150:music-city-contact:20261206'),
 'newDirectoryStatus',(select status from private.discovery_source_catalog where source_key='contact:thriftstores-directory' and source_version=1),
 'allLeads',(select count(*) from private.discovery_leads),
 'allCandidates',(select count(*) from private.discovery_contact_candidates),
 'allRawRecords',(select count(*) from private.discovery_records),
 'allRawHashesValid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
 'allBuyerAndReachabilityUnknown',(select bool_and(buyer_authority='UNKNOWN' and authority_status='UNKNOWN' and reachability='UNKNOWN') from private.discovery_contact_candidates),
 'allSupplierSelectionUnknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads),
 'autoActiveSources',(select count(*) from private.discovery_source_catalog where status='ACTIVE')
) as readback;
rollback;
