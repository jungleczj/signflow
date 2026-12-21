select jsonb_build_object(
 'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
 'candidates',(select jsonb_agg(jsonb_build_object('candidateKey',c.candidate_key,'identity',c.identity_status,'suppression',c.suppression_status,'confidence',c.confidence_level,'channel',c.channel,'evidence',
   (select jsonb_agg(jsonb_build_object('source',s.source_key,'recordId',r.source_record_id,'claim',e.claim_type,'group',e.independence_key,'firstParty',e.first_party,'permission',r.permission_status))
    from private.discovery_contact_evidence e join private.discovery_records r on r.id=e.record_id join private.discovery_source_catalog s on s.id=r.source_id where e.candidate_id=c.id)))
  from private.discovery_contact_candidates c join private.discovery_leads l on l.id=c.lead_id
  where l.lead_key in ('US:TX:AUSTIN:PR:13803182','US:TX:AUSTIN:PR:13812621')),
 'sourceExists',exists(select 1 from private.discovery_source_catalog where source_key='contact:roadtrippers')
) as preflight;
