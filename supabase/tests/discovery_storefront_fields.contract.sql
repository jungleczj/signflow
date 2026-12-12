begin read only;
set local statement_timeout='15s';
do $$
declare v_helper oid := to_regprocedure('private.discovery_lead_display_fields(bigint)');
begin
 if v_helper is null then raise exception 'DISCOVERY_FIELDS_HELPER_MISSING'; end if;
 if has_function_privilege('anon',v_helper,'execute') or has_function_privilege('authenticated',v_helper,'execute')
 then raise exception 'DISCOVERY_FIELDS_DIRECT_ACCESS'; end if;
 if (select count(*) from private.discovery_leads where lead_key in ('US:TX:AUSTIN:PR:13812621','US:TX:AUSTIN:PR:13803182')
      and field_record_id is not null and address_record_id is not null and permit_number is not null
      and latitude between -90 and 90 and longitude between -180 and 180 and scope_description is not null)<>2
 then raise exception 'DISCOVERY_FIELDS_NOT_ARCHIVED'; end if;
 if not exists(select 1 from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13803182'
   and postal_status='CONFLICT' and postal_code is null and postal_notes is not null
   and website_record_id is not null and opening_record_id is not null)
 then raise exception 'DISCOVERY_FIELD_PROVENANCE_OR_CONFLICT_MISSING';end if;
end $$;
set local role anon;
do $$
declare d jsonb; i jsonb;
begin
 d:=api.read_public_discovery_snapshot('US:TX:CITY:AUSTIN',30,200);
 for i in select value from jsonb_array_elements(d->'items') loop
  if i#>>'{facts,permitNumber}' is null or i#>>'{facts,latitude}' is null or i#>>'{facts,longitude}' is null
   or i#>>'{facts,description}' is null or i#>>'{facts,sourceAgency}' is null
   or jsonb_array_length(i->'contacts')<>0
   or i->>'organizationId'<>'public' then raise exception 'DISCOVERY_PUBLIC_FIELDS_INCOMPLETE_OR_CONTACT_LEAK';end if;
  if (i#>>'{facts,expectedOpeningText}') is not null and (i#>>'{facts,expectedOpeningSourceUrl}') is null
   then raise exception 'DISCOVERY_UNSOURCED_OPENING';end if;
 end loop;
 begin
  perform private.discovery_lead_display_fields(1);
  raise exception 'DISCOVERY_ANON_HELPER_BYPASS';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
select 'PASS' as storefront_fields_contract,
 (select count(*) from private.discovery_leads where field_record_id is not null and permit_number is not null) as populated_leads,
 (select count(*) from private.discovery_leads where latitude is not null and longitude is not null) as official_coordinates,
 (select count(*) from private.discovery_leads where postal_status='CONFLICT' and postal_code is null) as explicit_zip_conflicts;
commit;
